import assert from 'node:assert/strict'
import test from 'node:test'

import {
  createPlayCountsReader,
  createPlayEventId,
  reportPlayStart,
} from './play-counts.mjs'

test('createPlayEventId returns a UUID', () => {
  assert.match(
    createPlayEventId(),
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  )
})

test('reportPlayStart repeats the same encoded POST with the unchanged event ID', async () => {
  const requests = []
  const fetchImpl = async (url, options) => {
    requests.push({ url, options })
    return { ok: true, json: async () => ({ count: 12 }) }
  }
  const eventId = 'existing-event-id'
  const input = {
    serverUrl: 'https://games.example',
    gameId: 'game/id with space',
    eventId,
    fetchImpl,
  }

  assert.equal(await reportPlayStart(input), 12)
  assert.equal(await reportPlayStart(input), 12)
  assert.equal(requests.length, 2)

  for (const { url, options } of requests) {
    assert.equal(
      url,
      'https://games.example/api/play-counts/game%2Fid%20with%20space/start',
    )
    assert.equal(options.method, 'POST')
    assert.equal(options.credentials, 'include')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.equal(options.body, JSON.stringify({ eventId }))
    assert.deepEqual(JSON.parse(options.body), { eventId })
  }
})

test('reportPlayStart uses the localhost URL by default in Node', async () => {
  let requestedUrl

  const count = await reportPlayStart({
    gameId: 'example-game',
    eventId: 'node-event-id',
    fetchImpl: async (url) => {
      requestedUrl = url
      return { ok: true, json: async () => ({ count: 1 }) }
    },
  })

  assert.equal(count, 1)
  assert.equal(
    requestedUrl,
    'http://localhost:3001/api/play-counts/example-game/start',
  )
})

test('reportPlayStart returns null for a non-OK response', async () => {
  const count = await reportPlayStart({
    serverUrl: 'https://games.example',
    gameId: 'example-game',
    eventId: 'failed-event-id',
    fetchImpl: async () => ({ ok: false }),
  })

  assert.equal(count, null)
})

test('reportPlayStart returns null when fetch throws', async () => {
  const count = await reportPlayStart({
    serverUrl: 'https://games.example',
    gameId: 'example-game',
    eventId: 'network-event-id',
    fetchImpl: async () => {
      throw new Error('network unavailable')
    },
  })

  assert.equal(count, null)
})

test('reportPlayStart returns null when response JSON parsing fails', async () => {
  const count = await reportPlayStart({
    serverUrl: 'https://games.example',
    gameId: 'example-game',
    eventId: 'invalid-json-event-id',
    fetchImpl: async () => ({
      ok: true,
      json: async () => {
        throw new Error('invalid JSON')
      },
    }),
  })

  assert.equal(count, null)
})

test('an older count refresh cannot replace a newer response', async () => {
  const pending = []
  const fetchImpl = (url, options) => {
    const request = {}
    request.promise = new Promise((resolve) => {
      request.resolve = resolve
    })
    pending.push({ url, options, request })
    return request.promise
  }
  const readCounts = createPlayCountsReader({
    serverUrl: 'https://games.example',
    fetchImpl,
  })

  const olderRefresh = readCounts()
  const newerRefresh = readCounts()
  assert.equal(pending.length, 2)
  assert.equal(pending[0].options.credentials, 'include')
  assert.equal(pending[1].options.credentials, 'include')

  pending[1].request.resolve({
    ok: true,
    json: async () => ({ counts: { snake: 8 } }),
  })
  assert.deepEqual(await newerRefresh, { snake: 8 })

  pending[0].request.resolve({
    ok: true,
    json: async () => ({ counts: { snake: 7 } }),
  })
  assert.equal(await olderRefresh, undefined)
})
