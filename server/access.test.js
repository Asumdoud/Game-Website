import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createAccessGate, safeReturn } from './access.js'

async function startAccessServer(t, options) {
  const gate = createAccessGate(options)
  const app = express()
  app.use(gate.middleware)
  app.get('/private', (_req, res) => res.send('private'))
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  return { gate, base: `http://127.0.0.1:${server.address().port}` }
}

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
    body: new URLSearchParams({ username: 'Preview Tester', password: 'wrong' }),
  })
  assert.equal(previewWrong.status, 401)
  const previewLogin = await fetch(base + '/login', {
    method: 'POST',
    headers: {
      Origin: 'https://codex-mobile-cards.game-website-ez4.pages.dev',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ username: 'Mia', password: 'test-only-password', next: '/?room=ABCDEF' }),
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
    body: new URLSearchParams({ username: 'Preview Tester', password: 'wrong' }),
  })
  assert.equal(externalOrigin.status, 403)
  if (previousClientOrigin === undefined) delete process.env.CLIENT_ORIGIN
  else process.env.CLIENT_ORIGIN = previousClientOrigin

  assert.equal(
    (
      await fetch(base + '/login', {
        method: 'POST',
        body: new URLSearchParams({ username: 'Preview Tester', password: 'wrong' }),
      })
    ).status,
    401,
  )
  const login = await fetch(base + '/login', {
    method: 'POST',
    body: new URLSearchParams({ username: 'Friend', password: 'test-only-password' }),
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

test('login form requires a display name before the password field', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-access-form-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { base } = await startAccessServer(t, {
    password: 'test-only-password',
    production: false,
    sessionFile: join(dir, 'sessions'),
  })
  const form = await (await fetch(base + '/login')).text()
  const nameInput = form.match(/<input\b[^>]*\bname="username"[^>]*>/)?.[0]
  assert.ok(nameInput, 'login form contains a display-name input')
  assert.match(nameInput, /\brequired(?:\s|>)/)
  assert.match(nameInput, /\bmaxlength="20"/)
  assert.ok(form.indexOf('name="username"') < form.indexOf('name="password"'))
})

test('login screen applies the browser-saved theme before showing the sign-in form', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-access-theme-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { base } = await startAccessServer(t, {
    password: 'test-only-password',
    production: false,
    sessionFile: join(dir, 'sessions'),
  })
  const html = await (await fetch(base + '/login')).text()
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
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

  assert.ok(script, 'login page includes the shared theme bootstrap')
  runInNewContext(script, {
    document: { documentElement: root },
    localStorage: { getItem: () => 'everforest' },
    matchMedia: () => ({ matches: false }),
  })

  assert.equal(root.dataset.palette, 'everforest')
  assert.equal(root.dataset.colorScheme, 'dark')
  assert.equal(values.get('--club-bg'), '#2d353b')
})

test('rejects blank and 21-character display names with a clear login-page message', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-access-name-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { base } = await startAccessServer(t, {
    password: 'test-only-password',
    production: false,
    sessionFile: join(dir, 'sessions'),
  })
  for (const username of ['   ', 'x'.repeat(21)]) {
    const response = await fetch(base + '/login', {
      method: 'POST',
      body: new URLSearchParams({ username, password: 'test-only-password' }),
      redirect: 'manual',
    })
    assert.equal(response.status, 400)
    assert.match(await response.text(), /display name/i)
    assert.equal(response.headers.get('set-cookie'), null)
  }
})

test('trims an arbitrary Unicode display name and returns it with the session', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-access-name-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { gate, base } = await startAccessServer(t, {
    password: 'test-only-password',
    production: false,
    sessionFile: join(dir, 'sessions'),
  })
  const login = await fetch(base + '/login', {
    method: 'POST',
    body: new URLSearchParams({ username: '  Mia 🍊  ', password: 'test-only-password' }),
    redirect: 'manual',
  })
  assert.equal(login.status, 303)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const response = await fetch(base + '/api/access', { headers: { cookie } })
  assert.deepEqual(await response.json(), { authenticated: true, username: 'Mia 🍊' })
  assert.equal(gate.usernameForSession(gate.sessionHandle({ headers: { cookie } })), 'Mia 🍊')
})

