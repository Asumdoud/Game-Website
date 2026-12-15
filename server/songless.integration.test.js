import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
import { prefixWav, songCatalog } from './games/songless.js'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const request = (s, e, d) =>
  new Promise((r, j) => s.timeout(3000).emit(e, d, (err, result) => (err ? j(err) : r(result))))
async function until(fn, timeout = 5000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (fn()) return
    await sleep(20)
  }
  assert.fail('Timed out waiting for multiplayer state')
}
test('real Songless clients share deadlines, private bounded clips, scoring, late joins, reconnection and automatic next songs', async (t) => {
  const net = createServer()
  await new Promise((r) => net.listen(0, r))
  const port = net.address().port
  await new Promise((r) => net.close(r))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      PORT: String(port),
      RECONNECT_GRACE_MS: '800',
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
  })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) break
    } catch {}
    await sleep(20)
  }
  const clients = []
  t.after(() => clients.forEach((s) => s.disconnect()))
  async function connect() {
    const s = io(base, { reconnection: false })
    clients.push(s)
    s.on('state', (v) => (s.state = v))
    await new Promise((r, j) => {
      s.once('connect', r)
      s.once('connect_error', j)
    })
    return s
  }
  const [a, b] = await Promise.all([connect(), connect()])
  const room = await request(a, 'create', {
    type: 'songless-multiplayer',
    name: 'Alice',
    listed: true,
  })
  const seat = await request(b, 'join', { code: room.code, name: 'Bob' })
  const listed = await new Promise((r) => a.emit('songless:list', r))
  assert.ok(listed.rooms.some((r) => r.code === room.code))
  await until(() => a.state?.phase === 'playing' && b.state?.phase === 'playing')
  const g = a.state.game,
    roundId = g.roundId,
    oldClip = g.clip
  assert.equal(g.deadline, b.state.game.deadline)
  assert.equal(g.answer, null)
  assert.equal(g.trackId, undefined)
  assert.equal(g.queue, undefined)
  const initial = Buffer.from(await (await fetch(base + g.clip + '?seconds=30')).arrayBuffer())
  assert.equal(initial.length, 4454)
  const correct = songCatalog.find((t) => prefixWav(t.id, 0.1).equals(initial)).id
  const wrong = songCatalog.find((t) => t.id !== correct).id
  assert.equal((await request(a, 'action', { type: 'unlock', roundId, seconds: 1 })).ok, true)
  await until(() => a.state.game.unlocked === 1)
  assert.equal(b.state.game.unlocked, 0.1)
  assert.equal(
    (await fetch(base + a.state.game.clip)).headers.get('cache-control'),
    'private, no-store',
  )
  assert.equal(
    (await (await fetch(base + a.state.game.clip + '?seconds=30')).arrayBuffer()).byteLength,
    44144,
  )
  await request(a, 'action', { type: 'guess', roundId, trackId: wrong, score: 999999 })
  await until(() => a.state.players.find((p) => p.id === a.state.me).score === -500)
  await request(a, 'action', { type: 'guess', roundId, trackId: correct, score: 999999 })
  await until(() => a.state.game.done === 'correct')
  const points = a.state.players.find((p) => p.id === a.state.me).score
  assert.ok(points >= 5917 && points <= 8417)
  assert.equal(a.state.game.answer.id, correct)
  assert.equal(b.state.game.answer, null)
  assert.ok((await request(a, 'action', { type: 'guess', roundId, trackId: correct })).error)
  b.disconnect()
  const replacement = await connect()
  await request(replacement, 'join', { code: room.code, token: seat.token })
  await until(() => replacement.state?.phase === 'playing')
  assert.equal(replacement.state.game.unlocked, 0.1)
  const c = await connect()
  await until(() => Date.now() > g.deadline - 9500, 13000)
  await request(c, 'join', { code: room.code, name: 'Late friend' })
  await until(() => c.state?.game)
  assert.equal(c.state.game.eligible, false)
  assert.ok((await request(c, 'action', { type: 'guess', roundId, trackId: correct })).error)
  const saved = b.state.me
  a.disconnect()
  await until(() => replacement.state.hostId === replacement.state.me)
  await until(() => replacement.state.phase === 'reveal', 12000)
  assert.equal(replacement.state.game.answer.id, correct)
  await until(
    () =>
      replacement.state?.phase === 'playing' &&
      replacement.state.game?.round === 2 &&
      c.state?.phase === 'playing' &&
      c.state.game?.roundId === replacement.state.game.roundId,
    8000,
  )
  assert.equal(c.state.game.eligible, true)
  assert.equal(replacement.state.game.answer, null)
  assert.notEqual(replacement.state.game.roundId, roundId)
  assert.equal((await fetch(base + oldClip)).status, 404)
  assert.ok(
    (await request(replacement, 'action', { type: 'guess', roundId, trackId: correct })).error,
  )
  assert.equal(replacement.state.me, saved)
  await request(replacement, 'action', { type: 'restart' })
  await until(() => c.state.phase === 'countdown')
  assert.ok(c.state.players.every((p) => p.score === 0))
  const d = await connect()
  const privateRoom = await request(d, 'create', {
    type: 'songless-multiplayer',
    name: 'Private',
    listed: false,
    songMode: 'cooperative',
  })
  const list = await new Promise((r) => c.emit('songless:list', r))
  assert.ok(!list.rooms.some((r) => r.code === privateRoom.code))
  const e = await connect()
  await request(e, 'join', { code: privateRoom.code, name: 'Team friend' })
  await until(() => d.state?.phase === 'playing' && e.state?.phase === 'playing')
  assert.equal(d.state.game.mode, 'cooperative')
  const teamRound = d.state.game.roundId
  const teamClip = Buffer.from(await (await fetch(base + d.state.game.clip)).arrayBuffer())
  const teamAnswer = songCatalog.find((t) => prefixWav(t.id, 0.1).equals(teamClip)).id
  await request(d, 'action', { type: 'unlock', seconds: 1, roundId: teamRound })
  await until(() => e.state.game.unlocked === 1)
  await request(e, 'action', { type: 'guess', trackId: teamAnswer, roundId: teamRound })
  await until(() => d.state.game.done === 'correct')
  assert.equal(d.state.game.answer.id, teamAnswer)
  assert.equal(d.state.game.teamScore, e.state.game.teamScore)
  assert.ok(d.state.game.teamScore > 6417)
})
