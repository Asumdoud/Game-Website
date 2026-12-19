import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPublicKey, verify } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { WebSocket, WebSocketServer } from 'ws'
import { createAccessGate } from './access.js'
import { createOpenFrontAccess } from './openfront-access.js'
import { createClubGateway } from '../openfront/scripts/club-gateway.mjs'

test('private gateway verifies the club handoff for HTTP and WebSockets and closes sockets after logout', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'openfront-gateway-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const secret = 'test-bridge-secret-at-least-32-characters'
  const clubSite = 'http://club.example'
  const gameSite = 'http://game.example'
  const access = createAccessGate({ password: 'test-only-password', sessionFile: join(dir, 'sessions') })
  const app = express()
  app.use(createOpenFrontAccess({ access, origins: [clubSite], secret }))
  app.use(access.middleware)
  const hub = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => hub.once('listening', resolve))
  t.after(() => { hub.closeAllConnections(); hub.close() })
  const hubUrl = `http://127.0.0.1:${hub.address().port}`

  const upstream = createServer((req, res) => {
    res.setHeader('content-type', 'text/plain')
    res.end(`${req.url}|${req.headers.cookie || ''}|${req.headers['x-openfront-bridge-secret'] || ''}|${req.headers['x-forwarded-proto']}|${req.headers['x-real-ip'] || ''}`)
  })
  const sockets = new WebSocketServer({ server: upstream })
  sockets.on('connection', (ws) => ws.send('connected'))
  upstream.listen(0, '127.0.0.1')
  await new Promise((resolve) => upstream.once('listening', resolve))
  t.after(() => { sockets.close(); upstream.closeAllConnections(); upstream.close() })
  const gateway = createClubGateway({
    hubOrigin: hubUrl, clubSiteOrigin: clubSite, publicOrigin: gameSite, secret,
    allowHttp: true, masterPort: upstream.address().port, workerPort: upstream.address().port, checkIntervalMs: 30,
  })
  gateway.listen(0, '127.0.0.1')
  await new Promise((resolve) => gateway.once('listening', resolve))
  t.after(() => { gateway.closeAllConnections(); gateway.close() })
  const base = `http://127.0.0.1:${gateway.address().port}`
  const login = await fetch(hubUrl + '/login', {
    method: 'POST', body: new URLSearchParams({ username: 'Gateway Tester', password: 'test-only-password' }), redirect: 'manual',
  })
  const clubCookie = login.headers.get('set-cookie').split(';')[0]
  const issued = await fetch(hubUrl + '/api/openfront/ticket', {
    method: 'POST', headers: { Origin: clubSite, Cookie: clubCookie },
  })
  const { ticket } = await issued.json()
  assert.equal((await fetch(base + '/assets/private.js')).status, 401)
  const locked = await fetch(base + '/w0/game/abc?invite=1', { headers: { Accept: 'text/html' } })
  assert.equal(locked.status, 401)
  assert.match(await locked.text(), /club\.example\/openfront\/launch\?next=/)
  const exchange = (origin) => fetch(base + '/__club/exchange', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket }),
  })
  assert.equal((await exchange('http://attacker.example')).status, 403)
  const redeemed = await exchange(gameSite)
  assert.equal(redeemed.status, 200)
  const gameCookie = redeemed.headers.get('set-cookie').split(';')[0]
  assert.equal((await exchange(gameSite)).status, 401)
  assert.equal(await (await fetch(base + '/w0/asset', {
    headers: { Cookie: gameCookie, 'x-openfront-bridge-secret': 'forged', 'x-forwarded-proto': 'https', 'x-real-ip': 'forged' },
  })).text(), '/w0/asset|||http|')
  assert.equal((await fetch(base + '/api/create_game', {
    method: 'POST', headers: { Cookie: gameCookie, Origin: 'http://attacker.example' },
  })).status, 403)

  const refresh = await fetch(base + '/__club/api/auth/refresh', {
    method: 'POST', headers: { Cookie: gameCookie, Origin: gameSite },
  })
  const { jwt } = await refresh.json()
  const [header, payload, signature] = jwt.split('.')
  const jwks = await (await fetch(base + '/__club/api/.well-known/jwks.json')).json()
  assert.ok(verify(null, Buffer.from(`${header}.${payload}`), createPublicKey({ key: jwks.keys[0], format: 'jwk' }), Buffer.from(signature, 'base64url')))
  assert.equal(JSON.parse(Buffer.from(payload, 'base64url')).iss, gameSite + '/__club/api')
  const restarted = createClubGateway({
    hubOrigin: hubUrl, clubSiteOrigin: clubSite, publicOrigin: gameSite, secret, allowHttp: true,
  })
  restarted.listen(0, '127.0.0.1')
  await new Promise((resolve) => restarted.once('listening', resolve))
  t.after(() => { restarted.closeAllConnections(); restarted.close() })
  const restartKeys = await (await fetch(`http://127.0.0.1:${restarted.address().port}/__club/api/.well-known/jwks.json`)).json()
  assert.deepEqual(restartKeys, jwks)

  const denied = new WebSocket(base.replace('http:', 'ws:') + '/w0/lobbies', {
    headers: { Origin: gameSite },
  })
  const deniedStatus = await new Promise((resolve) => {
    denied.on('unexpected-response', (_req, response) => resolve(response.statusCode))
    denied.on('error', () => {})
  })
  assert.equal(deniedStatus, 401)
  denied.terminate()
  const crossOrigin = new WebSocket(base.replace('http:', 'ws:') + '/w0/lobbies', {
    headers: { Origin: 'http://attacker.example', Cookie: gameCookie },
  })
  const crossOriginStatus = await new Promise((resolve) => {
    crossOrigin.on('unexpected-response', (_req, response) => resolve(response.statusCode))
    crossOrigin.on('error', () => {})
  })
  assert.equal(crossOriginStatus, 403)
  crossOrigin.terminate()
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/w0/lobbies', {
    headers: { Origin: gameSite, Cookie: gameCookie },
  })
  assert.equal(await new Promise((resolve, reject) => {
    ws.once('message', (message) => resolve(message.toString()))
    ws.once('error', reject)
  }), 'connected')
  const closed = new Promise((resolve) => ws.once('close', resolve))
  await fetch(hubUrl + '/logout', { method: 'POST', headers: { Cookie: clubCookie }, redirect: 'manual' })
  await closed
  assert.equal((await fetch(base + '/assets/private.js', { headers: { Cookie: gameCookie } })).status, 401)
})

test('private gateway fails closed when bridge authentication is misconfigured or unavailable', async (t) => {
  const gameSite = 'http://game.example'
  const gateway = createClubGateway({
    hubOrigin: 'http://hub.example', clubSiteOrigin: 'http://club.example', publicOrigin: gameSite,
    secret: 'test-bridge-secret-at-least-32-characters', allowHttp: true,
    fetcher: async () => new Response(null, { status: 403 }),
  })
  gateway.listen(0, '127.0.0.1')
  await new Promise((resolve) => gateway.once('listening', resolve))
  t.after(() => { gateway.closeAllConnections(); gateway.close() })
  const base = `http://127.0.0.1:${gateway.address().port}`
  assert.equal((await fetch(base + '/', { headers: { Cookie: `openfront_session=${'a'.repeat(64)}` } })).status, 503)
})
