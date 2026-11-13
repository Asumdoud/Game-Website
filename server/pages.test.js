import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { createPagesHandler } from '../functions/_middleware.js'
const context = (path = '/', options = {}) => ({
  request: new Request('https://club.pages.dev' + path, options),
  env: { BACKEND_ORIGIN: 'https://node.example' },
  next: async () => new Response('private frontend'),
})
test('Pages fails closed until a portable HTTPS backend is configured and protects all frontend assets', async () => {
  const handler = createPagesHandler(async () => new Response('{}', { status: 401 }))
  for (const value of [
    undefined,
    'http://node.example',
    'https://node.example/path',
    'https://name:password@node.example',
  ]) {
    const c = context()
    c.env.BACKEND_ORIGIN = value
    assert.equal((await handler(c)).status, 503)
  }
  for (const path of ['/', '/assets/app.js', '/games/adarkroom/index.html']) {
    const response = await handler(context(path))
    assert.equal(response.status, 303)
    assert.ok(response.headers.get('location').startsWith('/login'))
  }
  assert.equal((await createPagesHandler(async()=>new Response('generic host page'))(context())).status,503)
  const open = createPagesHandler(async () => new Response('{"authenticated":true}'))
  const result = await open(context('/assets/app.js'))
  assert.equal(await result.text(), 'private frontend')
  assert.equal(result.headers.get('cache-control'), 'private, no-store')
})
test('Pages forwards login cookies, range audio and Socket.IO upgrade to the configured backend without following redirects', async () => {
  const requests = []
  const handler = createPagesHandler(async (request) => {
    requests.push(request)
    return new Response(null, {
      status: 303,
      headers: { 'Set-Cookie': 'club_session=test; Secure; HttpOnly', Location: '/' },
    })
  })
  const login = await handler(
    context('/login', {
      method: 'POST',
      headers: {
        Origin: 'https://club.pages.dev',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'password=test-only',
    }),
  )
  assert.equal(login.status, 303)
  assert.match(login.headers.get('set-cookie'), /Secure/)
  assert.equal(requests[0].url, 'https://node.example/login')
  assert.equal(requests[0].redirect, 'manual')
  assert.equal(await requests[0].text(), 'password=test-only')
  await handler(
    context('/api/library/audio/track', {
      headers: { Cookie: 'club_session=test', Range: 'bytes=0-3' },
    }),
  )
  assert.equal(requests[1].headers.get('range'), 'bytes=0-3')
  assert.equal(requests[1].headers.get('cookie'), 'club_session=test')
  await handler(
    context('/socket.io/?EIO=4&transport=websocket', {
      headers: { Upgrade: 'websocket', Origin: 'https://club.pages.dev' },
    }),
  )
  assert.equal(requests[2].headers.get('upgrade'), 'websocket')
  assert.match(requests[2].url, /transport=websocket/)
})

test('Pages displays a bounded startup screen for failed document and login requests without exposing assets', async () => {
  for (const fetcher of [
    async () => new Response('starting', { status: 502 }),
    async () => { throw Error('network failure') },
  ]) {
    const handler = createPagesHandler(fetcher)
    for (const path of ['/?room=abc', '/login?next=%2Fgame']) {
      const response = await handler(context(path, { headers: { Accept: 'text/html' } }))
      assert.equal(response.status, 503)
      assert.match(response.headers.get('content-type'), /text\/html/)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      const html = await response.text()
      assert.match(html, /Waking up the club/)
      assert.match(html, /120000/)
      assert.match(html, /location\.reload\(\)/)
    }
    const asset = await handler(context('/assets/app.js'))
    assert.equal(asset.status, 503)
    assert.doesNotMatch(asset.headers.get('content-type') || '', /text\/html/)
  }
  const handler = createPagesHandler(async () => new Response('upstream error', { status: 502 }))
  const post = await handler(context('/login', { method: 'POST', headers: { Accept: 'text/html' }, body: 'password=test' }))
  assert.equal(await post.text(), 'upstream error')
  assert.equal(post.status, 502)
})

test('startup checks distinguish an available access gate from startup and invalid responses', async () => {
  for (const [upstream, expectedStatus, expectedState] of [
    [() => new Response(null, { status: 401 }), 200, 'ready'],
    [() => new Response('{"authenticated":true}'), 200, 'ready'],
    [() => new Response('starting', { status: 502 }), 503, 'waiting'],
    [() => { throw Error('offline') }, 503, 'waiting'],
    [() => new Response('forbidden', { status: 403 }), 502, 'error'],
    [() => new Response('not json'), 502, 'error'],
    [() => new Response('{"authenticated":false}'), 502, 'error'],
  ]) {
    const handler = createPagesHandler(async (request) => {
      assert.equal(request.url, 'https://node.example/api/access')
      assert.equal(request.headers.get('cookie'), 'club_session=example')
      return upstream()
    })
    const response = await handler(context('/__club/startup-status', { headers: { Cookie: 'club_session=example' } }))
    assert.equal(response.status, expectedStatus)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), { state: expectedState })
  }
})

