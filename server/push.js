import express from 'express'
import { randomBytes } from 'node:crypto'
import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import webPush from 'web-push'
import { originAllowed } from '../shared/origin-rules.mjs'

export function registerPush(app, {
  access,
  allowedOrigins,
  publicKey = process.env.VAPID_PUBLIC_KEY,
  privateKey = process.env.VAPID_PRIVATE_KEY,
  subject = process.env.VAPID_SUBJECT,
  file = process.env.PUSH_SUBSCRIPTION_FILE || resolve('.club-push-subscriptions.json'),
  send = webPush.sendNotification,
} = {}) {
  const configured = Boolean(publicKey && privateKey && subject && access.required)
  if ([publicKey, privateKey, subject].some(Boolean) && ![publicKey, privateKey, subject].every(Boolean))
    throw Error('Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT together.')
  if (configured) webPush.setVapidDetails(subject, publicKey, privateKey)
  let subscriptions = []
  if (configured) {
    try {
      subscriptions = JSON.parse(readFileSync(file, 'utf8'))
      if (!Array.isArray(subscriptions) || !subscriptions.every(
        (entry) => typeof entry.sessionKey === 'string' && validSubscription(entry.subscription),
      )) throw Error('Invalid push subscription file')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  function save(next) {
    const temporary = `${file}.${randomBytes(8).toString('hex')}.tmp`
    try {
      writeFileSync(temporary, JSON.stringify(next), { mode: 0o600, flag: 'wx' })
      renameSync(temporary, file)
    } catch (error) {
      try { unlinkSync(temporary) } catch {}
      throw error
    }
    subscriptions = next
  }
  function allowedRequest(req) {
    const origin = req.headers.origin
    if (!origin) return false
    try {
      return new URL(origin).host === req.headers.host || originAllowed(origin, allowedOrigins)
    } catch {
      return false
    }
  }
  app.get('/api/push/config', (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.json({ available: configured && Boolean(access.sessionHandle(req)), publicKey: configured ? publicKey : null })
  })
  app.post('/api/push/subscription', express.json({ limit: '4kb' }), (req, res) => {
    if (!configured) return res.status(503).json({ error: 'Notifications are not configured on the server.' })
    if (!allowedRequest(req)) return res.status(403).json({ error: 'Invalid origin.' })
    const sessionKey = access.sessionHandle(req)
    if (!sessionKey || !access.activeSession(sessionKey)) return res.status(401).json({ error: 'Sign in again.' })
    const subscription = req.body
    if (!validSubscription(subscription)) return res.status(400).json({ error: 'Invalid Chrome push subscription.' })
    const active = subscriptions.filter((entry) => access.activeSession(entry.sessionKey))
    const existing = active.find((entry) => entry.subscription.endpoint === subscription.endpoint)
    if (existing && existing.sessionKey !== sessionKey)
      return res.status(409).json({ error: 'This browser subscription belongs to another session. Disable it first.' })
    const remaining = active.filter((entry) => entry.subscription.endpoint !== subscription.endpoint)
    if (remaining.filter((entry) => entry.sessionKey === sessionKey).length >= 10 || remaining.length >= 1000)
      return res.status(429).json({ error: 'Too many notification subscriptions.' })
    save([...remaining, { sessionKey, subscription }])
    res.json({ ok: true })
  })
  app.post('/api/push/unsubscribe', express.json({ limit: '4kb' }), (req, res) => {
    if (!configured) return res.status(503).json({ error: 'Notifications are not configured on the server.' })
    if (!allowedRequest(req)) return res.status(403).json({ error: 'Invalid origin.' })
    const sessionKey = access.sessionHandle(req)
    if (!sessionKey || !access.activeSession(sessionKey)) return res.status(401).json({ error: 'Sign in again.' })
    if (typeof req.body?.endpoint !== 'string') return res.status(400).json({ error: 'Invalid subscription.' })
    save(subscriptions.filter((entry) => entry.sessionKey !== sessionKey || entry.subscription.endpoint !== req.body.endpoint))
    res.json({ ok: true })
  })
  access.onSessionRevoked((key) => {
    const next = subscriptions.filter((entry) => entry.sessionKey !== key)
    if (next.length !== subscriptions.length) save(next)
  })
  return {
    notify(payload, actorSession) {
      if (!configured) return
      const active = subscriptions.filter((entry) => access.activeSession(entry.sessionKey))
      if (active.length !== subscriptions.length) {
        try { save(active) } catch (error) {
          console.error('Could not remove expired push subscriptions:', error.message)
          return
        }
      }
      for (const entry of active) {
        if (entry.sessionKey === actorSession) continue
        Promise.resolve().then(() => send(entry.subscription, JSON.stringify(payload), { TTL: 60 })).catch((error) => {
          if (error.statusCode === 404 || error.statusCode === 410) {
            try {
              const next = subscriptions.filter((item) => item.subscription.endpoint !== entry.subscription.endpoint)
              if (next.length !== subscriptions.length) save(next)
            } catch (saveError) {
              console.error('Could not remove expired push subscription:', saveError.message)
            }
          } else console.error('Push delivery failed:', error.statusCode || error.message)
        })
      }
    },
  }
}

function validSubscription(value) {
  if (!value || typeof value !== 'object' || typeof value.endpoint !== 'string' ||
      typeof value.keys?.p256dh !== 'string' || typeof value.keys?.auth !== 'string' ||
      !/^[A-Za-z0-9_-]{87}$/.test(value.keys.p256dh) ||
      !/^[A-Za-z0-9_-]{22}$/.test(value.keys.auth)) return false
  try {
    const endpoint = new URL(value.endpoint)
    return endpoint.protocol === 'https:' && endpoint.hostname === 'fcm.googleapis.com' &&
      !endpoint.username && !endpoint.password && !endpoint.port &&
      !endpoint.hash && endpoint.pathname.startsWith('/fcm/send/') && value.endpoint.length <= 2048
  } catch {
    return false
  }
}
