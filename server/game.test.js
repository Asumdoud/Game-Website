import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'

const request = (socket, event, data) =>
  new Promise((resolve, reject) =>
    socket
      .timeout(3000)
      .emit(event, data, (err, result) => (err ? reject(err) : resolve(result))),
  )
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test('rooms enforce rules, hide hands, reconnect, and play both games', async (t) => {
  const listener = createServer()
  await new Promise((resolve) => listener.listen(0, resolve))
  const port = listener.address().port
  await new Promise((resolve) => listener.close(resolve))
  const server = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(port), SONGLESS_EXTERNAL_CATALOG: '0' },
  })
  t.after(() => server.kill())
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/health`)).ok) break
    } catch {
      /* waiting for server */
    }
    await delay(100)
  }
  const sockets = []
  t.after(() => sockets.forEach((socket) => socket.disconnect()))
  async function connect() {
    const socket = io(`http://localhost:${port}`, { reconnection: false })
    sockets.push(socket)
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve)
      socket.once('connect_error', reject)
    })
    socket.on('state', (state) => {
      socket.state = state
    })
    return socket
  }
  async function settle() {
    await delay(40)
  }
  const [a, b, c] = await Promise.all([connect(), connect(), connect()])
  const created = await request(a, 'create', { name: 'A', type: 'cards' })
  assert.ok(created.token)
  assert.ok((await request(b, 'action', { type: 'visibility', listed: true })).error)
  await request(a, 'action', { type: 'visibility', listed: true })
  await settle()
  const publicDirectory = await new Promise((resolve) => c.emit('lobbies:list', resolve))
  assert.equal(publicDirectory.rooms[0].code, created.code)
  assert.equal(publicDirectory.rooms[0].type, 'cards')
  const joined = await request(b, 'join', { name: 'B', code: created.code })
  await request(c, 'join', { name: 'C', code: created.code })
  assert.ok((await request(a, 'action', { type: 'chat', text: '   ' })).error)
  await request(b, 'action', { type: 'chat', text: 'Hello from this lobby' })
  await settle()
  assert.equal(a.state.chat.at(-1).text, 'Hello from this lobby')
  assert.equal(c.state.chat.at(-1).playerId, b.state.me)
  assert.ok((await request(b, 'action', { type: 'start' })).error)
  assert.ok((await request(a, 'action', { type: 'packs', enabled: [] })).error)
  await request(a, 'action', { type: 'packs', enabled: ['core', 'arcade'] })
  await request(a, 'action', { type: 'start' })
  await settle()
  const startedDirectory = await new Promise((resolve) => c.emit('lobbies:list', resolve))
  assert.ok(!startedDirectory.rooms.some((room) => room.code === created.code))
  assert.ok((await request(a, 'action', { type: 'visibility', listed: false })).error)
  assert.equal(a.state.phase, 'submit')
  assert.equal(b.state.game.hand.length, 10)
  assert.equal(a.state.players[1].hand, undefined)
  assert.ok(!(await request(a, 'action', {
    type: 'temporary-choice',
    roundId: a.state.game.roundId,
    allow: false,
  })).error)
  assert.ok(
    (
      await request(a, 'action', {
        type: 'submit',
        roundId: a.state.game.roundId,
        cardIds: [a.state.game.hand[0].id],
      })
    ).error,
  )
  await request(b, 'action', {
    type: 'submit',
    roundId: b.state.game.roundId,
    cardIds: [b.state.game.hand[0].id],
  })
  await request(c, 'action', {
    type: 'submit',
    roundId: c.state.game.roundId,
    cardIds: [c.state.game.hand[0].id],
  })
  await settle()
  assert.equal(a.state.phase, 'judge')
  assert.equal(a.state.game.submissions[0].playerId, undefined)
  await request(a, 'action', {
    type: 'judge',
    roundId: a.state.game.roundId,
    submissionId: a.state.game.submissions[0].id,
  })
  await settle()
  assert.equal(a.state.phase, 'result')
  assert.equal(
    a.state.players.reduce((sum, p) => sum + p.score, 0),
    1,
  )
  b.disconnect()
  const replacement = await connect()
  assert.equal(
    (await request(replacement, 'join', { code: created.code, token: joined.token })).token,
    joined.token,
  )
  await settle()
  assert.equal(replacement.state.me, b.state.me)
  await request(a, 'action', { type: 'next', roundId: a.state.game.roundId })
  await settle()
  assert.equal(a.state.game.czarId, replacement.state.me)

  const [x, y] = await Promise.all([connect(), connect()])
  const strategy = await request(x, 'create', { name: 'X', type: 'strategy' })
  await settle()
  assert.deepEqual(x.state.chat, [])
  await request(y, 'join', { name: 'Y', code: strategy.code })
  await settle()
  assert.ok(!y.state.chat.some((message) => message.text === 'Hello from this lobby'))
  await request(x, 'action', { type: 'start' })
  await settle()
  assert.equal(x.state.phase, 'playing')
  assert.ok((await request(x, 'action', { type: 'move', from: 0, to: 7, troops: 2 })).error)
  await request(x, 'action', { type: 'move', from: 0, to: 5, troops: 10 })
  await settle()
  assert.equal(x.state.game.territories[5].owner, x.state.me)
})
