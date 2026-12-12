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
  { type: 'traffic', prefix: 'traffic', modeKey: 'trafficMode', puzzle: (id) => trafficPuzzle(id, 8), move: ([carId, to]) => ({ carId, to }), wait: 0 },
  { type: 'air-hockey', prefix: 'air', modeKey: 'airMode', puzzle: airPuzzle, move: (direction) => ({ direction }), wait: 20 },
]) test(`real ${game.type} clients finish races and cooperative routes with host transfer, reconnection and stale-action protection`, async (t) => {
  const listener = createServer()
  await new Promise((r) => listener.listen(0, r))
  const port = listener.address().port
  await new Promise((r) => listener.close(r))
  const child = spawn(process.execPath, ['index.js'], { cwd: import.meta.dirname, env: { ...process.env, PORT: String(port), RECONNECT_GRACE_MS: '1000' } })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/health')).ok) break } catch {} await delay(20) }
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
  const defaultRoute = { startStage: 0, routeLength: 3 }
  const selectedRoute = { startStage: 1, routeLength: 2 }
  const lobbyOptions = (mode, routeOptions) => ({
    type: game.prefix + '-options',
    mode,
    routeOptions,
    ...(game.type === 'traffic' ? { boardSize: 8 } : {}),
  })
  const assertSelectedRoute = (run) => {
    assert.equal(run.startStage, 1)
    assert.equal(run.routeLength, 2)
    assert.deepEqual(run.puzzleIds.map((id) => game.puzzle(id).level), [1, 2])
    if (game.type === 'traffic') assert.equal(run.boardSize, 8)
  }
  await until(() => a.state?.phase === 'lobby' && b.state?.phase === 'lobby')
  assert.deepEqual(a.state.routeOptions, defaultRoute)
  assert.deepEqual(b.state.routeOptions, defaultRoute)
  const denied = await request(b, 'action', lobbyOptions('cooperative', selectedRoute))
  assert.ok(denied.error)
  assert.deepEqual(b.state.routeOptions, defaultRoute)
  assert.equal(b.state[game.modeKey], 'competitive')
  if (game.type === 'traffic') assert.equal(b.state.trafficBoardSize, 6)
  for (const invalidRoute of [
    { startStage: 3, routeLength: 2 },
    { startStage: 1, routeLength: 0 },
    { startStage: 1 },
    { startStage: 1, routeLength: 3 },
  ]) {
    const rejected = await request(a, 'action', lobbyOptions('cooperative', invalidRoute))
    assert.ok(rejected.error)
    assert.deepEqual(a.state.routeOptions, defaultRoute)
    assert.equal(a.state[game.modeKey], 'competitive')
    if (game.type === 'traffic') assert.equal(a.state.trafficBoardSize, 6)
  }
  await request(a, 'action', lobbyOptions('competitive', selectedRoute))
  await until(() => b.state?.routeOptions?.startStage === 1 && b.state.routeOptions.routeLength === 2)
  assert.deepEqual(a.state.routeOptions, selectedRoute)
  assert.deepEqual(b.state.routeOptions, selectedRoute)
  if (game.type === 'traffic') {
    assert.equal(a.state.trafficBoardSize, 8)
    assert.equal(b.state.trafficBoardSize, 8)
  }
  await request(a, 'action', { type: 'start' })
  await until(() => b.state?.phase === 'playing')
  assert.equal(a.state.game.mode, 'competitive')
  assert.equal(b.state.game.runs, undefined)
  assert.deepEqual(a.state.game.run.puzzleIds, b.state.game.run.puzzleIds)
  assertSelectedRoute(a.state.game.run)
  assertSelectedRoute(b.state.game.run)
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
  await request(a, 'action', lobbyOptions('cooperative', selectedRoute))
  await request(a, 'action', { type: 'start' })
  await until(() => b.state.game?.mode === 'cooperative')
  assertSelectedRoute(a.state.game.run)
  assertSelectedRoute(b.state.game.run)
  if (game.type === 'traffic') {
    assert.equal(a.state.trafficBoardSize, 8)
    assert.equal(a.state.game.run.boardSize, 8)
  }
  assert.ok((await request(a, 'action', { type: game.prefix + '-reset', matchId: oldMatch, revision: 0 })).error)
  const firstTeamMove = game.puzzle(a.state.game.run.puzzleIds[0]).solution[0]
  const simultaneous = { type: game.prefix + '-move', ...game.move(firstTeamMove), matchId: a.state.game.matchId, revision: 0 }
  const results = await Promise.all([request(a, 'action', simultaneous), request(b, 'action', simultaneous)])
  assert.equal(results.filter((v) => v.error).length, 1)
  await until(() => a.state.game.run.revision === 1 && b.state.game.run.revision === 1)
  assert.deepEqual(a.state.game.run.board, b.state.game.run.board)
  a.disconnect()
  await until(() => b.state.hostId === b.state.me)
  const rejoined = await connect()
  await request(rejoined, 'join', { code: created.code, token: created.token })
  await until(() => rejoined.state?.game.run.revision === 1)
  assert.equal(rejoined.state.me, a.state.me)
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
