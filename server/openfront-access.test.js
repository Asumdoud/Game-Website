import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createAccessGate } from './access.js'
import { createOpenFrontAccess } from './openfront-access.js'
import { registerOpenFrontLaunch } from './openfront-launch.js'

test('club login issues single-use OpenFront tickets and revokes bridge sessions on logout', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'openfront-access-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  let time = 1700000000000
  const now = () => time
  const secret = 'test-bridge-secret-at-least-32-characters'
  const origin = 'https://club.example'
  const access = createAccessGate({ password: 'test-only-password', sessionFile: join(dir, 'sessions'), now })
  const app = express()
  app.use(createOpenFrontAccess({ access, origins: [origin], secret, now }))
  app.use(access.middleware)
  registerOpenFrontLaunch(app, { gameOrigin: 'https://game.example' })
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const base = `http://127.0.0.1:${server.address().port}`
  const login = await fetch(base + '/login', {
    method: 'POST', body: new URLSearchParams({ username: 'OpenFront Tester', password: 'test-only-password' }), redirect: 'manual',
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const unauthenticatedLaunch = await fetch(base + '/openfront/launch?next=%2Fw0%2Fgame%2Fabc', { redirect: 'manual' })
  assert.equal(unauthenticatedLaunch.status, 303)
  const launch = await fetch(base + '/openfront/launch?next=%2Fw0%2Fgame%2Fabc', { headers: { Cookie: cookie } })
  assert.equal(launch.status, 200)
  const launchHtml = await launch.text()
  assert.match(launchHtml, /https:\/\/game\.example/)
  assert.match(launchHtml, /\/w0\/game\/abc/)
  assert.match(launchHtml, /url\.hash/)
  const issue = (headers = {}) => fetch(base + '/api/openfront/ticket', {
    method: 'POST', headers: { Origin: origin, ...headers },
  })
  const bridge = (path, body, key = secret) => fetch(base + '/api/openfront/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-openfront-bridge-secret': key },
    body: JSON.stringify(body),
  })

  assert.equal((await issue()).status, 401)
  assert.equal((await issue({ Cookie: cookie, Origin: 'https://attacker.example' })).status, 403)
  assert.equal((await issue({ Cookie: cookie, Origin: '' })).status, 403)
  const issued = await issue({ Cookie: cookie })
  assert.equal(issued.headers.get('cache-control'), 'no-store')
  const { ticket, expiresIn } = await issued.json()
  assert.match(ticket, /^[a-f0-9]{64}$/)
  assert.equal(expiresIn, 30)
  assert.equal((await bridge('redeem', { ticket }, 'wrong')).status, 403)
  const redeemed = await bridge('redeem', { ticket })
  assert.equal(redeemed.status, 200)
  const { session } = await redeemed.json()
  assert.match(session, /^[a-f0-9]{64}$/)
  assert.equal((await bridge('redeem', { ticket })).status, 401)
  assert.equal((await bridge('authorize', { session }, 'wrong')).status, 403)
  const authorized = await bridge('authorize', { session })
  assert.equal(authorized.status, 200)
  const identity = await authorized.json()
  assert.equal(identity.authorized, true)
  assert.match(identity.playerId, /^[A-Za-z0-9_-]{22}$/)
  const anotherTicket = await (await issue({ Cookie: cookie })).json()
  const anotherSession = await (await bridge('redeem', anotherTicket)).json()
  assert.equal((await (await bridge('authorize', anotherSession)).json()).playerId, identity.playerId)
  assert.equal((await bridge('authorize', { session: 'invalid' })).status, 400)

  const expired = await (await issue({ Cookie: cookie })).json()
  time += 30_000
  assert.equal((await bridge('redeem', { ticket: expired.ticket })).status, 401)
  const pending = await (await issue({ Cookie: cookie })).json()
  await fetch(base + '/logout', { method: 'POST', headers: { Cookie: cookie }, redirect: 'manual' })
  assert.equal((await bridge('authorize', { session })).status, 401)
  assert.equal((await bridge('redeem', { ticket: pending.ticket })).status, 401)
  assert.equal((await issue({ Cookie: cookie })).status, 401)

  const secondLogin = await fetch(base + '/login', {
    method: 'POST', body: new URLSearchParams({ username: 'OpenFront Guest', password: 'test-only-password' }), redirect: 'manual',
  })
  const secondCookie = secondLogin.headers.get('set-cookie').split(';')[0]
  const secondTicket = await (await issue({ Cookie: secondCookie })).json()
  const secondSession = await (await bridge('redeem', secondTicket)).json()
  time += 14 * 24 * 60 * 60 * 1000
  assert.equal((await bridge('authorize', secondSession)).status, 401)
})

test('bridge requires a configured secret and a real club gate', () => {
  const access = createAccessGate({ password: '', production: false })
  assert.throws(() => createOpenFrontAccess({ access, origins: [], secret: 'x'.repeat(32) }), /password gate/)
  assert.throws(() => createOpenFrontAccess({ access, origins: [], secret: 'short' }), /32 characters/)
  assert.doesNotThrow(() => createOpenFrontAccess({ access, origins: [] }))
})
