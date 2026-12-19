import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from '../../node_modules/express/index.js'
import { WebSocket } from 'ws'
import { encodeClientMessage, decodeServerMessage } from '../packages/shared/src/ZbinWire.ts'
import { createAccessGate } from '../../server/access.js'
import { createOpenFrontAccess } from '../../server/openfront-access.js'
import { createClubGateway } from '../scripts/club-gateway.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const gameOrigin = 'http://127.0.0.1:19081'
const secret = 'local-smoke-test-bridge-secret-32-characters'

test('real private worker accepts club tokens and joins, then revokes access', { timeout: 60000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'openfront-real-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const access = createAccessGate({ password: 'local-smoke-password', sessionFile: join(dir, 'sessions') })
  const app = express()
  app.use(createOpenFrontAccess({ access, origins: ['http://club.example'], secret }))
  app.use(access.middleware)
  const hub = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => hub.once('listening', resolve))
  t.after(() => { hub.closeAllConnections(); hub.close() })
  const hubUrl = `http://127.0.0.1:${hub.address().port}`
  const gateway = createClubGateway({
    hubOrigin: hubUrl, clubSiteOrigin: 'http://club.example', publicOrigin: gameOrigin,
    secret, allowHttp: true, checkIntervalMs: 100,
  })
  await new Promise((resolve, reject) => {
    gateway.once('error', reject)
    gateway.listen(19081, '127.0.0.1', resolve)
  })
  t.after(() => { gateway.closeAllConnections(); gateway.close() })
  const child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'src/server/Server.ts'], {
    cwd: root, detached: true,
    env: { ...process.env, PRIVATE_CLUB_MODE: '1', GAME_ENV: 'prod', DOMAIN: 'private-club',
      NUM_WORKERS: '1', INSTANCE_LETTER: 'a', TURNSTILE_SITE_KEY: 'private-club',
      OPENFRONT_PUBLIC_ORIGIN: gameOrigin, PORT: '19081', GIT_COMMIT: 'club-smoke',
      GAME_HOST: '', SITE_HOST: '', SUBDOMAIN: '', GAME_DOMAIN: '', ALLOWED_FLARES: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let logs = ''
  child.stdout.on('data', (data) => { logs += data })
  child.stderr.on('data', (data) => { logs += data })
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      process.kill(-child.pid, 'SIGTERM')
      await new Promise((resolve) => child.once('exit', resolve))
    }
  })

  const login = await fetch(hubUrl + '/login', {
    method: 'POST', body: new URLSearchParams({ username: 'Club Member', password: 'local-smoke-password' }), redirect: 'manual',
  })
  const clubCookie = login.headers.get('set-cookie').split(';')[0]
  const ticketResponse = await fetch(hubUrl + '/api/openfront/ticket', {
    method: 'POST', headers: { Origin: 'http://club.example', Cookie: clubCookie },
  })
  const { ticket } = await ticketResponse.json()
  const exchange = await fetch(gameOrigin + '/__club/exchange', {
    method: 'POST', headers: { Origin: gameOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket }),
  })
  assert.equal(exchange.status, 200)
  const gameCookie = exchange.headers.get('set-cookie').split(';')[0]
  const refresh = await fetch(gameOrigin + '/__club/api/auth/refresh', {
    method: 'POST', headers: { Origin: gameOrigin, Cookie: gameCookie },
  })
  const { jwt } = await refresh.json()
  assert.ok(jwt)
  let created
  for (let i = 0; i < 80; i++) {
    created = await fetch(gameOrigin + '/api/create_game', {
      method: 'POST', headers: { Origin: gameOrigin, Cookie: gameCookie, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (created.status !== 502) break
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  const body = await created.text()
  assert.equal(created.status, 200, `create failed: ${body}\n${logs}`)
  const game = JSON.parse(body)
  assert.equal(game.workerPath, 'w0')
  const invite = await fetch(gameOrigin + `/w0/game/${game.gameID}`, {
    headers: { Cookie: gameCookie, Accept: 'text/html' },
  })
  assert.equal(invite.status, 200)
  assert.match(await invite.text(), /privateClub:\s*true/)
  const ws = new WebSocket(gameOrigin.replace('http:', 'ws:') + '/w0', {
    headers: { Origin: gameOrigin, Cookie: gameCookie },
  })
  t.after(() => ws.terminate())
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject) })
  const joined = new Promise((resolve, reject) => {
    ws.on('message', (message) => {
      try { resolve(decodeServerMessage(new Uint8Array(message), undefined)) } catch (error) { reject(error) }
    })
    ws.once('close', (code, reason) => reject(Error(`socket closed ${code}: ${reason}\n${logs}`)))
  })
  ws.send(encodeClientMessage({
    type: 'join', gameID: game.gameID, username: 'Club Player', clanTag: null,
    turnstileToken: null, token: jwt, gitCommit: 'club-smoke',
  }, undefined))
  const message = await joined
  assert.equal(message.type, 'lobby_info', JSON.stringify(message))
  assert.equal(message.lobby.gameID, game.gameID)
  assert.ok(message.lobby.clients.some((client) => client.username === 'Club Player'))
  const secondLogin = await fetch(hubUrl + '/login', {
    method: 'POST', body: new URLSearchParams({ username: 'Club Guest', password: 'local-smoke-password' }), redirect: 'manual',
  })
  const secondClubCookie = secondLogin.headers.get('set-cookie').split(';')[0]
  const secondTicket = await (await fetch(hubUrl + '/api/openfront/ticket', {
    method: 'POST', headers: { Origin: 'http://club.example', Cookie: secondClubCookie },
  })).json()
  const secondExchange = await fetch(gameOrigin + '/__club/exchange', {
    method: 'POST', headers: { Origin: gameOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify(secondTicket),
  })
  const secondCookie = secondExchange.headers.get('set-cookie').split(';')[0]
  const secondRefresh = await fetch(gameOrigin + '/__club/api/auth/refresh', {
    method: 'POST', headers: { Origin: gameOrigin, Cookie: secondCookie },
  })
  const secondJwt = (await secondRefresh.json()).jwt
  const guest = new WebSocket(gameOrigin.replace('http:', 'ws:') + '/w0', {
    headers: { Origin: gameOrigin, Cookie: secondCookie },
  })
  t.after(() => guest.terminate())
  await new Promise((resolve, reject) => { guest.once('open', resolve); guest.once('error', reject) })
  const guestJoined = new Promise((resolve, reject) => {
    guest.once('message', (message) => {
      try { resolve(decodeServerMessage(new Uint8Array(message), undefined)) } catch (error) { reject(error) }
    })
    guest.once('close', (code, reason) => reject(Error(`guest closed ${code}: ${reason}\n${logs}`)))
  })
  guest.send(encodeClientMessage({
    type: 'join', gameID: game.gameID, username: 'Club Guest', clanTag: null,
    turnstileToken: null, token: secondJwt, gitCommit: 'club-smoke',
  }, undefined))
  const guestInfo = await guestJoined
  assert.equal(guestInfo.type, 'lobby_info', JSON.stringify(guestInfo))
  assert.equal(guestInfo.lobby.clients.length, 2)
  guest.close()
  await new Promise((resolve) => guest.once('close', resolve))
  const reconnect = new WebSocket(gameOrigin.replace('http:', 'ws:') + '/w0', {
    headers: { Origin: gameOrigin, Cookie: secondCookie },
  })
  t.after(() => reconnect.terminate())
  await new Promise((resolve, reject) => { reconnect.once('open', resolve); reconnect.once('error', reject) })
  const rejoined = new Promise((resolve, reject) => {
    reconnect.once('message', (message) => {
      try { resolve(decodeServerMessage(new Uint8Array(message), undefined)) } catch (error) { reject(error) }
    })
    reconnect.once('close', (code, reason) => reject(Error(`reconnect closed ${code}: ${reason}\n${logs}`)))
  })
  reconnect.send(encodeClientMessage({
    type: 'join', gameID: game.gameID, username: 'Club Guest', clanTag: null,
    turnstileToken: null, token: secondJwt, gitCommit: 'club-smoke',
  }, undefined))
  const rejoinedInfo = await rejoined
  assert.equal(rejoinedInfo.type, 'lobby_info', JSON.stringify(rejoinedInfo))
  assert.equal(rejoinedInfo.lobby.gameID, game.gameID)
  assert.equal(rejoinedInfo.lobby.clients.length, 2)
  const started = new Promise((resolve, reject) => {
    const handler = (data) => {
      try {
        const event = decodeServerMessage(new Uint8Array(data), undefined)
        if (event.type === 'start') {
          ws.off('message', handler)
          resolve(event)
        } else if (event.type === 'error') reject(Error(JSON.stringify(event)))
      } catch (error) { reject(error) }
    }
    ws.on('message', handler)
    ws.once('close', (code, reason) => reject(Error(`host closed ${code}: ${reason}\n${logs}`)))
  })
  ws.send(encodeClientMessage({ type: 'intent', intent: { type: 'toggle_game_start_timer' } }, undefined))
  const start = await started
  assert.equal(start.gameStartInfo.players.length, 2)
  reconnect.close()
  await new Promise((resolve) => reconnect.once('close', resolve))
  const inGame = new WebSocket(gameOrigin.replace('http:', 'ws:') + '/w0', {
    headers: { Origin: gameOrigin, Cookie: secondCookie },
  })
  t.after(() => inGame.terminate())
  await new Promise((resolve, reject) => { inGame.once('open', resolve); inGame.once('error', reject) })
  const inGameJoined = new Promise((resolve, reject) => {
    inGame.once('message', (message) => {
      try { resolve(decodeServerMessage(new Uint8Array(message), undefined)) } catch (error) { reject(error) }
    })
    inGame.once('close', (code, reason) => reject(Error(`in-game reconnect closed ${code}: ${reason}\n${logs}`)))
  })
  inGame.send(encodeClientMessage({
    type: 'rejoin', gameID: game.gameID, token: secondJwt, lastTurn: 0, gitCommit: 'club-smoke',
  }, undefined))
  const restored = await inGameJoined
  assert.equal(restored.type, 'start', JSON.stringify(restored))
  assert.equal(restored.myClientID, rejoinedInfo.myClientID)
  const closed = new Promise((resolve) => inGame.once('close', resolve))
  await fetch(hubUrl + '/logout', { method: 'POST', headers: { Cookie: secondClubCookie }, redirect: 'manual' })
  await closed
  assert.equal((await fetch(gameOrigin + '/', { headers: { Cookie: secondCookie } })).status, 401)
})
