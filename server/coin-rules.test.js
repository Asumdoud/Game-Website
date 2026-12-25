import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coinPuzzles, coinPuzzle, createCoinRun, advanceCoin, tickCoin, resumeCoin, restoreCoinRun } from '../shared/coin-rules.mjs'
import { initialCoinBoard, applyCoinSlide, coinSlidePath, nextCoinChaser } from '../shared/coin-board.mjs'
import * as coinBoard from '../shared/coin-board.mjs'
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
test('wall slides collect every crossed tile, stop at walls and chasers, and preserve last-coin wins', () => {
  const p = { size: 7, start: 8, coins: [9, 10, 11, 12], walls: Array.from({ length: 49 }, (_, i) => i).filter((i) => i < 8 || i > 12) }
  const initial = initialCoinBoard(p)
  assert.throws(() => applyCoinSlide(p, initial, 'up', start, 0), /wall/)
  assert.equal(initial.spawnAt, null)
  assert.deepEqual(coinSlidePath(p, 8, 'right'), [9, 10, 11, 12])
  const first = applyCoinSlide(p, initial, 'right', start, 0)
  assert.equal(first.winAt, start + 360)
  assert.equal(first.position, 12)
  assert.equal(first.chaser, 8)
  assert.equal(first.nextChaseAt, start + 500)
  assert.deepEqual(initial, initialCoinBoard(p))
  const chased = { ...initial, chaser: 10 }
  const caught = applyCoinSlide(p, chased, 'right', start, 0)
  assert.equal(caught.position, 10); assert.deepEqual(caught.remaining, [11, 12]); assert.ok(caught.resetAt > start)
  const legacyCaught = applyCoinSlide(p, chased, 'right', start, 0, { legacyTiming: true })
  assert.equal(legacyCaught.resetAt, start + 305)
  assert.throws(() => applyCoinSlide(p, { ...initial, lastMoveAt: start }, 'right', start + 99, 0), /finish/)
  assert.equal(applyCoinSlide(p, { ...initial, lastMoveAt: start }, 'right', start + 100, 0).position, 12)
  const wins = applyCoinSlide({ ...p, coins: [9, 10] }, { ...chased, remaining: [9, 10] }, 'right', start, 0)
  assert.ok(wins.winAt); assert.equal(wins.resetAt, null)
  assert.throws(() => coinSlidePath(p, 8, '__proto__'), /cardinal/)
  assert.equal(nextCoinChaser(p, 8, 12), 9)
})
test('a new run starts its clock and spawns pursuit exactly on the first valid slide', () => {
  const run = createCoinRun('first-input', start), p = coinPuzzle(run.puzzleIds[0])
  const invalid = ['up', 'left', 'down', 'right'].find((direction) => !coinSlidePath(p, p.start, direction).length)
  assert.equal(run.startedAt, null)
  assert.equal(run.board.chaser, null)
  assert.equal(tickCoin(run, start + 10000).run.board.chaser, null)
  assert.throws(() => advanceCoin(run, { type: 'coin-move', direction: invalid }, start + 100), /wall/)
  assert.throws(() => advanceCoin(run, { type: 'coin-move', direction: 'teleport' }, start + 100), /cardinal/)
  assert.equal(run.startedAt, null)
  assert.equal(run.board.chaser, null)
  const firstAt = start + 1234
  const started = advanceCoin(run, { type: 'coin-move', direction: p.solution[0] }, firstAt)
  assert.equal(started.startedAt, firstAt)
  assert.equal(started.board.chaser, p.start)
  assert.equal(started.board.spawnAt, null)
  assert.equal(started.board.nextChaseAt, firstAt + 500)
  assert.equal(started.board.lastMoveAt, firstAt)
})
test('backdated input cannot rewind an idle run or start the clock before creation', () => {
  const run = createCoinRun('backdated-input', start)
  const direction = coinPuzzle(run.puzzleIds[0]).solution[0]
  assert.throws(() => advanceCoin(run, { type: 'coin-move', direction }, start - 1), /time cannot move backwards/)
  assert.equal(run.startedAt, null)
  assert.equal(run.simulatedAt, start)
  assert.equal(run.board.chaser, null)
})
test('pursuit cadence and catch/reset timing remain deterministic from the immediate spawn', () => {
  for (const level of [0, 1, 2]) {
    let r = createCoinRun('timing', start); r.stage = level; r.board = initialCoinBoard(coinPuzzle(r.puzzleIds[level]))
    const p = coinPuzzle(r.puzzleIds[level]), direction = p.solution[0], period = [500, 450, 400][level]
    r = advanceCoin(r, { type: 'coin-move', direction }, start)
    assert.equal(r.board.chaser, p.start)
    assert.equal(r.board.nextChaseAt, start + period)
    assert.equal(tickCoin(r, start + period - 1).run.board.chaser, p.start)
    const expected = nextCoinChaser(p, p.start, r.board.position)
    r = tickCoin(r, start + period).run; assert.equal(r.board.chaser, expected)
    r = tickCoin(r, start + 200000).run
    assert.equal(r.deaths, 1); assert.equal(r.startedAt, start); assert.deepEqual(r.board, initialCoinBoard(p))
    assert.equal(r.revision, 2)
  }
})
test('moves entered faster than the old animation gate are accepted in order without crossing walls', () => {
  const run = createCoinRun('rapid-moves', start), p = coinPuzzle(run.puzzleIds[0])
  let current = advanceCoin(run, { type: 'coin-move', direction: p.solution[0] }, start)
  const nextDirection = ['up', 'left', 'down', 'right'].find((direction) => coinSlidePath(p, current.board.position, direction).length)
  assert.ok(nextDirection)
  const next = advanceCoin(current, { type: 'coin-move', direction: nextDirection }, start + 100)
  assert.equal(next.moves, 2)
  assert.equal(next.board.lastMoveAt, start + 100)
  assert.equal(coinSlidePath(p, current.board.position, nextDirection).length > 0, true)
})
test('corner slides stop at each wall and collect all coins on both straight traversals', () => {
  const open = new Set([8, 9, 10, 17, 24])
  const p = { size: 7, start: 8, coins: [9, 10, 17, 24], walls: Array.from({ length: 49 }, (_, i) => i).filter((i) => !open.has(i)) }
  const across = applyCoinSlide(p, initialCoinBoard(p), 'right', start, 0)
  assert.equal(across.position, 10)
  assert.deepEqual(across.remaining, [17, 24])
  assert.equal(coinSlidePath(p, across.position, 'right').length, 0)
  const down = applyCoinSlide(p, across, 'down', start + 250, 0)
  assert.equal(down.position, 24)
  assert.deepEqual(down.remaining, [])
  assert.ok(down.winAt)
})
test('the input buffer publishes stable snapshots when queued directions change', () => {
  const buffer = coinBoard.createCoinInputBuffer()
  let notifications = 0
  const unsubscribe = buffer.subscribe(() => { notifications++ })
  const before = buffer.getSnapshot()
  assert.equal(buffer.getSnapshot(), before)
  buffer.enqueue('right')
  assert.notEqual(buffer.getSnapshot(), before)
  assert.equal(notifications, 1)
  unsubscribe()
  buffer.clear()
  assert.equal(notifications, 1)
})
test('a released buffered move drains after reset even when the new board has no last-move time', () => {
  const due = coinBoard.coinInputDrainDue
  assert.equal(typeof due, 'function', 'Coin Maze should determine queued-drain readiness independently of animation time')
  if (!due) return
  const buffer = coinBoard.createCoinInputBuffer()
  const open = new Set([3, 4])
  const puzzle = { size: 3, start: 3, coins: [4], walls: Array.from({ length: 9 }, (_, i) => i).filter((i) => !open.has(i)) }
  buffer.enqueue('right')
  assert.deepEqual(buffer.take(puzzle, initialCoinBoard(puzzle), 0), { direction: 'right', revision: 0 })
  assert.equal(buffer.reject(0, true, 0), true)
  assert.equal(buffer.take(puzzle, initialCoinBoard(puzzle), 0), null)
  const bufferReleased = buffer.acknowledge(1)
  const ready = { disabled: false, waiting: false, lastMoveAt: null, revisionChanged: true, movementTimeChanged: true, bufferReleased, hasQueued: buffer.hasQueued() }
  assert.equal(buffer.hasQueued(), true)
  assert.equal(due(ready), true)
  assert.equal(due({ ...ready, waiting: true }), false)
  assert.equal(due({ ...ready, disabled: true }), false)
})
test('buffered directions drain once in FIFO order against each authoritative board revision', () => {
  const buffer = coinBoard.createCoinInputBuffer?.()
  assert.ok(buffer, 'Coin Maze should expose the input buffer used by its controls')
  if (!buffer) return
  const open = new Set([6, 7, 8, 13, 18])
  const p = { size: 5, start: 6, coins: [7, 8, 13, 18], walls: Array.from({ length: 25 }, (_, i) => i).filter((i) => !open.has(i)) }
  let board = initialCoinBoard(p)
  buffer.enqueue('right')
  assert.deepEqual(buffer.take(p, board, 0), { direction: 'right', revision: 0 })
  assert.equal(buffer.confirm?.(0), false)
  buffer.enqueue('down'); buffer.enqueue('up')
  assert.equal(buffer.take(p, board, 0), null)
  board = applyCoinSlide(p, board, 'right', start, 0)
  assert.equal(buffer.acknowledge(1), true)
  assert.deepEqual(buffer.take(p, board, 1), { direction: 'down', revision: 1 })
  assert.equal(buffer.confirm?.(1), false)
  assert.equal(buffer.take(p, board, 1), null)
  board = applyCoinSlide(p, board, 'down', start + 250, 0)
  assert.equal(buffer.acknowledge(2), true)
  assert.deepEqual(buffer.take(p, board, 2), { direction: 'up', revision: 2 })
  assert.equal(buffer.take(p, board, 2), null)
})
test('invalid buffered input is discarded without starting the route or blocking the next legal direction', () => {
  const buffer = coinBoard.createCoinInputBuffer?.()
  assert.ok(buffer, 'Coin Maze should expose the input buffer used by its controls')
  if (!buffer) return
  const open = new Set([6, 7, 8])
  const p = { size: 5, start: 6, coins: [7, 8], walls: Array.from({ length: 25 }, (_, i) => i).filter((i) => !open.has(i)) }
  const board = initialCoinBoard(p)
  buffer.enqueue('up')
  assert.equal(buffer.take(p, board, 0), null)
  buffer.enqueue('right')
  assert.deepEqual(buffer.take(p, board, 0), { direction: 'right', revision: 0 })
  buffer.enqueue('right')
  buffer.clearQueue()
  buffer.confirm?.(0)
  buffer.acknowledge(1)
  assert.equal(buffer.take(p, board, 1), null)
})
test('a rejected room input is retried once on fresh state while accepted inputs are never replayed', () => {
  const buffer = coinBoard.createCoinInputBuffer()
  const open = new Set([6, 7, 8, 13, 18])
  const p = { size: 5, start: 6, coins: [7, 8, 13, 18], walls: Array.from({ length: 25 }, (_, i) => i).filter((i) => !open.has(i)) }
  let board = initialCoinBoard(p)
  buffer.enqueue('right')
  assert.deepEqual(buffer.take(p, board, 0), { direction: 'right', revision: 0 })
  buffer.enqueue('down')
  assert.equal(buffer.reject?.(0, true, 0), true)
  assert.equal(buffer.take(p, board, 0), null)
  assert.deepEqual(buffer.take(p, board, 1), { direction: 'right', revision: 1 })
  assert.equal(buffer.confirm?.(1), false)
  board = applyCoinSlide(p, board, 'right', start, 0)
  assert.equal(buffer.acknowledge(2), true)
  assert.deepEqual(buffer.take(p, board, 2), { direction: 'down', revision: 2 })
  assert.equal(buffer.take(p, board, 2), null)
})
test('solo pause/resume shifts pursuit timers without starting an idle route or drifting the active clock', () => {
  const idle = createCoinRun('idle-pause', start)
  const idleResumed = resumeCoin(idle, start + 10000)
  assert.equal(idleResumed.startedAt, null)
  assert.equal(idleResumed.board.chaser, null)
  let run = advanceCoin(idle, { type: 'coin-move', direction: coinPuzzle(idle.puzzleIds[0]).solution[0] }, start + 100)
  const hiddenAt = start + 200
  run = tickCoin(run, hiddenAt).run
  const resumed = resumeCoin(run, hiddenAt + 9000)
  assert.equal(resumed.startedAt, start + 100)
  assert.equal(resumed.board.nextChaseAt, start + 600 + 9000)
  assert.equal(tickCoin(resumed, start + 600 + 9000 - 1).run.board.chaser, run.board.chaser)
  assert.notEqual(tickCoin(resumed, start + 600 + 9000).run.board.chaser, run.board.chaser)
})
test('solo restore replays actions and pause intervals, ignores forged boards and preserves complete results', () => {
  let r = createCoinRun('save', start)
  r = advanceCoin(r, { type: 'coin-move', direction: coinPuzzle(r.puzzleIds[0]).solution[0] }, start + 500)
  r = tickCoin(r, start + 1000).run
  const saved = structuredClone(r), resumed = restoreCoinRun({ ...saved, board: { position: -1 } }, start + 90000)
  assert.equal(resumed.board.position, r.board.position)
  assert.equal(resumed.board.nextChaseAt, r.board.nextChaseAt + 89000)
  assert.equal(resumed.startedAt, start + 500)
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
test('competitive and co-op room clocks and chasers start only on their first accepted direction', () => {
  for (const mode of ['competitive', 'cooperative']) {
    const room = { phase: 'lobby', coinMode: mode, players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
    startCoin(room, start)
    const g = room.game, run = mode === 'cooperative' ? g.team : g.runs.a
    const p = coinPuzzle(run.puzzleIds[0])
    const invalid = ['up', 'left', 'down', 'right'].find((direction) => !coinSlidePath(p, p.start, direction).length)
    assert.equal(run.startedAt, null)
    assert.equal(run.board.chaser, null)
    assert.equal(coinTick(room, start + 10000), false)
    assert.throws(() => coinAction(room, room.players[0], { type: 'coin-move', direction: invalid, matchId: g.matchId, revision: 0 }, start + 10001), /wall/)
    assert.equal(run.startedAt, null)
    const firstAt = start + 11000
    coinAction(room, room.players[0], { type: 'coin-move', direction: p.solution[0], matchId: g.matchId, revision: 0 }, firstAt)
    const started = mode === 'cooperative' ? g.team : g.runs.a
    assert.equal(started.startedAt, firstAt)
    assert.equal(started.board.chaser, p.start)
    assert.equal(started.board.nextChaseAt, firstAt + [500, 450, 400][p.level])
    if (mode === 'competitive') {
      assert.equal(g.runs.b.startedAt, null)
      assert.equal(g.runs.b.board.chaser, null)
      assert.equal(room.players[0].score, 0)
    } else assert.equal(room.players[0].score, 1)
  }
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
  coinTick(room, start + 1000); assert.equal(g.team.revision, 1)
  assert.deepEqual(coinView(room, a).run, coinView(room, b).run)
  room.players.shift(); coinLeave(room, a)
  assert.equal(g.team.moves, 1)
  coinAction(room, b, { type: 'coin-reset', matchId: g.matchId, revision: 1 }, start + 1000)
  let clock = start + 1500
  for (const id of g.team.puzzleIds) {
    for (const direction of coinPuzzle(id).solution) coinAction(room, b, { type: 'coin-move', direction, matchId: g.matchId, revision: g.team.revision }, clock += 500)
    coinTick(room, clock += 1000)
  }
  assert.equal(room.phase, 'finished'); assert.equal(g.team.splits.length, 3)
  assert.equal(g.team.moves, a.score + b.score)
})
