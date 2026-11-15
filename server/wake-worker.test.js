import { test } from 'node:test'
import assert from 'node:assert/strict'
import worker, { WakeCoordinator } from '../wake-worker/index.js'

function coordinator(token = 'test-token') {
  const data = new Map()
  const kv = { get: (key) => data.get(key), put: (key, value) => data.set(key, value) }
  return { object: new WakeCoordinator({ storage: { kv } }, { GITHUB_WAKE_TOKEN: token }), data }
}
const request = () => new Request('https://wake.internal/', { method: 'POST' })

test('wake coordinator reserves one dispatch for concurrent requests and never exposes the token', async (t) => {
  let finish
  const fetch = t.mock.method(globalThis, 'fetch', () => new Promise((resolve) => { finish = resolve }))
  const { object } = coordinator()
  const first = object.fetch(request())
  const second = await object.fetch(request())
  assert.deepEqual(await second.json(), { state: 'waiting' })
  assert.equal(fetch.mock.callCount(), 1)
  const [url, options] = fetch.mock.calls[0].arguments
  assert.match(url, /\/wake-backend\.yml\/dispatches$/)
  assert.deepEqual(JSON.parse(options.body), { ref: 'main' })
  finish(new Response(null, { status: 204 }))
  const response = await first
  assert.deepEqual(await response.json(), { state: 'waiting' })
  assert.ok(!JSON.stringify([...response.headers]).includes('test-token'))
  await object.fetch(request())
  assert.equal(fetch.mock.callCount(), 1)
})

test('wake coordinator reports dispatch failures and enforces a rolling global limit', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }))
  const { object, data } = coordinator()
  assert.equal((await object.fetch(request())).status, 503)
  assert.equal((await object.fetch(request())).status, 503)
  assert.equal(fetch.mock.callCount(), 1)

  const now = Date.now()
  data.set('dispatch', { attempts: Array.from({ length: 48 }, (_, index) => now - (49 - index) * 120000), state: 'waiting' })
  const limited = await object.fetch(request())
  assert.equal(limited.status, 429)
  assert.deepEqual(await limited.json(), { state: 'limited' })
  assert.equal(fetch.mock.callCount(), 1)

  data.set('dispatch', { attempts: [now - 86400001], state: 'waiting' })
  assert.equal((await object.fetch(request())).status, 503)
  assert.equal(fetch.mock.callCount(), 2)
})

test('wake worker is not a public dispatch endpoint and requires its secret', async () => {
  assert.equal(worker.fetch().status, 404)
  const { object } = coordinator('')
  assert.equal((await object.fetch(request())).status, 503)
  assert.equal((await object.fetch(new Request('https://wake.internal/'))).status, 405)
})
