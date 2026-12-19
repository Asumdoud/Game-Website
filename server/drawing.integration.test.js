import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const request = (s, event, data) =>
  new Promise((resolve, reject) =>
    s.timeout(3000).emit(event, data, (err, result) => (err ? reject(err) : resolve(result))),
  )
async function until(fn) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return
    await delay(10)
  }
  assert.fail('State condition timed out')
}
test('real clients complete drawing/telephone rounds with secret views and host reconnection', async (t) => {
  const net = createServer()
  await new Promise((r) => net.listen(0, r))
  const port = net.address().port
  await new Promise((r) => net.close(r))
  const processServer = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      PORT: String(port),
      RECONNECT_GRACE_MS: '1500',
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
  })
  t.after(() => processServer.kill())
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/health`)).ok) break
    } catch {}
    await delay(20)
  }
  const sockets = []
  t.after(() => sockets.forEach((s) => s.disconnect()))
  async function connect() {
    const s = io(`http://localhost:${port}`, {
      reconnection: false,
      extraHeaders: { Origin: 'http://localhost:3001' },
    })
    sockets.push(s)
    s.on('state', (v) => (s.state = v))
    await new Promise((r, j) => {
      s.once('connect', r)
      s.once('connect_error', j)
    })
    return s
  }
  const [a, b, c] = await Promise.all([connect(), connect(), connect()])
  const room = await request(a, 'create', { name: 'Alice', type: 'sketch' })
  await request(b, 'join', { name: 'Bob', code: room.code })
  await request(c, 'join', { name: 'Cam', code: room.code })
  assert.ok(
    (
      await request(b, 'action', {
        type: 'settings',
        settings: { rounds: 1, seconds: 15, target: 7 },
      })
    ).error,
  )
  assert.ok(
    (
      await request(a, 'action', {
        type: 'settings',
        settings: { rounds: 0, seconds: 15, target: 7 },
      })
    ).error,
  )
  await request(a, 'action', { type: 'settings', settings: { rounds: 1, seconds: 15, target: 7 } })
  await request(a, 'action', { type: 'start' })
  await until(() => [a, b, c].every((s) => s.state?.phase === 'choose'))
  const word = a.state.game.choices[0]
  assert.equal(b.state.game.choices.length, 0)
  await request(a, 'action', { type: 'word', word })
  await until(() => [b, c].every((s) => s.state?.phase === 'drawing'))
  assert.equal(b.state.game.word, null)
  const stroke = {
    color: '#222222',
    width: 4,
    points: [
      [0.2, 0.3],
      [0.8, 0.7],
    ],
  }
  assert.ok((await request(b, 'action', { type: 'stroke', stroke })).error)
  await request(a, 'action', { type: 'stroke', stroke })
  await until(() => b.state.game.strokes.length === 1)
  await request(b, 'action', { type: 'guess', text: word })
  await until(() => b.state.game.guessed.includes(b.state.me))
  assert.equal(c.state.game.word, null)
  assert.ok(b.state.players.find((p) => p.id === b.state.me).score > 0)
  await request(c, 'action', { type: 'guess', text: word })
  await until(() => [a, c].every((s) => s.state?.phase === 'reveal'))
  assert.equal(c.state.game.word, word)
  // Host leaves immediately, and the server gives the next player control.
  a.emit('leave')
  await until(() => b.state.hostId === b.state.me)
  await request(b, 'action', { type: 'lobby' })
  await until(() => b.state.phase === 'lobby')
  b.emit('leave')
  c.emit('leave')
  await delay(50)
  const phone = await request(a, 'create', { name: 'Alice', type: 'telephone' })
  await request(b, 'join', { name: 'Bob', code: phone.code })
  await request(c, 'join', { name: 'Cam', code: phone.code })
  await request(a, 'action', { type: 'start' })
  await until(() => c.state.phase === 'write')
  await request(a, 'action', { type: 'entry', text: 'A penguin with a telescope' })
  await request(b, 'action', { type: 'entry', text: 'A robot cooking pasta' })
  await request(c, 'action', { type: 'entry', text: 'A dragon on a bicycle' })
  await until(() => b.state.phase === 'draw')
  assert.equal(b.state.game.previous.value, 'A penguin with a telescope')
  assert.equal(b.state.game.chains, undefined)
  a.disconnect()
  await until(() => b.state.hostId === b.state.me)
  const replacement = await connect()
  await request(replacement, 'join', { code: phone.code, token: phone.token })
  await until(() => replacement.state?.phase === 'draw')
  assert.equal(replacement.state.game.previous.value, 'A dragon on a bicycle')
  assert.notEqual(replacement.state.hostId, replacement.state.me)
  for (const s of [replacement, b, c])
    await request(s, 'action', { type: 'entry', strokes: [stroke] })
  await until(() => b.state.phase === 'describe')
  for (const s of [replacement, b, c])
    await request(s, 'action', { type: 'entry', text: 'A funny interpretation' })
  await until(() => b.state.phase === 'reveal')
  assert.equal(b.state.game.chains.length, 3)
  assert.ok(b.state.game.chains.every((c) => c.entries.length === 3))
  // Grace expiration removes a seat and resets safely when minimum player count is lost.
  replacement.disconnect()
  await until(() => b.state.players.some((p) => !p.connected))
  await delay(1600)
  await until(() => b.state.phase === 'lobby')
  assert.equal(b.state.players.length, 2)
})
