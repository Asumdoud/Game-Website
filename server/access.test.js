import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createAccessGate, safeReturn } from './access.js'
test('private gate protects app/media, creates an HttpOnly session and revokes logout', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-access-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const app = express(),
    gate = createAccessGate({ password: 'test-only-password', production: false, sessionFile: join(dir, 'sessions') })
  const revoked = []
  gate.onSessionRevoked((key) => revoked.push(key))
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

  const previousClientOrigin = process.env.CLIENT_ORIGIN
  process.env.CLIENT_ORIGIN = 'https://game-website-ez4.pages.dev'
  const previewWrong = await fetch(base + '/login', {
    method: 'POST',
    headers: {
      Origin: 'https://codex-mobile-cards.game-website-ez4.pages.dev',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ password: 'wrong' }),
  })
  assert.equal(previewWrong.status, 401)
  const previewLogin = await fetch(base + '/login', {
    method: 'POST',
    headers: {
      Origin: 'https://codex-mobile-cards.game-website-ez4.pages.dev',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ password: 'test-only-password', next: '/?room=ABCDEF' }),
    redirect: 'manual',
  })
  assert.equal(previewLogin.status, 303)
  assert.equal(previewLogin.headers.get('location'), '/?room=ABCDEF')
  const externalOrigin = await fetch(base + '/login', {
    method: 'POST',
    headers: {
      Origin: 'https://attacker.example',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ password: 'wrong' }),
  })
  assert.equal(externalOrigin.status, 403)
  if (previousClientOrigin === undefined) delete process.env.CLIENT_ORIGIN
  else process.env.CLIENT_ORIGIN = previousClientOrigin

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
  assert.equal(revoked.length, 1)
  assert.throws(() => createAccessGate({ password: 'short', production: true }))
  assert.throws(() => createAccessGate({ password: '', production: true }))
})

test('sessions survive restarts for 14 days and logout remains revoked after restart', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-access-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const sessionFile = join(dir, 'sessions')
  let time = 1700000000000
  const options = { password: 'test-only-password', production: true, sessionFile, now: () => time }
  const start = async () => {
    const gate = createAccessGate(options)
    const app = express()
    app.use(gate.middleware)
    const server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    t.after(() => { server.closeAllConnections(); server.close() })
    return { gate, base: `http://127.0.0.1:${server.address().port}` }
  }
  const first = await start()
  const login = async (base) => {
    const response = await fetch(base + '/login', {
      method: 'POST', body: new URLSearchParams({ password: options.password }), redirect: 'manual',
    })
    assert.equal(response.status, 303)
    const raw = response.headers.get('set-cookie')
    assert.match(raw, /Max-Age=1209600/)
    assert.match(raw, /HttpOnly; SameSite=Lax;.*Secure/)
    return raw.split(';')[0]
  }
  const cookie = await login(first.base)
  assert.ok(!readFileSync(sessionFile, 'utf8').includes(cookie.slice('club_session='.length)))
  time += 14 * 86400000 - 1
  const restarted = await start()
  assert.ok(restarted.gate.authorized({ headers: { cookie } }))
  assert.equal((await fetch(restarted.base + '/api/access', { headers: { cookie } })).status, 200)
  time++
  assert.equal(restarted.gate.authorized({ headers: { cookie } }), false)
  assert.equal((await fetch(restarted.base + '/api/access', { headers: { cookie } })).status, 401)

  const fresh = await login(restarted.base)
  const other = await login(restarted.base)
  assert.equal(createAccessGate({ ...options, password: 'another-test-password' }).authorized({ headers: { cookie: fresh } }), false)
  await fetch(restarted.base + '/logout', { method: 'POST', headers: { cookie: fresh }, redirect: 'manual' })
  const afterLogout = await start()
  assert.equal(afterLogout.gate.authorized({ headers: { cookie: fresh } }), false)
  assert.equal(afterLogout.gate.authorized({ headers: { cookie: other } }), true)
  assert.equal(afterLogout.gate.authorized({ headers: { cookie: other + 'x' } }), false)
})
