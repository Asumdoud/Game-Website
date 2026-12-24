import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { io } from 'socket.io-client'

const password = 'play-count-start-integration'
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function unusedPort() {
  const listener = createServer()
  await new Promise((resolve, reject) =>
    listener.listen(0, '127.0.0.1', (error) => error ? reject(error) : resolve()),
  )
  const { port } = listener.address()
  await new Promise((resolve, reject) =>
    listener.close((error) => error ? reject(error) : resolve()),
  )
  return port
}

async function stopServer(child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  await exited
}

function testDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'club-play-count-starts-'))
  const children = []
  t.after(async () => {
    await Promise.all(children.map(stopServer))
    rmSync(directory, { recursive: true, force: true })
  })
  return { directory, children }
}

async function startServer({ directory, children }) {
  const port = await unusedPort()
  const base = `http://127.0.0.1:${port}`
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      CLUB_PASSWORD: password,
      CLUB_SESSION_FILE: join(directory, 'sessions.json'),
      CLIENT_ORIGIN: base,
      GAME_ARCHIVE_ROOT: '',
      HOST: '127.0.0.1',
      PORT: String(port),
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const errors = []
  child.stderr.on('data', (data) => errors.push(data.toString()))
  children.push(child)

  let ready = false
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null)
      throw Error(`Game server exited early: ${errors.join('')}`)
    try {
      if ((await fetch(`${base}/health`)).ok) {
        ready = true
        break
      }
    } catch {}
    await delay(20)
  }
  assert.equal(ready, true, `Game server did not start. ${errors.join('')}`)
  return { base, child, errors }
}

async function login(base, username) {
  const response = await fetch(`${base}/login`, {
    method: 'POST',
    body: new URLSearchParams({ username, password }),
    redirect: 'manual',
  })
  assert.equal(response.status, 303)
  const setCookie = response.headers.get('set-cookie')
  assert.ok(setCookie)
  return setCookie.split(';')[0]
}

function clientFor(t, base, cookie) {
  const socket = io(base, {
    autoConnect: false,
    extraHeaders: { Cookie: cookie },
    reconnection: false,
    timeout: 3000,
  })
  socket.on('state', (state) => {
    socket.latestState = state
  })
  t.after(() => socket.disconnect())
  return socket
}

async function connect(socket) {
  const connected = new Promise((resolve, reject) => {
    socket.once('connect', resolve)
    socket.once('connect_error', reject)
  })
  socket.connect()
  await connected
  return socket
}

function waitForState(socket, predicate, timeout = 5000) {
  if (socket.latestState && predicate(socket.latestState))
    return Promise.resolve(socket.latestState)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('state', onState)
      reject(Error('Timed out waiting for a multiplayer state update.'))
    }, timeout)
    const onState = (state) => {
      if (!predicate(state)) return
      clearTimeout(timer)
      socket.off('state', onState)
      resolve(state)
    }
    socket.on('state', onState)
  })
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(event, payload, (error, result) =>
      error ? reject(error) : resolve(result),
    )
  })
}

async function playCounts(base, cookie) {
  const response = await fetch(`${base}/api/play-counts`, {
    headers: { Cookie: cookie },
  })
  assert.equal(response.status, 200)
  return (await response.json()).counts
}

async function waitUntil(predicate, message, timeout = 5000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (predicate()) return
    await delay(20)
  }
  assert.fail(message)
}

