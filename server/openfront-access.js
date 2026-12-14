import express from 'express'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { originAllowed } from '../shared/origin-rules.mjs'

const ticketLifetimeMs = 30_000
const sessionLifetimeMs = 14 * 24 * 60 * 60 * 1000
const maxEntries = 4096
const digest = (value) => createHash('sha256').update(value).digest()
const token = () => randomBytes(32).toString('hex')
const tokenPattern = /^[a-f0-9]{64}$/

export function createOpenFrontAccess({ access, origins, secret, now = Date.now }) {
  const router = express.Router()
  if (!secret) return router
  if (secret.length < 32) throw Error('OPENFRONT_BRIDGE_SECRET must contain at least 32 characters.')
  if (!access.required) throw Error('OpenFront access requires the club password gate.')
  const secretHash = digest(secret)
  const tickets = new Map()
  const sessions = new Map()

  function prune(map, time) {
    for (const [key, entry] of map) {
      if (entry.expires <= time || !access.activeSession(entry.clubSession)) map.delete(key)
    }
  }
  function bridgeAuthorized(req) {
    const supplied = req.get('x-openfront-bridge-secret')
    return typeof supplied === 'string' && timingSafeEqual(digest(supplied), secretHash)
  }
  function playerId(clubSession) {
    const bytes = createHmac('sha256', secret).update('openfront-player:' + clubSession).digest().subarray(0, 16)
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    return bytes.toString('base64url')
  }
  function noCache(_req, res, next) {
    res.setHeader('Cache-Control', 'no-store')
    next()
  }
  const json = express.json({ limit: '2kb' })
  router.post('/api/openfront/ticket', noCache, (req, res) => {
    const origin = req.get('origin')
    if (!origin || !originAllowed(origin, origins)) return res.status(403).json({ error: 'Invalid origin.' })
    const clubSession = access.sessionHandle(req)
    if (!access.activeSession(clubSession)) return res.status(401).json({ error: 'Club sign-in required.' })
    const time = now()
    prune(tickets, time)
    if (tickets.size >= maxEntries) return res.status(503).json({ error: 'OpenFront access is busy.' })
    const value = token()
    tickets.set(value, { clubSession, expires: time + ticketLifetimeMs })
    return res.json({ ticket: value, expiresIn: ticketLifetimeMs / 1000 })
  })
  router.post('/api/openfront/redeem', noCache, json, (req, res) => {
    if (!bridgeAuthorized(req)) return res.status(403).json({ error: 'Unauthorized bridge.' })
    const value = req.body?.ticket
    if (typeof value !== 'string' || !tokenPattern.test(value))
      return res.status(400).json({ error: 'Invalid ticket.' })
    const entry = tickets.get(value)
    tickets.delete(value)
    const time = now()
    if (!entry || entry.expires <= time || !access.activeSession(entry.clubSession))
      return res.status(401).json({ error: 'Expired or invalid ticket.' })
    prune(sessions, time)
    if (sessions.size >= maxEntries) return res.status(503).json({ error: 'OpenFront access is busy.' })
    const session = token()
    sessions.set(session, { clubSession: entry.clubSession, expires: time + sessionLifetimeMs })
    return res.json({ session })
  })
  router.post('/api/openfront/authorize', noCache, json, (req, res) => {
    if (!bridgeAuthorized(req)) return res.status(403).json({ error: 'Unauthorized bridge.' })
    const value = req.body?.session
    if (typeof value !== 'string' || !tokenPattern.test(value))
      return res.status(400).json({ error: 'Invalid session.' })
    const entry = sessions.get(value)
    if (!entry || entry.expires <= now() || !access.activeSession(entry.clubSession)) {
      sessions.delete(value)
      return res.status(401).json({ error: 'Expired or invalid session.' })
    }
    return res.json({ authorized: true, playerId: playerId(entry.clubSession) })
  })
  return router
}
