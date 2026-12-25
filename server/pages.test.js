import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { createPagesHandler } from '../functions/_middleware.js'
const context = (path = '/', options = {}) => ({
  request: new Request('https://club.pages.dev' + path, options),
  env: { BACKEND_ORIGIN: 'https://node.example' },
  next: async () => new Response('private frontend'),
})
const startupScriptFrom = (html) =>
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(([, script]) => script)
    .find((script) => script.includes('let deadline, attempt = 0'))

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
  await handler(context('/openfront/launch?next=%2Fw0%2Fgame%2Fabc', {
    headers: { Cookie: 'club_session=test', Accept: 'text/html' },
  }))
  assert.equal(requests[3].url, 'https://node.example/openfront/launch?next=%2Fw0%2Fgame%2Fabc')
  assert.equal(requests[3].headers.get('cookie'), 'club_session=test')
})

test('Pages rewrites backend redirects so branch previews stay on the preview origin', async () => {
  const handler = createPagesHandler(async () => new Response(null, {
    status: 303,
    headers: {
      'Set-Cookie': 'club_session=test; Secure; HttpOnly',
      Location: 'https://node.example/?room=ABCDEF',
    },
  }))
  const c = context('/login', {
    method: 'POST',
    headers: {
      Origin: 'https://copilot-mobile.game-website-ez4.pages.dev',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'password=test-only&next=%2F%3Froom%3DABCDEF',
  })
  c.request = new Request('https://copilot-mobile.game-website-ez4.pages.dev/login', c.request)
  const response = await handler(c)
  assert.equal(response.status, 303)
  assert.equal(
    response.headers.get('location'),
    'https://copilot-mobile.game-website-ez4.pages.dev/?room=ABCDEF',
  )
  assert.match(response.headers.get('set-cookie'), /HttpOnly/)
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

test('startup screen applies the saved browser theme before its first paint', async () => {
  const handler = createPagesHandler(async () => new Response('starting', { status: 502 }))
  const response = await handler(context('/', { headers: { Accept: 'text/html' } }))
  const html = await response.text()
  const script = html.match(/<script>\(function\(\)\{var themes=[\s\S]*?<\/script>/)?.[0]
  const values = new Map()
  const root = {
    dataset: {},
    style: {
      colorScheme: '',
      setProperty(name, value) {
        values.set(name, value)
      },
    },
  }

  assert.ok(script, 'startup page includes the shared theme bootstrap')
  assert.ok(
    html.indexOf(script) < html.indexOf('<body'),
    'startup theme bootstrap runs from the document head before page content can paint',
  )
  runInNewContext(script.slice('<script>'.length, -'</script>'.length), {
    document: { documentElement: root },
    localStorage: { getItem: () => 'lumon' },
    matchMedia: () => ({ matches: false }),
  })

  assert.equal(root.dataset.palette, 'lumon')
  assert.equal(root.dataset.colorScheme, 'dark')
  assert.equal(values.get('--club-bg'), '#16242d')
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

test('Render rate limiting is reported to both startup and wake without dispatching', async () => {
  let dispatches = 0
  const handler = createPagesHandler(async () => new Response('Too Many Requests', {
    status: 429, headers: { 'Retry-After': '45', 'x-render-routing': 'hibernate-rate-limited' },
  }))
  const binding = {
    idFromName: () => 'club',
    get: () => ({ fetch: () => { dispatches++; throw Error('unexpected dispatch') } }),
  }
  for (const [path, options] of [
    ['/__club/startup-status', {}],
    ['/__club/wake', { method: 'POST', headers: { Origin: 'https://club.pages.dev' } }],
  ]) {
    const c = context(path, options)
    c.env.WAKE_COORDINATOR = binding
    const response = await handler(c)
    assert.equal(response.status, 429)
    assert.equal(response.headers.get('retry-after'), '45')
    assert.deepEqual(await response.json(), { state: 'rate-limited' })
  }
  assert.equal(dispatches, 0)
})

test('startup backs off on Render rate limiting and resumes wake after the limit clears', async () => {
  let now = 0, rateLimited = true, awake = false, dispatches = 0, reloads = 0
  const handler = createPagesHandler(async () => rateLimited
    ? new Response('Too Many Requests', { status: 429, headers: { 'Retry-After': '45' } })
    : new Response(null, { status: awake ? 401 : 502 }))
  const binding = {
    idFromName: () => 'club',
    get: () => ({ fetch: async () => {
      dispatches++
      awake = true
      return Response.json({ state: 'waiting' })
    } }),
  }
  const makeContext = (path, options = {}) => {
    const c = context(path, options)
    c.env.WAKE_COORDINATOR = binding
    return c
  }
  const html = await (await handler(makeContext('/', { headers: { Accept: 'text/html' } }))).text()
  const script = startupScriptFrom(html)
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener() {},
  }]))
  const timers = [], requests = []
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload: () => { reloads++ } },
    Date: { now: () => now, parse: Date.parse },
    AbortController,
    fetch: (url, options) => {
      requests.push(url)
      return handler(makeContext(url, {
        method: options.method || 'GET',
        headers: options.method === 'POST' ? { Origin: 'https://club.pages.dev' } : {},
      }))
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
  assert.match(elements.message.textContent, /rate limiting/)
  assert.equal(dispatches, 0)
  assert.equal(requests.length, 2)
  rateLimited = false
  now = 45000
  runTimer(45000)
  await flush()
  assert.equal(dispatches, 1)
  runTimer(5000)
  await flush()
  assert.equal(reloads, 1)
})

test('a rate-limited wake waits even if an in-flight readiness check says waiting', async () => {
  const handler = createPagesHandler(async () => new Response('starting', { status: 502 }))
  const c = context('/', { headers: { Accept: 'text/html' } })
  c.env.WAKE_COORDINATOR = {}
  const html = await (await handler(c)).text()
  const script = startupScriptFrom(html)
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener() {},
  }]))
  const timers = [], requests = []
  let now = 0, finishCheck
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload() {} },
    Date: { now: () => now, parse: Date.parse },
    AbortController,
    fetch: (url) => {
      requests.push(url)
      if (url === '/__club/wake') return Promise.resolve(Response.json({ state: 'rate-limited' }, { status: 429 }))
      return new Promise((resolve) => { finishCheck = resolve })
    },
    setTimeout: (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer },
    clearTimeout: (timer) => { if (timer) timer.cancelled = true },
  })
  const flush = () => new Promise((resolve) => setImmediate(resolve))
  await flush()
  finishCheck(Response.json({ state: 'waiting' }, { status: 503 }))
  await flush()
  assert.match(elements.message.textContent, /rate limiting/)
  assert.deepEqual(requests, ['/__club/wake', '/__club/startup-status'])
  const timer = timers.find((item) => !item.cancelled && item.delay === 60000)
  assert.ok(timer)
  now = 60000
  timer.callback()
  assert.equal(requests.length, 3)
})