test('startup screen reloads the original page when ready and offers retry after errors or timeout', async () => {
  const handler = createPagesHandler(async () => new Response('starting', { status: 502 }))
  const response = await handler(context('/?room=abc', { headers: { Accept: 'text/html' } }))
  const script = (await response.text()).match(/<script>([\s\S]*?)<\/script>/)[1]
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    textContent: '', hidden: false, addEventListener(_type, callback) { this.click = callback },
  }]))
  const timers = [], requests = []
  let now = 0, reloads = 0, state = 'waiting', wakeFailure = false
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload: () => { reloads++ } },
    Date: { now: () => now },
    AbortController,
    fetch: async (url, options) => {
      requests.push({ url, options })
      if (url === 'https://node.example/health') {
        if (wakeFailure) throw Error('network unavailable')
        return new Response()
      }
      return Response.json({ state }, { status: state === 'ready' ? 200 : 503 })
    },
    setTimeout: (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer },
    clearTimeout: (timer) => { timer.cancelled = true },
  })
  const flush = () => new Promise((resolve) => setImmediate(resolve))
  const nextPoll = () => {
    const timer = timers.find((item) => !item.cancelled && item.delay <= 5000)
    assert.ok(timer)
    timer.cancelled = true
    timer.callback()
  }
  await flush()
  assert.match(elements.title.textContent, /Waking up/)
  assert.equal(requests[0].url, 'https://node.example/health')
  assert.equal(requests[0].options.mode, 'no-cors')
  assert.equal(requests[0].options.credentials, 'omit')
  assert.equal(requests[0].options.cache, 'no-store')
  assert.equal(requests[0].options.referrerPolicy, 'no-referrer')
  state = 'ready'
  nextPoll()
  await flush()
  assert.equal(reloads, 1)

  state = 'error'
  elements.retry.click()
  await flush()
  assert.match(elements.message.textContent, /reported an error/)
  assert.equal(elements.retry.hidden, false)

  state = 'waiting'
  elements.retry.click()
  await flush()
  now = 120000
  nextPoll()
  assert.match(elements.message.textContent, /did not start in time/)
  assert.equal(elements.retry.hidden, false)
  wakeFailure = true
  elements.retry.click()
  await flush()
  assert.match(elements.message.textContent, /Could not contact the server directly/)
  assert.equal(elements.retry.hidden, true)
  assert.equal(requests.filter(({ url }) => url === 'https://node.example/health').length, 4)
})

test('opaque direct wake responses are retried until the Pages access check succeeds', async () => {
  let wakeCalls = 0, reloads = 0
  const handler = createPagesHandler(async () =>
    wakeCalls >= 2 ? new Response(null, { status: 401 }) : new Response('no deploy', { status: 502 }),
  )
  const html = await (await handler(context('/', { headers: { Accept: 'text/html' } }))).text()
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener() {},
  }]))
  const timers = []
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload: () => { reloads++ } },
    Date,
    AbortController,
    fetch: async (url) => {
      if (url === 'https://node.example/health') {
        wakeCalls++
        return new Response()
      }
      return handler(context(url))
    },
    setTimeout: (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer },
    clearTimeout: (timer) => { if (timer) timer.cancelled = true },
  })
  const flush = () => new Promise((resolve) => setImmediate(resolve))
  const runTimer = (delay) => {
    const timer = timers.find((item) => !item.cancelled && item.delay === delay)
    assert.ok(timer)
    timer.cancelled = true
    timer.callback()
  }
  await flush()
  assert.equal(wakeCalls, 1)
  assert.equal(reloads, 0)
  runTimer(10000)
  await flush()
  assert.equal(wakeCalls, 2)
  runTimer(5000)
  await flush()
  assert.equal(reloads, 1)
  assert.equal(timers.filter((item) => !item.cancelled).length, 0)
})

test('a pending wake request is aborted without rescheduling when access becomes ready', async () => {
  const handler = createPagesHandler(async () => new Response('starting', { status: 502 }))
  const html = await (await handler(context('/', { headers: { Accept: 'text/html' } }))).text()
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener() {},
  }]))
  const timers = []
  let wakeCalls = 0, reloads = 0, signal
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload: () => { reloads++ } },
    Date,
    AbortController,
    fetch: (url, options) => {
      if (url !== 'https://node.example/health') return Promise.resolve(Response.json({ state: 'ready' }))
      wakeCalls++
      signal = options.signal
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(Error('aborted'))))
    },
    setTimeout: (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer },
    clearTimeout: (timer) => { if (timer) timer.cancelled = true },
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(reloads, 1)
  assert.equal(wakeCalls, 1)
  assert.equal(signal.aborted, true)
  assert.equal(timers.filter((timer) => !timer.cancelled).length, 0)
})

test('a browser wake request can start a backend that does not start from Pages readiness checks', async () => {
  let awake = false, reloads = 0
  const handler = createPagesHandler(async () =>
    awake ? new Response(null, { status: 401 }) : new Response('no deploy', { status: 502 }),
  )
  const response = await handler(context('/?room=abc', { headers: { Accept: 'text/html' } }))
  const script = (await response.text()).match(/<script>([\s\S]*?)<\/script>/)[1]
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener() {},
  }]))
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload: () => { reloads++ } },
    Date,
    AbortController,
    fetch: async (url, options) => {
      if (url === 'https://node.example/health') {
        assert.equal(options.credentials, 'omit')
        awake = true
        return new Response()
      }
      return handler(context(url))
    },
    setTimeout: () => 1,
    clearTimeout: () => {},
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(reloads, 1)
  const recovered = await handler(context('/?room=abc'))
  assert.equal(recovered.headers.get('location'), '/login?next=%2F%3Froom%3Dabc')
})
