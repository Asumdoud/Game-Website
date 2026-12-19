import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io } from 'socket.io-client'
import webPush from 'web-push'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test('online, room creation and chat send push to another signed-in session', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'club-push-integration-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const picker = createServer()
  await new Promise((resolve) => picker.listen(0, '127.0.0.1', resolve))
  const port = picker.address().port
  await new Promise((resolve) => picker.close(resolve))
  const base = `http://127.0.0.1:${port}`
  const log = join(directory, 'push.log')
  const keys = webPush.generateVAPIDKeys()
  const child = spawn(process.execPath, ['--import', './test-fixtures/mock-push.mjs', 'index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CLUB_PASSWORD: 'integration-password',
      CLUB_SESSION_FILE: join(directory, 'sessions'),
      PUSH_SUBSCRIPTION_FILE: join(directory, 'subscriptions'),
      PUSH_TEST_LOG: log,
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_KEY: keys.privateKey,
      VAPID_SUBJECT: 'mailto:test@example.com',
      CLIENT_ORIGIN: base,
      SONGLESS_EXTERNAL_CATALOG: '0',
      PORT: String(port),
      HOST: '127.0.0.1',
    },
  })
  t.after(() => child.kill())
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/health')).ok) break } catch {}
    await delay(20)
  }
  async function login(username) {
    const response = await fetch(base + '/login', {
      method: 'POST',
      body: new URLSearchParams({ username, password: 'integration-password' }),
      redirect: 'manual',
    })
    assert.equal(response.status, 303)
    return response.headers.get('set-cookie').split(';')[0]
  }
  const recipient = await login('Recipient')
  const sender = await login('Alice')
  const subscribed = await fetch(base + '/api/push/subscription', {
    method: 'POST',
    headers: { Cookie: recipient, Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: 'https://fcm.googleapis.com/fcm/send/integration',
      keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) },
    }),
  })
  assert.equal(subscribed.status, 200)
  const client = io(base, { reconnection: false, extraHeaders: { Cookie: sender, Origin: base } })
  t.after(() => client.disconnect())
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })
  const emit = (event, data) => new Promise((resolve) => client.emit(event, data, resolve))
  assert.ok((await emit('create', { name: 'Alice', type: 'cards', listed: false })).code)
  assert.deepEqual(await emit('action', { type: 'chat', text: 'Hello friends' }), { ok: true })
  let events = []
  for (let i = 0; i < 100; i++) {
    if (existsSync(log)) events = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse)
    if (events.length >= 3) break
    await delay(20)
  }
  assert.deepEqual(events, [
    { title: 'Someone is online', body: 'A friend just opened Afterhours.' },
    { title: 'A room was created', body: 'Alice started Cards Against Humanity.' },
    { title: 'Message from Alice', body: 'Hello friends' },
  ])
})