test('manual retry does not override a Retry-After longer than the startup deadline', async () => {
  const handler = createPagesHandler(async () => new Response('starting', { status: 502 }))
  const c = context('/', { headers: { Accept: 'text/html' } })
  c.env.WAKE_COORDINATOR = {}
  const html = await (await handler(c)).text()
  const script = startupScriptFrom(html)
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener(_type, callback) { this.click = callback },
  }]))
  const timers = [], requests = []
  let now = 0
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload() {} },
    Date: { now: () => now, parse: Date.parse },
    AbortController,
    fetch: (url) => {
      requests.push(url)
      return Promise.resolve(Response.json({ state: 'rate-limited' }, {
        status: 429, headers: { 'Retry-After': '180' },
      }))
    },
    setTimeout: (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer },
    clearTimeout: (timer) => { if (timer) timer.cancelled = true },
  })
  await new Promise((resolve) => setImmediate(resolve))
  const timeout = timers.find((timer) => !timer.cancelled && timer.delay === 120000)
  assert.ok(timeout)
  now = 120000
  timeout.callback()
  assert.equal(elements.retry.hidden, false)
  elements.retry.click()
  assert.equal(requests.length, 2)
  assert.ok(timers.some((timer) => !timer.cancelled && timer.delay === 60000))
})

