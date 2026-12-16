import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import webPush from 'web-push'
import { registerPush } from './push.js'

test('push subscriptions are session-bound, private, persistent and revocable', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'club-push-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'subscriptions.json')
  const sessions = new Set(['alice', 'bob'])
  let revoke
  const access = {
    required: true,
    sessionHandle: (req) => req.headers['x-session'],
    activeSession: (key) => sessions.has(key),
    onSessionRevoked: (listener) => { revoke = listener },
  }
  const delivered = []
  const app = express()
  const keys = webPush.generateVAPIDKeys()
  const push = registerPush(app, {
    access,
    allowedOrigins: [],
    publicKey: keys.publicKey,
    privateKey: keys.privateKey,
    subject: 'mailto:test@example.com',
    file,
    send: async (subscription, payload) => delivered.push({ subscription, payload: JSON.parse(payload) }),
  })
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
  })
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const subscription = (id) => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) },
  })
  async function post(path, body, session = 'alice', origin = base) {
    return fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin, 'X-Session': session },
      body: JSON.stringify(body),
    })
  }
  assert.equal((await post('/api/push/subscription', subscription('a'), 'alice', 'https://evil.example')).status, 403)
  assert.equal((await post('/api/push/subscription', { ...subscription('a'), endpoint: 'https://localhost/fcm/send/a' })).status, 400)
  assert.equal((await post('/api/push/subscription', subscription('a'))).status, 200)
  assert.equal((await post('/api/push/subscription', subscription('b'), 'bob')).status, 200)
  assert.equal((await post('/api/push/subscription', subscription('a'), 'bob')).status, 409)
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).length, 2)

  push.notify({ title: 'Message from Alice', body: 'Hello!' }, 'alice')
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(delivered.map((item) => item.payload), [{ title: 'Message from Alice', body: 'Hello!' }])
  assert.equal(delivered[0].subscription.endpoint, subscription('b').endpoint)

  assert.equal((await post('/api/push/unsubscribe', { endpoint: subscription('b').endpoint })).status, 200)
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).length, 2)
  revoke('bob')
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).length, 1)
  sessions.delete('alice')
  push.notify({ title: 'Someone is online', body: 'A friend opened the club.' }, 'bob')
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), [])
  assert.equal(delivered.length, 1)
  assert.equal((await post('/api/push/subscription', subscription('a'))).status, 401)
})

test('push reports unavailable without server configuration', async (t) => {
  const app = express()
  registerPush(app, {
    access: { required: true, onSessionRevoked() {}, sessionHandle() { return 'alice' } },
    allowedOrigins: [],
    publicKey: '',
    privateKey: '',
    subject: '',
  })
  const server = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening))
  })
  t.after(() => server.close())
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/push/config`)
  assert.deepEqual(await response.json(), { available: false, publicKey: null })
})
