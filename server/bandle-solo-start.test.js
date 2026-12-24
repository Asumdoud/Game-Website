import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { test } from 'node:test'
import { BANDLE_ROLES } from '../shared/bandle-rules.mjs'
import { createPlayCountStore } from './play-counts.js'
import { registerBandle } from './games/bandle.js'

const origin = 'http://localhost:5173'

const catalog = ['track-one', 'track-two'].map((id, index) => ({
  id,
  name: `Track ${index + 1}`,
  artist: `Artist ${index + 1}`,
  genres: ['Indie'],
  timeline: { durationSeconds: 12.5 },
  roles: Object.fromEntries(BANDLE_ROLES.map((role) => [role, { file: `${id}/${role}.wav` }])),
}))

async function startFixture(t, { playCounts } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'bandle-solo-start-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const store = createPlayCountStore({
    file: join(directory, 'club-play-counts.json'),
    gameIds: ['bandle'],
  })
  const app = express()
  const counter = typeof playCounts === 'function' ? playCounts(store) : playCounts || store
  registerBandle(app, new Map(), {
    allowedOrigins: [origin],
    archiveDirectory: directory,
    catalog,
    playCounts: counter,
  })
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(async () => {
    server.closeAllConnections()
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  })
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    store,
    start: (body) => fetch(`${base}/api/bandle/solo/start`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }
}

test('a valid Bandle solo start counts once and reuses its active session on retry', async (t) => {
  const fixture = await startFixture(t)
  const request = { mode: 'layered', songOptions: {}, eventId: 'solo-run-1' }

  const firstResponse = await fixture.start(request)
  assert.equal(firstResponse.status, 200)
  const first = await firstResponse.json()
  assert.equal(first.playCountRecorded, true)
  assert.equal(typeof first.sessionId, 'string')
  assert.equal(first.round, 1)
  assert.deepEqual(fixture.store.getAll(), { bandle: 1 })

  const retryResponse = await fixture.start(request)
  assert.equal(retryResponse.status, 200)
  const retry = await retryResponse.json()
  assert.equal(retry.playCountRecorded, true)
  assert.equal(retry.sessionId, first.sessionId)
  assert.equal(retry.roundId, first.roundId)
  assert.equal(retry.round, 1)
  assert.deepEqual(fixture.store.getAll(), { bandle: 1 })
})

test('missing and malformed Bandle event IDs are rejected without counting', async (t) => {
  const fixture = await startFixture(t)
  const invalidIds = [
    undefined,
    null,
    '',
    42,
    'not valid',
    `${'x'.repeat(129)}`,
    'run-with-newline\n',
  ]

  for (const eventId of invalidIds) {
    const body = { mode: 'layered', songOptions: {} }
    if (eventId !== undefined) body.eventId = eventId
    const response = await fixture.start(body)
    assert.equal(response.status, 400, `eventId ${String(eventId)} should be rejected`)
  }

  assert.deepEqual(fixture.store.getAll(), { bandle: 0 })
})

test('a Bandle start with no matching tracks does not count', async (t) => {
  const fixture = await startFixture(t)
  const response = await fixture.start({
    mode: 'layered',
    songOptions: { genres: ['No matching genre'] },
    eventId: 'no-match-run',
  })

  assert.equal(response.status, 400)
  assert.deepEqual(fixture.store.getAll(), { bandle: 0 })
})

test('retrying an active Bandle event recovers a failed count write without creating another session', async (t) => {
  let attempts = 0
  const errors = []
  const originalError = console.error
  console.error = (...values) => errors.push(values)
  t.after(() => {
    console.error = originalError
  })
  const fixture = await startFixture(t, {
    playCounts: (store) => ({
      getAll: () => store.getAll(),
      record: (...args) => {
        attempts += 1
        if (attempts === 1) throw new Error('temporary count write failure')
        return store.record(...args)
      },
    }),
  })
  const request = { mode: 'layered', songOptions: {}, eventId: 'retry-after-write-failure' }

  const firstResponse = await fixture.start(request)
  assert.equal(firstResponse.status, 200)
  const first = await firstResponse.json()
  assert.equal(first.playCountRecorded, false)
  assert.equal(first.round, 1)
  assert.deepEqual(fixture.store.getAll(), { bandle: 0 })
  assert.equal(errors.length, 1)

  const retryResponse = await fixture.start(request)
  assert.equal(retryResponse.status, 200)
  const retry = await retryResponse.json()
  assert.equal(retry.playCountRecorded, true)
  assert.equal(retry.sessionId, first.sessionId)
  assert.equal(retry.roundId, first.roundId)
  assert.equal(retry.round, 1)
  assert.equal(attempts, 2)
  assert.deepEqual(fixture.store.getAll(), { bandle: 1 })
})