test('counts accepted multiplayer starts once and persists them across server restarts', {
  timeout: 60000,
}, async (t) => {
  const resources = testDirectory(t)
  let server = await startServer(resources)
  const hostCookie = await login(server.base, 'Host')
  const guestCookie = await login(server.base, 'Guest')
  const host = await connect(clientFor(t, server.base, hostCookie))
  const guest = await connect(clientFor(t, server.base, guestCookie))

  const created = await emitAck(host, 'create', { type: 'strategy', name: 'Host' })
  assert.ok(created.token)
  await waitForState(host, (state) => state.phase === 'lobby' && state.players.length === 1)
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 0)

  const joined = await emitAck(guest, 'join', {
    code: created.code,
    name: 'Guest',
  })
  assert.equal(joined.code, created.code)
  await Promise.all([
    waitForState(host, (state) => state.phase === 'lobby' && state.players.length === 2),
    waitForState(guest, (state) => state.phase === 'lobby' && state.players.length === 2),
  ])
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 0)

  assert.deepEqual(
    await emitAck(host, 'action', {
      type: 'settings',
      settings: { rounds: 4, seconds: 45, target: 9 },
    }),
    { ok: true },
  )
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 0)

  const rejectedStart = await emitAck(guest, 'action', { type: 'start' })
  assert.match(rejectedStart.error, /not available/i)
  assert.equal(host.latestState.phase, 'lobby')
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 0)

  assert.deepEqual(await emitAck(host, 'action', { type: 'start' }), { ok: true })
  await waitForState(host, (state) => state.phase === 'playing')
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 1)

  assert.deepEqual(
    await emitAck(guest, 'action', {
      type: 'move',
      from: 1,
      to: 2,
      troops: 3,
    }),
    { ok: true },
  )
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 1)

  const repeatedStart = await emitAck(host, 'action', { type: 'start' })
  assert.match(repeatedStart.error, /not available/i)
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 1)

  assert.deepEqual(await emitAck(host, 'action', { type: 'lobby' }), { ok: true })
  await waitForState(host, (state) => state.phase === 'lobby')
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 1)

  const disconnected = once(guest, 'disconnect')
  guest.disconnect()
  await disconnected
  await delay(50)
  const reconnectedGuest = await connect(clientFor(t, server.base, guestCookie))
  const rejoined = await emitAck(reconnectedGuest, 'join', {
    code: created.code,
    token: joined.token,
  })
  assert.equal(rejoined.code, created.code)
  await waitForState(
    reconnectedGuest,
    (state) => state.phase === 'lobby' && state.players.length === 2,
  )
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 1)

  assert.deepEqual(await emitAck(host, 'action', { type: 'start' }), { ok: true })
  await waitForState(host, (state) => state.phase === 'playing')
  assert.equal((await playCounts(server.base, hostCookie)).strategy, 2)

  const songless = await connect(clientFor(t, server.base, hostCookie))
  const songlessRoom = await emitAck(songless, 'create', {
    type: 'songless-multiplayer',
    name: 'Host',
  })
  assert.ok(songlessRoom.code)
  await waitForState(songless, (state) => state.phase === 'countdown')
  assert.equal((await playCounts(server.base, hostCookie))['songless-multiplayer'], 1)

  assert.deepEqual(await emitAck(songless, 'action', { type: 'restart' }), { ok: true })
  await waitForState(songless, (state) => state.phase === 'countdown')
  assert.equal((await playCounts(server.base, hostCookie))['songless-multiplayer'], 1)

  await waitForState(
    songless,
    (state) => state.phase === 'playing' && state.game?.round >= 2,
    45000,
  )
  assert.equal((await playCounts(server.base, hostCookie))['songless-multiplayer'], 1)
  assert.deepEqual(await emitAck(songless, 'action', { type: 'restart' }), { ok: true })
  await waitForState(songless, (state) => state.phase === 'countdown')
  assert.equal((await playCounts(server.base, hostCookie))['songless-multiplayer'], 1)

  host.disconnect()
  reconnectedGuest.disconnect()
  songless.disconnect()
  await stopServer(server.child)

  server = await startServer(resources)
  const persisted = await playCounts(server.base, hostCookie)
  assert.equal(persisted.strategy, 2)
  assert.equal(persisted['songless-multiplayer'], 1)
})

test('returns a Fermi match to the lobby and counts only the next accepted start', {
  timeout: 20000,
}, async (t) => {
  const resources = testDirectory(t)
  const server = await startServer(resources)
  const hostCookie = await login(server.base, 'Host')
  const guestCookie = await login(server.base, 'Guest')
  const host = await connect(clientFor(t, server.base, hostCookie))
  const guest = await connect(clientFor(t, server.base, guestCookie))

  const created = await emitAck(host, 'create', { type: 'fermi', name: 'Host' })
  assert.ok(created.token)
  const joined = await emitAck(guest, 'join', {
    code: created.code,
    name: 'Guest',
  })
  assert.equal(joined.code, created.code)
  await Promise.all([
    waitForState(host, (state) => state.phase === 'lobby' && state.players.length === 2),
    waitForState(guest, (state) => state.phase === 'lobby' && state.players.length === 2),
  ])
  assert.equal((await playCounts(server.base, hostCookie)).fermi, 0)

  assert.deepEqual(await emitAck(host, 'action', { type: 'start' }), { ok: true })
  await waitForState(host, (state) => state.phase === 'playing')
  assert.equal((await playCounts(server.base, hostCookie)).fermi, 1)

  assert.deepEqual(await emitAck(host, 'action', { type: 'lobby' }), { ok: true })
  await waitForState(host, (state) => state.phase === 'lobby')
  assert.equal((await playCounts(server.base, hostCookie)).fermi, 1)

  assert.deepEqual(await emitAck(host, 'action', { type: 'start' }), { ok: true })
  await waitForState(host, (state) => state.phase === 'playing')
  assert.equal((await playCounts(server.base, hostCookie)).fermi, 2)
})

test('a failed play-count write is logged without undoing a successful multiplayer start', {
  timeout: 20000,
}, async (t) => {
  const resources = testDirectory(t)
  mkdirSync(join(resources.directory, 'club-play-counts.json'))
  const server = await startServer(resources)
  const hostCookie = await login(server.base, 'Host')
  const guestCookie = await login(server.base, 'Guest')
  const host = await connect(clientFor(t, server.base, hostCookie))
  const guest = await connect(clientFor(t, server.base, guestCookie))
  const created = await emitAck(host, 'create', { type: 'strategy', name: 'Host' })
  await emitAck(guest, 'join', { code: created.code, name: 'Guest' })
  await waitForState(host, (state) => state.phase === 'lobby' && state.players.length === 2)

  assert.deepEqual(await emitAck(host, 'action', { type: 'start' }), { ok: true })
  await waitForState(host, (state) => state.phase === 'playing')
  assert.equal(host.latestState.phase, 'playing')

  const failedWrite = await fetch(
    `${server.base}/api/play-counts/strategy/start`,
    {
      method: 'POST',
      headers: {
        Cookie: hostCookie,
        Origin: server.base,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ eventId: 'failed-write-probe' }),
    },
  )
  assert.equal(failedWrite.status, 503)
  await waitUntil(
    () => server.errors.join('').includes('Failed to record multiplayer play count'),
    'The failed start count should be logged by the game server.',
  )
  assert.equal(host.latestState.phase, 'playing')
  assert.deepEqual(
    readdirSync(resources.directory).sort(),
    ['club-play-counts.json', 'sessions.json'],
  )
})
