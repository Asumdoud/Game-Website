import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createAccessGate, safeReturn } from './access.js'
test('private gate protects app/media, creates an HttpOnly session and revokes logout', async (t) => {
  const app = express(),
    gate = createAccessGate({ password: 'test-only-password', production: false })
  app.use(gate.middleware)
  app.get('/', (_req, res) => res.send('private app'))
  app.get('/api/library/audio/test', (_req, res) => res.send('private audio'))
  const server = app.listen(0)
  await new Promise((r) => server.once('listening', r))
  t.after(() => server.closeAllConnections())
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  const locked = await fetch(base, { redirect: 'manual' })
  assert.equal(locked.status, 303)
  assert.equal(locked.headers.get('location'), '/login')
  assert.equal((await fetch(base + '/api/library/audio/test')).status, 401)
  assert.equal((await fetch(base + '/health')).status, 200)
  assert.equal((await fetch(base + '/api/access')).status, 401)
  assert.equal(safeReturn('//outside.example'), '/')
  assert.equal(safeReturn('/\\outside.example'), '/')
  const invite = await fetch(base + '/?room=ABCDEF', { redirect: 'manual' })
  assert.equal(invite.headers.get('location'), '/login?next=%2F%3Froom%3DABCDEF')
  assert.match(
    await (await fetch(base + '/login?next=%2F%3Froom%3DABCDEF')).text(),
    /name="next" value="\/\?room=ABCDEF"/,
  )

  assert.equal(
    (
      await fetch(base + '/login', {
        method: 'POST',
        body: new URLSearchParams({ password: 'wrong' }),
      })
    ).status,
    401,
  )
  const login = await fetch(base + '/login', {
    method: 'POST',
    body: new URLSearchParams({ password: 'test-only-password' }),
    redirect: 'manual',
  })
  assert.equal(login.status, 303)
  const raw = login.headers.get('set-cookie')
  assert.match(raw, /HttpOnly/)
  const cookie = raw.split(';')[0]
  assert.ok(gate.authorized({ headers: { cookie } }))
  assert.equal((await fetch(base + '/api/access', { headers: { cookie } })).status, 200)
  assert.equal(await (await fetch(base, { headers: { cookie } })).text(), 'private app')
  await fetch(base + '/logout', { method: 'POST', headers: { cookie }, redirect: 'manual' })
  assert.equal(gate.authorized({ headers: { cookie } }), false)
  assert.throws(() => createAccessGate({ password: 'short', production: true }))
  assert.throws(() => createAccessGate({ password: '', production: true }))
})