test('password-free local access remains authenticated without a display name', async (t) => {
  const { base } = await startAccessServer(t, { password: '', production: false })
  const response = await fetch(base + '/api/access')
  assert.deepEqual(await response.json(), { authenticated: true })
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
    app.get('/private', (_req, res) => res.send('private'))
    const server = app.listen(0)
    await new Promise((resolve) => server.once('listening', resolve))
    t.after(() => { server.closeAllConnections(); server.close() })
    return { gate, base: `http://127.0.0.1:${server.address().port}` }
  }
  const first = await start()
  const login = async (base, username) => {
    const response = await fetch(base + '/login', {
      method: 'POST', body: new URLSearchParams({ username, password: options.password }), redirect: 'manual',
    })
    assert.equal(response.status, 303)
    const raw = response.headers.get('set-cookie')
    assert.match(raw, /Max-Age=1209600/)
    assert.match(raw, /HttpOnly; SameSite=Lax;.*Secure/)
    return raw.split(';')[0]
  }
  const cookie = await login(first.base, 'Mia')
  const saved = JSON.parse(readFileSync(sessionFile, 'utf8'))
  assert.equal(saved[0].length, 3)
  assert.equal(saved[0][2], 'Mia')
  assert.ok(!readFileSync(sessionFile, 'utf8').includes(cookie.slice('club_session='.length)))
  time += 14 * 86400000 - 1
  const restarted = await start()
  assert.ok(restarted.gate.authorized({ headers: { cookie } }))
  const sessionKey = restarted.gate.sessionHandle({ headers: { cookie } })
  assert.equal(restarted.gate.usernameForSession(sessionKey), 'Mia')
  const access = await fetch(restarted.base + '/api/access', { headers: { cookie } })
  assert.equal(access.status, 200)
  assert.deepEqual(await access.json(), { authenticated: true, username: 'Mia' })
  time++
  assert.equal(restarted.gate.authorized({ headers: { cookie } }), false)
  assert.equal(restarted.gate.usernameForSession(sessionKey), null)
  assert.equal((await fetch(restarted.base + '/api/access', { headers: { cookie } })).status, 401)

  const fresh = await login(restarted.base, 'Nia')
  const other = await login(restarted.base, 'Omar')
  assert.equal(createAccessGate({ ...options, password: 'another-test-password' }).authorized({ headers: { cookie: fresh } }), false)
  await fetch(restarted.base + '/logout', { method: 'POST', headers: { cookie: fresh }, redirect: 'manual' })
  assert.equal(
    restarted.gate.usernameForSession(restarted.gate.sessionHandle({ headers: { cookie: fresh } })),
    null,
  )
  const afterLogout = await start()
  assert.equal(afterLogout.gate.authorized({ headers: { cookie: fresh } }), false)
  assert.equal(afterLogout.gate.authorized({ headers: { cookie: other } }), true)
  assert.equal(afterLogout.gate.authorized({ headers: { cookie: other + 'x' } }), false)
  const legacyRows = JSON.parse(readFileSync(sessionFile, 'utf8')).map(([key, expiresAt]) => [key, expiresAt])
  writeFileSync(sessionFile, JSON.stringify(legacyRows))
  const migrated = await start()
  assert.equal((await fetch(migrated.base + '/api/access', { headers: { cookie: other } })).status, 401)
  const redirected = await fetch(migrated.base + '/private', {
    headers: { cookie: other },
    redirect: 'manual',
  })
  assert.equal(redirected.status, 303)
  assert.equal(redirected.headers.get('location'), '/login?next=%2Fprivate')
  assert.equal(
    migrated.gate.usernameForSession(migrated.gate.sessionHandle({ headers: { cookie: other } })),
    null,
  )
})
