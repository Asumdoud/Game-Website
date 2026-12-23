import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createAccessGate } from './access.js'
import { registerPlayCountRoutes } from './play-count-routes.js'
import { createPlayCountStore } from './play-counts.js'

const allowedOrigin = 'http://localhost:5173'
const allowedOrigins = [allowedOrigin]

async function startServer(t, store) {
  const directory = mkdtempSync(join(tmpdir(), 'play-count-routes-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))

  const previousClientOrigin = process.env.CLIENT_ORIGIN
  process.env.CLIENT_ORIGIN = allowedOrigin
  t.after(() => {
    if (previousClientOrigin === undefined) delete process.env.CLIENT_ORIGIN
    else process.env.CLIENT_ORIGIN = previousClientOrigin
  })

  const gate = createAccessGate({
    password: 'test-only-password',
    production: false,
    sessionFile: join(directory, 'sessions.json'),
  })
  const app = express()
  app.use(gate.middleware)
  registerPlayCountRoutes(app, {
    store,
    allowedOrigins,
    gameIds: ['snake', 'openfront'],
  })

  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const base = `http://127.0.0.1:${server.address().port}`

  const login = await fetch(`${base}/login`, {
    method: 'POST',
    headers: {
      Origin: allowedOrigin,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      username: 'Friend',
      password: 'test-only-password',
    }),
    redirect: 'manual',
  })
  assert.equal(login.status, 303)
  const cookie = login.headers.get('set-cookie').split(';')[0]

  const request = (path, { origin, body, cookie: sessionCookie = cookie } = {}) =>
    fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(sessionCookie ? { Cookie: sessionCookie } : {}),
        ...(origin ? { Origin: origin } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })

  return { base, cookie, request }
}

test('authenticated play-count routes read totals and record idempotent starts', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'play-count-routes-store-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const store = createPlayCountStore({
    file: join(directory, 'counts.json'),
    gameIds: ['snake', 'openfront'],
  })
  const { base, cookie, request } = await startServer(t, store)

  assert.equal((await request('/api/play-counts', { cookie: '' })).status, 401)

  const initial = await request('/api/play-counts')
  assert.equal(initial.status, 200)
  assert.equal(initial.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await initial.json(), { counts: { snake: 0, openfront: 0 } })

  const allowedRead = await request('/api/play-counts', { origin: allowedOrigin })
  assert.equal(allowedRead.headers.get('access-control-allow-origin'), allowedOrigin)
  assert.equal(allowedRead.headers.get('access-control-allow-credentials'), 'true')
  assert.equal(allowedRead.headers.get('vary'), 'Origin')

  assert.deepEqual(
    await (await request('/api/play-counts/snake/start', {
      origin: allowedOrigin,
      body: { eventId: 'run-1' },
    })).json(),
    { count: 1, duplicate: false },
  )
  assert.deepEqual(
    await (await request('/api/play-counts/snake/start', {
      origin: allowedOrigin,
      body: { eventId: 'run-1' },
    })).json(),
    { count: 1, duplicate: true },
  )

  const parallel = await Promise.all(Array.from({ length: 20 }, () =>
    request('/api/play-counts/snake/start', {
      origin: allowedOrigin,
      body: { eventId: 'run-parallel' },
    }).then((response) => response.json()),
  ))
  assert.equal(parallel.filter(({ duplicate }) => !duplicate).length, 1)
  assert.ok(parallel.every(({ count }) => count === 2))
  assert.deepEqual(await (await request('/api/play-counts')).json(), {
    counts: { snake: 2, openfront: 0 },
  })

  const malformed = await fetch(`${base}/api/play-counts/snake/start`, {
    method: 'POST',
    headers: {
      Cookie: cookie,
      Origin: allowedOrigin,
      'Content-Type': 'application/json',
    },
    body: '{',
  })
  assert.equal(malformed.status, 400)
  assert.equal(malformed.headers.get('cache-control'), 'private, no-store')

  for (const [path, body] of [
    ['/api/play-counts/unknown/start', { eventId: 'unknown-run' }],
    ['/api/play-counts/snake/start', { eventId: '' }],
    ['/api/play-counts/snake/start', { eventId: 'invalid event' }],
    ['/api/play-counts/snake/start', { eventId: 42 }],
    ['/api/play-counts/snake/start', {}],
    ['/api/play-counts/snake/start', null],
  ]) {
    const response = await request(path, { origin: allowedOrigin, body })
    assert.equal(response.status, 400, `${path} with ${JSON.stringify(body)}`)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
  }

  assert.equal((await request('/api/play-counts', { origin: 'https://attacker.example' })).status, 403)
  assert.equal(
    (await request('/api/play-counts/snake/start', {
      origin: 'https://attacker.example',
      body: { eventId: 'hostile-origin' },
    })).status,
    403,
  )
  assert.equal(
    (await request('/api/play-counts/snake/start', {
      body: { eventId: 'missing-origin' },
    })).status,
    403,
  )

  const preflight = await fetch(`${base}/api/play-counts/snake/start`, {
    method: 'OPTIONS',
    headers: {
      Origin: allowedOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('cache-control'), 'private, no-store')
  assert.equal(preflight.headers.get('access-control-allow-origin'), allowedOrigin)
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true')
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'GET, POST, OPTIONS')
  assert.equal(preflight.headers.get('access-control-allow-headers'), 'Content-Type')
  assert.equal(preflight.headers.get('vary'), 'Origin')
})

test('play-count store errors return uncached 503 responses without fabricated totals', async (t) => {
  const store = {
    getAll() {
      throw Error('read failed')
    },
    record() {
      throw Error('write failed')
    },
  }
  const { request } = await startServer(t, store)

  const read = await request('/api/play-counts')
  assert.equal(read.status, 503)
  assert.equal(read.headers.get('cache-control'), 'private, no-store')
  assert.equal((await read.json()).counts, undefined)

  const write = await request('/api/play-counts/snake/start', {
    origin: allowedOrigin,
    body: { eventId: 'run-1' },
  })
  assert.equal(write.status, 503)
  assert.equal(write.headers.get('cache-control'), 'private, no-store')
  assert.equal((await write.json()).count, undefined)
})
