import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
import { coinPuzzle } from '../shared/coin-rules.mjs'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const request = (s, event, data) => new Promise((resolve, reject) => {
  const done = (err, value) => err ? reject(err) : resolve(value)
  if (event === 'leave') s.timeout(3000).emit(event, done)
  else s.timeout(3000).emit(event, data, done)
})
async function until(fn, timeout = 3000) {
  const end = Date.now() + timeout
  while (Date.now() < end) { if (fn()) return; await delay(10) }
  assert.fail('Coin Maze state timed out')
}
test('real Coin Maze clients receive autonomous pursuit/catches, complete private races and co-op with host/reconnect/restart protection', { timeout: 100000 }, async (t) => {
  const listener = createServer(); await new Promise((r) => listener.listen(0, r)); const port = listener.address().port; await new Promise((r) => listener.close(r))
  const child = spawn(process.execPath, ['index.js'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(port), RECONNECT_GRACE_MS: '2000' } })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/health')).ok) break } catch {} await delay(20) }
  const sockets = []; t.after(() => sockets.forEach((s) => s.disconnect()))
  async function connect() {
    const s = io(base, { reconnection: false }); sockets.push(s); s.on('state', (value) => { s.state = value })
    await new Promise((r, j) => { s.once('connect', r); s.once('connect_error', j) }); return s
  }
  const a = await connect(), b = await connect()
  const created = await request(a, 'create', { type: 'coin-maze', name: 'Alice' })
  assert.match((await request(a, 'action', { type: 'start' })).error, /friend/)
  await request(b, 'join', { code: created.code, name: 'Bob' })
  const defaultRoute = { startStage: 0, routeLength: 3 }
  const selectedRoute = { startStage: 1, routeLength: 2 }
  const lobbyOptions = (mode, routeOptions) => ({ type: 'coin-options', mode, routeOptions })
  const assertSelectedRoute = (run) => {
    assert.equal(run.startStage, 1)
    assert.equal(run.routeLength, 2)
    assert.deepEqual(run.puzzleIds.map((id) => coinPuzzle(id).level), [1, 2])
  }
  await until(() => a.state?.phase === 'lobby' && b.state?.phase === 'lobby')
  assert.deepEqual(a.state.routeOptions, defaultRoute)
  assert.deepEqual(b.state.routeOptions, defaultRoute)
  const denied = await request(b, 'action', lobbyOptions('cooperative', selectedRoute))
  assert.ok(denied.error)
  assert.deepEqual(b.state.routeOptions, defaultRoute)
  assert.equal(b.state.coinMode, 'competitive')
  for (const invalidRoute of [
    { startStage: 3, routeLength: 2 },
    { startStage: 1, routeLength: 0 },
    { startStage: 1 },
    { startStage: 1, routeLength: 3 },
  ]) {
    const rejected = await request(a, 'action', lobbyOptions('cooperative', invalidRoute))
    assert.ok(rejected.error)
    assert.deepEqual(a.state.routeOptions, defaultRoute)
    assert.equal(a.state.coinMode, 'competitive')
  }
  await request(a, 'action', lobbyOptions('competitive', selectedRoute))
  await until(() => b.state?.routeOptions?.startStage === 1 && b.state.routeOptions.routeLength === 2)
  assert.deepEqual(a.state.routeOptions, selectedRoute)
  assert.deepEqual(b.state.routeOptions, selectedRoute)
  await request(a, 'action', { type: 'start' }); await until(() => b.state?.phase === 'playing')
  assert.equal(b.state.game.runs, undefined); assert.equal(b.state.game.run.log, undefined)
  assert.deepEqual(a.state.game.run.puzzleIds, b.state.game.run.puzzleIds)
  assertSelectedRoute(a.state.game.run)
  assertSelectedRoute(b.state.game.run)
  async function act(s, type, direction) {
    const { revision } = s.state.game.run
    const result = await request(s, 'action', { type, direction, revision, matchId: s.state.game.matchId, finishedAt: 0, position: -99 })
    assert.equal(result.error, undefined)
    await until(() => s.state.game.run.revision > revision)
  }
  await act(a, 'coin-move', coinPuzzle(a.state.game.run.puzzleIds[0]).solution[0])
  assert.equal(b.state.game.run.revision, 0)
  await until(() => a.state.game.run.board.chaser !== null, 4500)
  assert.equal(a.state.game.run.revision, 1)
  await until(() => a.state.game.run.deaths === 1, 15000)
  assert.equal(a.state.game.run.board.chaser, null); assert.equal(a.state.game.run.board.remaining.length, coinPuzzle(a.state.game.run.puzzleIds[0]).coins.length)
  const outsider = await connect()
  assert.ok((await request(outsider, 'join', { code: created.code, name: 'Late' })).error)
  async function solve(s, partner) {
    for (let stage = 0; stage < s.state.game.run.puzzleIds.length; stage++) {
      const solution = coinPuzzle(s.state.game.run.puzzleIds[stage]).solution
      for (const [i, direction] of solution.entries()) {
        await act(partner && i % 2 ? partner : s, 'coin-move', direction)
        await delay(400)
      }
      await until(() => s.state.game.run.stage > stage || s.state.game.run.finishedAt !== null)
      assert.equal(s.state.game.run.deaths, partner ? 0 : s === a ? 1 : 0)
    }
  }
  await act(a, 'coin-reset')
  await Promise.all([solve(a), solve(b)])
  await until(() => a.state.phase === 'finished' && b.state.phase === 'finished')
  assert.ok(a.state.game.standings.every((s) => s.done)); assert.ok(a.state.players.every((p) => p.score === selectedRoute.routeLength))
  const oldMatch = a.state.game.matchId
  await request(a, 'action', { type: 'lobby' }); await request(a, 'action', lobbyOptions('cooperative', selectedRoute)); await request(a, 'action', { type: 'start' })
  await until(() => b.state.game?.mode === 'cooperative')
  assertSelectedRoute(a.state.game.run)
  assertSelectedRoute(b.state.game.run)
  assert.ok((await request(a, 'action', { type: 'coin-reset', matchId: oldMatch, revision: 0 })).error)
  const first = { type: 'coin-move', direction: coinPuzzle(a.state.game.run.puzzleIds[0]).solution[0], matchId: a.state.game.matchId, revision: 0 }
  const results = await Promise.all([request(a, 'action', first), request(b, 'action', first)])
  assert.equal(results.filter((v) => v.error).length, 1)
  await until(() => b.state.game.run.revision === 1)
  a.disconnect(); await until(() => b.state.hostId === b.state.me)
  const returned = await connect(); await request(returned, 'join', { code: created.code, token: created.token }); await until(() => returned.state?.game.run.revision === 1)
  assert.equal(returned.state.me, a.state.me)
  await act(b, 'coin-reset'); await until(() => returned.state.game.run.revision === 2)
  await solve(b, returned); await until(() => returned.state.phase === 'finished')
  assert.deepEqual(returned.state.game.run.splits, b.state.game.run.splits)
  assert.equal(b.state.game.run.moves, b.state.players.reduce((n, p) => n + p.score, 0))
  await request(returned, 'leave'); await request(b, 'leave')
  assert.equal((await request(outsider, 'join', { code: created.code, name: 'Late' })).error, 'Room not found.')
})