test('startup screen reloads the original page when ready and offers retry after errors or timeout', async () => {
  const handler = createPagesHandler(async () => new Response('starting', { status: 502 }))
  const response = await handler(context('/?room=abc', { headers: { Accept: 'text/html' } }))
  const script = startupScriptFrom(await response.text())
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
    clearTimeout: (timer) => { if (timer) timer.cancelled = true },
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
  const script = startupScriptFrom(html)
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
  const script = startupScriptFrom(html)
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
  const script = startupScriptFrom(await response.text())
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

test('Pages dispatches a guarded server wake only for an unavailable backend', async () => {
  let calls = 0, backend = 502
  const binding = {
    idFromName: (name) => { assert.equal(name, 'club'); return name },
    get: () => ({ fetch: async (_url, options) => {
      assert.equal(options.method, 'POST')
      calls++
      return Response.json({ state: 'waiting' })
    } }),
  }
  const handler = createPagesHandler(async () => new Response(null, { status: backend }))
  const wake = (origin, method = 'POST') => {
    const c = context('/__club/wake', { method, headers: origin ? { Origin: origin } : {} })
    c.env.WAKE_COORDINATOR = binding
    return handler(c)
  }
  assert.equal((await wake('https://other.example')).status, 403)
  assert.equal((await wake(null)).status, 403)
  assert.equal((await wake('https://club.pages.dev', 'GET')).status, 405)
  assert.deepEqual(await (await wake('https://club.pages.dev')).json(), { state: 'waiting' })
  assert.equal(calls, 1)
  backend = 401
  assert.deepEqual(await (await wake('https://club.pages.dev')).json(), { state: 'ready' })
  assert.equal(calls, 1)
  backend = 403
  assert.equal((await wake('https://club.pages.dev')).status, 502)
  assert.equal(calls, 1)
})

test('Pages reports an unavailable or misconfigured wake coordinator without leaking details', async () => {
  const handler = createPagesHandler(async () => new Response('offline', { status: 502 }))
  const c = context('/__club/wake', { method: 'POST', headers: { Origin: 'https://club.pages.dev' } })
  assert.equal((await handler(c)).status, 503)
  c.env.WAKE_COORDINATOR = {
    idFromName: () => 'club',
    get: () => ({ fetch: async () => new Response('private failure details', { status: 503 }) }),
  }
  const response = await handler(c)
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { state: 'error' })
})

test('configured startup page dispatches through Pages and reports limits without a direct browser request', async () => {
  const handler = createPagesHandler(async () => new Response('starting', { status: 502 }))
  const c = context('/', { headers: { Accept: 'text/html' } })
  c.env.WAKE_COORDINATOR = {}
  const html = await (await handler(c)).text()
  const script = startupScriptFrom(html)
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener() {},
  }]))
  const requests = []
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload() {} },
    Date,
    AbortController,
    fetch: async (url, options) => {
      requests.push({ url, options })
      if (url === '/__club/wake') return Response.json({ state: 'limited' }, { status: 429 })
      return Response.json({ state: 'waiting' }, { status: 503 })
    },
    setTimeout: () => 1,
    clearTimeout: () => {},
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(requests[0].url, '/__club/wake')
  assert.equal(requests[0].options.method, 'POST')
  assert.equal(requests.some(({ url }) => url === 'https://node.example/health'), false)
  assert.match(elements.message.textContent, /wake limit/)
})

test('configured startup recovers through the coordinator without browser access to Render', async () => {
  let awake = false, reloads = 0, dispatches = 0
  const handler = createPagesHandler(async () =>
    awake ? new Response(null, { status: 401 }) : new Response('offline', { status: 502 }),
  )
  const binding = {
    idFromName: () => 'club',
    get: () => ({ fetch: async () => {
      dispatches++
      awake = true
      return Response.json({ state: 'waiting' })
    } }),
  }
  const makeContext = (path, options) => {
    const c = context(path, options)
    c.env.WAKE_COORDINATOR = binding
    return c
  }
  const html = await (await handler(makeContext('/?room=abc', { headers: { Accept: 'text/html' } }))).text()
  const script = startupScriptFrom(html)
  const elements = Object.fromEntries(['title', 'message', 'retry'].map((id) => [id, {
    hidden: false, addEventListener() {},
  }]))
  const timers = []
  runInNewContext(script, {
    document: { getElementById: (id) => elements[id] },
    location: { reload: () => { reloads++ } },
    Date,
    AbortController,
    fetch: (url, options) => handler(makeContext(url, {
      method: options.method || 'GET',
      headers: options.method === 'POST' ? { Origin: 'https://club.pages.dev' } : {},
    })),
    setTimeout: (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer },
    clearTimeout: (timer) => { if (timer) timer.cancelled = true },
  })
  await new Promise((resolve) => setImmediate(resolve))
  const poll = timers.find((timer) => !timer.cancelled && timer.delay === 5000)
  if (poll) poll.callback()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(dispatches, 1)
  assert.equal(reloads, 1)
  const recovered = await handler(makeContext('/?room=abc'))
  assert.equal(recovered.headers.get('location'), '/login?next=%2F%3Froom%3Dabc')
})
