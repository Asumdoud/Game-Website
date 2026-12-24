import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer as createNetServer } from 'node:net'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { io } from 'socket.io-client'

async function unusedPort() {
  const server = createNetServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  return port
}

function connector(socket) {
  let latest
  const waiters = []
  socket.on('state', (state) => {
    latest = state
    for (let index = waiters.length - 1; index >= 0; index--) {
      if (!waiters[index].predicate(state)) continue
      const [waiter] = waiters.splice(index, 1)
      clearTimeout(waiter.timer)
      waiter.resolve(state)
    }
  })
  return {
    socket,
    latest: () => latest,
    wait(predicate, timeoutMs = 5000) {
      if (latest && predicate(latest)) return Promise.resolve(latest)
      return new Promise((resolve, reject) => {
        const waiter = {
          predicate,
          resolve,
          timer: setTimeout(() => {
            const index = waiters.indexOf(waiter)
            if (index >= 0) waiters.splice(index, 1)
            reject(Error('Timed out waiting for a Bandle room update.'))
          }, timeoutMs),
        }
        waiters.push(waiter)
      })
    },
  }
}

function action(client, payload) {
  return new Promise((resolve, reject) => client.socket.timeout(5000).emit('action', payload, (error, result) => error ? reject(error) : resolve(result)))
}

test('Socket.IO Bandle rooms preserve co-op and competitive authority and privacy', {
  skip: !process.env.GAME_ARCHIVE_ROOT,
}, async (t) => {
  const root = process.env.GAME_ARCHIVE_ROOT
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'club-bandle-counts-'))
  t.after(() => rmSync(temporaryDirectory, { recursive: true, force: true }))
  const port = await unusedPort()
  const child = spawn(process.execPath, [fileURLToPath(new URL('./index.js', import.meta.url))], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      GAME_ARCHIVE_ROOT: root,
      HOST: '127.0.0.1',
      PORT: String(port),
      NODE_ENV: 'test',
      CLUB_PASSWORD: '',
      CLUB_SESSION_FILE: join(temporaryDirectory, 'sessions.json'),
      CLIENT_ORIGIN: `http://localhost:${port}`,
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const errors = []
  child.stderr.on('data', (data) => errors.push(data.toString()))
  t.after(() => child.kill('SIGTERM'))

  const base = `http://127.0.0.1:${port}`
  let ready = false
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw Error(`Game server exited early: ${errors.join('')}`)
    try {
      if ((await fetch(`${base}/health`)).ok) { ready = true; break }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  assert.equal(ready, true, `Game server did not start. ${errors.join('')}`)

  const clients = []
  t.after(() => clients.forEach((client) => client.socket.disconnect()))
  async function connect() {
    const socket = io(base, { transports: ['websocket'], reconnection: false, timeout: 3000 })
    clients.push(connector(socket))
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve)
      socket.once('connect_error', reject)
    })
    return clients.at(-1)
  }
  async function emit(client, event, payload) {
    return new Promise((resolve, reject) => client.socket.timeout(5000).emit(event, payload, (error, result) => error ? reject(error) : resolve(result)))
  }
  async function bandleCount() {
    const response = await fetch(`${base}/api/play-counts`)
    assert.equal(response.status, 200)
    return (await response.json()).counts['bandle-multiplayer']
  }

  const host = await connect()
  const guest = await connect()
  assert.equal(await bandleCount(), 0)
  const created = await emit(host, 'create', {
    type: 'bandle-multiplayer',
    name: 'Host',
    bandleMode: 'one-at-a-time',
    songMode: 'cooperative',
    listed: true,
  })
  assert.ok(created.code)
  const lobby = await host.wait((state) => state.phase === 'lobby' && state.players.length === 1)
  assert.equal(await bandleCount(), 0)
  const joined = await emit(guest, 'join', { code: created.code, name: 'Guest' })
  assert.equal(joined.code, created.code)
  await Promise.all([
    host.wait((state) => state.phase === 'lobby' && state.players.length === 2),
    guest.wait((state) => state.phase === 'lobby' && state.players.length === 2),
  ])
  assert.equal(await bandleCount(), 0)
  const publicRooms = await new Promise((resolve, reject) => host.socket.timeout(5000).emit('lobbies:list', (error, result) => error ? reject(error) : resolve(result)))
  assert.ok(publicRooms.rooms.some((room) => room.code === created.code && room.mode === 'cooperative'))

  assert.deepEqual(await action(host, { type: 'start' }), { ok: true })
  assert.equal(await bandleCount(), 1)
  const [hostRound, guestRound] = await Promise.all([
    host.wait((state) => state.phase === 'playing' && state.game?.round === 1),
    guest.wait((state) => state.phase === 'playing' && state.game?.round === 1),
  ])
  assert.equal(hostRound.game.groupMode, 'cooperative')
  assert.equal(hostRound.game.currentRole, 'drums')
  assert.deepEqual(Object.keys(hostRound.game.clips), ['drums'])
  assert.equal(hostRound.game.answer, null)
  assert.equal(JSON.stringify(hostRound.game).includes('trackId'), false)
  assert.equal(guestRound.game.currentRole, 'drums')

  await action(host, { type: 'advance' })
  const [bassHost, bassGuest] = await Promise.all([
    host.wait((state) => state.game?.currentRole === 'bass'),
    guest.wait((state) => state.game?.currentRole === 'bass'),
  ])
  assert.equal(bassHost.game.maxStage, 1)
  assert.equal(bassGuest.game.maxStage, 1)
  await action(guest, { type: 'previous' })
  const previous = await host.wait((state) => state.game?.currentRole === 'drums')
  assert.equal(previous.game.maxStage, 1)
  assert.equal(previous.game.totalScore, 0)
  await action(host, { type: 'reveal' })
  const reveal = await host.wait((state) => state.phase === 'reveal')
  assert.ok(reveal.game.answer?.name)
  assert.equal(reveal.game.score.total, 0)
  assert.deepEqual(await action(host, { type: 'next' }), { ok: true })
  await host.wait((state) => state.phase === 'playing' && state.game?.round === 2)
  assert.equal(await bandleCount(), 1)

  await action(host, { type: 'lobby' })
  await host.wait((state) => state.phase === 'lobby' && state.game === undefined)
  assert.equal(await bandleCount(), 1)
  assert.deepEqual(await action(host, { type: 'bandle-settings', bandleMode: 'layered', groupMode: 'competitive' }), { ok: true })
  assert.equal(await bandleCount(), 1)
  assert.deepEqual(await action(host, { type: 'start' }), { ok: true })
  assert.equal(await bandleCount(), 2)
  const competitive = await guest.wait((state) => state.phase === 'playing' && state.game?.groupMode === 'competitive')
  const initialStage = competitive.game.stage
  await action(host, { type: 'advance' })
  await host.wait((state) => state.game?.stage === 1)
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(guest.latest().game.stage, initialStage)
  assert.deepEqual(await action(host, { type: 'reveal' }), { ok: true })
  const [privateReveal, hiddenForGuest] = await Promise.all([
    host.wait((state) => state.game?.done === 'revealed'),
    guest.wait((state) => state.game?.done === false),
  ])
  assert.ok(privateReveal.game.answer?.name)
  assert.equal(hiddenForGuest.game.answer, null)
  await action(guest, { type: 'reveal' })
  await guest.wait((state) => state.phase === 'reveal')
  assert.equal(lobby.type, 'bandle-multiplayer')
})
