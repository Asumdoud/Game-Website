import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
import { trafficPuzzle } from '../shared/traffic-rules.mjs'
import { airPuzzle } from '../shared/air-rules.mjs'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const request = (s, event, data) => new Promise((resolve, reject) => {
  const done = (error, result) => error ? reject(Error(`${event} ${data?.type || ''} timed out`, { cause: error })) : resolve(result)
  if (event === 'leave') s.timeout(3000).emit(event, done)
  else s.timeout(3000).emit(event, data, done)
})
async function until(fn) {
  for (let i = 0; i < 200; i++) { if (fn()) return; await delay(10) }
  assert.fail('Traffic state timed out')
}
for (const game of [
  { type: 'traffic', prefix: 'traffic', puzzle: trafficPuzzle, move: ([carId, to]) => ({ carId, to }), wait: 0 },
  { type: 'air-hockey', prefix: 'air', puzzle: airPuzzle, move: (direction) => ({ direction }), wait: 20 },
]) test(`real ${game.type} clients finish races and cooperative routes with host transfer, reconnection and stale-action protection`, async (t) => {
  const listener = createServer()
  await new Promise((r) => listener.listen(0, r))
  const port = listener.address().port
  await new Promise((r) => listener.close(r))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      PORT: String(port),
      RECONNECT_GRACE_MS: '1000',
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
  })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  let healthy = false
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) {
        healthy = true
        break
      }
    } catch {}
    await delay(20)
  }
  assert.equal(healthy, true, 'traffic test server should be healthy before connecting clients')
  const sockets = []
  t.after(() => sockets.forEach((s) => s.disconnect()))
  async function connect() {
    const s = io(base, { reconnection: false }); sockets.push(s)
    s.on('state', (value) => { s.state = value })
    await new Promise((r, j) => { s.once('connect', r); s.once('connect_error', j) })
    return s
  }
  const a = await connect(), b = await connect()
  const created = await request(a, 'create', { type: game.type, name: 'Alice' })
  assert.match((await request(a, 'action', { type: 'start' })).error, /friend/)
  const joined = await request(b, 'join', { code: created.code, name: 'Bob' })
  assert.ok((await request(b, 'action', { type: game.prefix + '-options', mode: 'cooperative' })).error)
  await request(a, 'action', { type: 'start' })
  await until(() => b.state?.phase === 'playing')
  assert.equal(a.state.game.mode, 'competitive')
  assert.equal(b.state.game.runs, undefined)
  assert.deepEqual(a.state.game.run.puzzleIds, b.state.game.run.puzzleIds)
  async function act(s, action) {
    const revision = s.state.game.run.revision
    const result = await request(s, 'action', { ...action, matchId: s.state.game.matchId, revision })
    assert.equal(result.error, undefined)
    await until(() => s.state.game.run.revision > revision)
    if (game.wait) await delay(game.wait)
  }
  async function solve(s) {
    for (const id of s.state.game.run.puzzleIds) for (const move of game.puzzle(id).solution) await act(s, { type: game.prefix + '-move', ...game.move(move) })
  }
  if (game.type === 'traffic') {
    await act(a, { type: 'traffic-pause' })
    assert.notEqual(a.state.game.run.pausedAt, null)
    const [carId, to] = game.puzzle(a.state.game.run.puzzleIds[0]).solution[0]
    const blocked = await request(a, 'action', {
      type: 'traffic-move',
      carId,
      to,
      matchId: a.state.game.matchId,
      revision: a.state.game.run.revision,
    })
    assert.match(blocked.error, /paused/)
    await act(a, { type: 'traffic-resume' })
  }
  const first = game.puzzle(a.state.game.run.puzzleIds[0]).solution[0]
  await act(a, { type: game.prefix + '-move', ...game.move(first) })
  await until(() => b.state.game.run.revision === 0)
  assert.ok((await request(a, 'action', { type: game.prefix + '-reset', matchId: a.state.game.matchId, revision: 0 })).error)
  await act(a, { type: game.prefix + '-reset' })
  await solve(a)
  assert.equal(a.state.phase, 'playing')
  assert.equal(b.state.game.run.stage, 0)
  await solve(b)
  await until(() => a.state.phase === 'finished')
  assert.ok(a.state.game.standings.every((s) => s.done))
  const oldMatch = a.state.game.matchId
  await request(a, 'action', { type: 'lobby' })
  await request(a, 'action', { type: game.prefix + '-options', mode: 'cooperative' })
  await request(a, 'action', { type: 'start' })
  await until(() => b.state.game?.mode === 'cooperative')
  assert.ok((await request(a, 'action', { type: game.prefix + '-reset', matchId: oldMatch, revision: 0 })).error)
  const firstTeamMove = game.puzzle(a.state.game.run.puzzleIds[0]).solution[0]
  const simultaneous = { type: game.prefix + '-move', ...game.move(firstTeamMove), matchId: a.state.game.matchId, revision: 0 }
  const results = await Promise.all([request(a, 'action', simultaneous), request(b, 'action', simultaneous)])
  assert.equal(results.filter((v) => v.error).length, 1)
  await until(() => a.state.game.run.revision === 1 && b.state.game.run.revision === 1)
  assert.deepEqual(a.state.game.run.board, b.state.game.run.board)
  if (game.type === 'traffic') {
    await act(a, { type: 'traffic-pause' })
    await until(() => Number.isFinite(b.state?.game?.run?.pausedAt))
    assert.notEqual(b.state.game.run.pausedAt, null)
  }
  a.disconnect()
  await until(() => b.state.hostId === b.state.me)
  const rejoined = await connect()
  await request(rejoined, 'join', { code: created.code, token: created.token })
  await until(() => rejoined.state?.game?.run?.revision >= (game.type === 'traffic' ? 2 : 1))
  assert.equal(rejoined.state.me, a.state.me)
  if (game.type === 'traffic') {
    await until(() => Number.isFinite(rejoined.state?.game?.run?.pausedAt))
    assert.notEqual(rejoined.state.game.run.pausedAt, null)
    await act(b, { type: 'traffic-resume' })
    await until(() => rejoined.state.game.run.pausedAt === null)
  }
  await act(b, { type: game.prefix + '-reset' })
  await solve(b)
  await until(() => rejoined.state.phase === 'finished')
  assert.deepEqual(rejoined.state.game.run.splits, b.state.game.run.splits)
  assert.ok(rejoined.state.players.reduce((n, p) => n + p.score, 0) > 0)
  await request(rejoined, 'leave')
  await request(b, 'leave')
  const outsider = await connect()
  assert.equal((await request(outsider, 'join', { code: created.code, token: joined.token })).error, 'Room not found.')
})
