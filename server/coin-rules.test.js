import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coinPuzzles, coinPuzzle, createCoinRun, advanceCoin, tickCoin, resumeCoin, restoreCoinRun } from '../shared/coin-rules.mjs'
import { initialCoinBoard, applyCoinSlide, coinSlidePath, nextCoinChaser, coinTiming } from '../shared/coin-board.mjs'
import { startCoin, coinAction, coinView, coinLeave, coinTick } from './games/coin.js'
const start = 1794430000000
function finish(run, at = run.simulatedAt) {
  for (const id of run.puzzleIds.slice(run.stage)) {
    for (const direction of coinPuzzle(id).solution) run = advanceCoin(run, { type: 'coin-move', direction }, at += 500)
    run = tickCoin(run, at += 1000).run
  }
  return run
}
test('twelve original coin mazes have safe timed solutions, three tiers and all 64 route combinations', () => {
  assert.equal(coinPuzzles.length, 12)
  for (const p of coinPuzzles) {
    assert.equal(p.size, 17)
    assert.equal(new Set(p.coins).size, p.coins.length)
    assert.ok(p.coins.every((c) => !p.walls.includes(c) && c !== p.start))
    let run = createCoinRun('verify', start), clock = start
    run.puzzleIds = [p.id, p.id, p.id]; run.stage = p.level; run.board = initialCoinBoard(p)
    for (const direction of p.solution) {
      const old = structuredClone(run)
      run = advanceCoin(run, { type: 'coin-move', direction }, clock += 500)
      assert.equal(old.deaths, 0); assert.equal(run.deaths, 0, p.id)
    }
    assert.equal(run.board.remaining.length, 0, p.id)
    run = tickCoin(run, clock + 1000).run
    assert.equal(run.splits.length, 1)
    assert.equal(run.deaths, 0)
  }
  assert.deepEqual([0, 1, 2].map((n) => coinPuzzles.filter((p) => p.level === n).length), [4, 4, 4])
  assert.equal(new Set(Array.from({ length: 2000 }, (_, i) => createCoinRun(String(i), start).puzzleIds.join())).size, 64)
})
test('wall slides collect their path, enforce animation cooldown and stop at a chaser; last coin wins', () => {
  const p = { size: 7, start: 8, coins: [9, 10, 11, 12], walls: Array.from({ length: 49 }, (_, i) => i).filter((i) => i < 8 || i > 12) }
  const initial = initialCoinBoard(p)
  assert.throws(() => applyCoinSlide(p, initial, 'up', start, 0), /wall/)
  assert.equal(initial.spawnAt, null)
  assert.deepEqual(coinSlidePath(p, 8, 'right'), [9, 10, 11, 12])
  const first = applyCoinSlide(p, initial, 'right', start, 0)
  assert.equal(first.winAt, start + 360)
  assert.equal(first.position, 12)
  assert.deepEqual(initial, initialCoinBoard(p))
  const chased = { ...initial, chaser: 10 }
  const caught = applyCoinSlide(p, chased, 'right', start, 0)
  assert.equal(caught.position, 10); assert.deepEqual(caught.remaining, [11, 12]); assert.ok(caught.resetAt > start)
  assert.throws(() => applyCoinSlide(p, { ...initial, lastMoveAt: start }, 'right', start + 249, 0), /finish/)
  const wins = applyCoinSlide({ ...p, coins: [9, 10] }, { ...chased, remaining: [9, 10] }, 'right', start, 0)
  assert.ok(wins.winAt); assert.equal(wins.resetAt, null)
  assert.throws(() => coinSlidePath(p, 8, '__proto__'), /cardinal/)
  assert.equal(nextCoinChaser(p, 8, 12), 9)
})
test('pursuit spawns after the tier delay, steps along shortest paths and resets catches without clearing time', () => {
  for (const level of [0, 1, 2]) {
    let r = createCoinRun('timing', start); r.stage = level; r.board = initialCoinBoard(coinPuzzle(r.puzzleIds[level]))
    const p = coinPuzzle(r.puzzleIds[level]), direction = p.solution[0], delay = [3000, 2500, 2000][level], period = [500, 450, 400][level]
    r = advanceCoin(r, { type: 'coin-move', direction }, start)
    assert.equal(tickCoin(r, start + delay - 1).run.board.chaser, null)
    r = tickCoin(r, start + delay).run
    assert.equal(r.board.chaser, p.start); assert.equal(r.revision, 1)
    const expected = nextCoinChaser(p, p.start, r.board.position)
    r = tickCoin(r, start + delay + period).run; assert.equal(r.board.chaser, expected)
    r = tickCoin(r, start + 200000).run
    assert.equal(r.deaths, 1); assert.equal(r.startedAt, start); assert.deepEqual(r.board, initialCoinBoard(p))
    assert.equal(r.revision, 2)
  }
})
test('solo restore replays actions and pause intervals, ignores forged boards and preserves complete results', () => {
  let r = createCoinRun('save', start)
  r = advanceCoin(r, { type: 'coin-move', direction: coinPuzzle(r.puzzleIds[0]).solution[0] }, start + 500)
  r = tickCoin(r, start + 1000).run
  const saved = structuredClone(r), resumed = restoreCoinRun({ ...saved, board: { position: -1 } }, start + 90000)
  assert.equal(resumed.board.position, r.board.position)
  assert.equal(resumed.board.spawnAt, r.board.spawnAt + 89000)
  assert.equal(resumed.startedAt, start)
  assert.deepEqual(restoreCoinRun(resumed, start + 90000), resumed)
  r = advanceCoin(resumed, { type: 'coin-reset' }, start + 90500)
  r = finish(r, start + 90500)
  assert.equal(r.splits.length, 3); assert.ok(r.finishedAt > start + 90500)
  assert.deepEqual(restoreCoinRun(r, r.finishedAt + 10000), r)
  assert.throws(() => advanceCoin(r, { type: 'coin-reset' }), /complete/)
  assert.equal(restoreCoinRun({ ...saved, simulatedAt: start - 1 }, start + 1000), null)
  saved.log[0].direction = 'teleport'; assert.equal(restoreCoinRun(saved, start + 1000), null)
  assert.equal(resumeCoin({ ...resumed, log: Array(6000).fill({}) }, start + 100000).log.length, 6000)
})
test('authoritative private races finish on ticks with server scores; false completion, time and ownership are ignored', () => {
  const room = { phase: 'lobby', coinMode: 'competitive', players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
  startCoin(room, start); const g = room.game, [a, b] = room.players
  assert.equal(coinView(room, a).runs, undefined); assert.equal(coinView(room, a).run.log, undefined)
  let clock = start
  for (const id of g.runs.a.puzzleIds) {
    for (const direction of coinPuzzle(id).solution) coinAction(room, a, { type: 'coin-move', direction, matchId: g.matchId, revision: g.runs.a.revision, position: -1, playerId: b.id, finishedAt: 0 }, clock += 500)
    coinTick(room, clock += 1000)
  }
  assert.equal(room.phase, 'playing'); assert.equal(a.score, 3); assert.equal(g.runs.b.revision, 0)
  assert.throws(() => coinAction(room, b, { type: 'coin-reset', matchId: 'old', revision: 0 }, clock), /changed/)
  for (const id of g.runs.b.puzzleIds) {
    for (const direction of coinPuzzle(id).solution) coinAction(room, b, { type: 'coin-move', direction, matchId: g.matchId, revision: g.runs.b.revision }, clock += 500)
    coinTick(room, clock += 1000)
  }
  assert.equal(room.phase, 'finished'); assert.equal(b.score, 3)
  assert.ok(g.runs.a.finishedAt < g.runs.b.finishedAt)
  assert.equal(coinTick(room, clock + 10000), false)
})
test('co-op serializes manual moves while autonomous chase updates keep revisions stable, and preserves departed contributions', () => {
  const room = { phase: 'lobby', coinMode: 'cooperative', players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
  startCoin(room, start); const g = room.game, [a, b] = room.players
  const move = { type: 'coin-move', direction: coinPuzzle(g.team.puzzleIds[0]).solution[0], matchId: g.matchId, revision: 0 }
  coinAction(room, a, move, start + 500)
  assert.throws(() => coinAction(room, b, move, start + 500), /changed/)
  coinTick(room, start + 3500); assert.equal(g.team.revision, 1)
  assert.deepEqual(coinView(room, a).run, coinView(room, b).run)
  room.players.shift(); coinLeave(room, a)
  assert.equal(g.team.moves, 1)
  coinAction(room, b, { type: 'coin-reset', matchId: g.matchId, revision: 1 }, start + 3500)
  let clock = start + 4000
  for (const id of g.team.puzzleIds) {
    for (const direction of coinPuzzle(id).solution) coinAction(room, b, { type: 'coin-move', direction, matchId: g.matchId, revision: g.team.revision }, clock += 500)
    coinTick(room, clock += 1000)
  }
  assert.equal(room.phase, 'finished'); assert.equal(g.team.splits.length, 3)
  assert.equal(g.team.moves, a.score + b.score)
})

test('Coin Maze completes exactly the selected tier-2 route segment and restores it', () => {
  let run = createCoinRun('coin-selection-tier-2', start, { startStage: 1, routeLength: 2 })
  assert.deepEqual(run.puzzleIds.map((id) => coinPuzzle(id).level), [1, 2])
  run = finish(run, start)
  assert.equal(run.splits.length, 2)
  assert.notEqual(run.finishedAt, null)
  assert.deepEqual(restoreCoinRun(JSON.parse(JSON.stringify(run)), run.simulatedAt + 100), run)
})

test('Coin Maze completes and restores a one-stage tier-3 route', () => {
  let run = createCoinRun('coin-selection-tier-3', start, { startStage: 2, routeLength: 1 })
  assert.deepEqual(run.puzzleIds.map((id) => coinPuzzle(id).level), [2])
  run = finish(run, start)
  assert.equal(run.splits.length, 1)
  assert.notEqual(run.finishedAt, null)
  assert.deepEqual(restoreCoinRun(JSON.parse(JSON.stringify(run)), run.simulatedAt + 100), run)
})

test('Coin Maze rejects route lengths extending past the final tier', () => {
  assert.throws(() => createCoinRun('coin-invalid-route', start, { startStage: 2, routeLength: 2 }), /route length/i)
})

test('Coin Maze restore rejects v2 saves without complete route settings', () => {
  const run = createCoinRun('coin-incomplete-route-save', start, { startStage: 1, routeLength: 2 })
  const missingStartStage = { ...run }
  delete missingStartStage.startStage
  const missingRouteLength = { ...run }
  delete missingRouteLength.routeLength
  assert.equal(restoreCoinRun(missingStartStage, start + 100), null)
  assert.equal(restoreCoinRun(missingRouteLength, start + 100), null)
})

test('selected Coin Maze routes retain original-tier chaser timing', () => {
  const tier = 2
  const run = createCoinRun('coin-tier-timing', start, { startStage: tier, routeLength: 1 })
  const puzzle = coinPuzzle(run.puzzleIds[0])
  const moved = advanceCoin(run, { type: 'coin-move', direction: puzzle.solution[0] }, start)
  assert.equal(moved.board.spawnAt, start + coinTiming.spawn[tier])
  const spawned = tickCoin(moved, start + coinTiming.spawn[tier]).run
  assert.equal(spawned.board.chaser, puzzle.start)
  assert.equal(spawned.board.nextChaseAt, start + coinTiming.spawn[tier] + coinTiming.chase[tier])
})

test('legacy Coin Maze v1 saves replay as the default full route', () => {
  let run = createCoinRun('coin-legacy-full-route', start)
  run.version = 1
  delete run.startStage
  delete run.routeLength
  run = finish(run, start)
  assert.equal(run.splits.length, 3)
  assert.notEqual(run.finishedAt, null)
  assert.deepEqual(restoreCoinRun(JSON.parse(JSON.stringify(run)), run.simulatedAt + 100), run)
})
