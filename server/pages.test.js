import { test } from 'node:test'
import assert from 'node:assert/strict'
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
