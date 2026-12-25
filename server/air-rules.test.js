import { test } from 'node:test'
import assert from 'node:assert/strict'
import { airPuzzles, airPuzzle, initialAirBoard, slideAir, createAirRun, advanceAir, restoreAirRun } from '../shared/air-rules.mjs'
import { multiplayer, solo } from '../shared/catalog.mjs'
import { startAir, airAction, airView, airLeave } from './games/air.js'

test('the sliding maze is labeled Tomb of the Mask without changing its protocol IDs or Duel', () => {
  assert.equal(multiplayer.find((game) => game.id === 'air-hockey').name, 'Tomb of the Mask')
  assert.equal(solo.find((game) => game.id === 'air-solo').name, 'Tomb of the Mask · Solo')
  assert.equal(solo.find((game) => game.id === 'air-hockey-duel').name, 'Air Hockey Duel')
})

test('all twelve original ice mazes have valid ordered-key solutions across three tiers', () => {
  assert.equal(airPuzzles.length, 12)
  for (const puzzle of airPuzzles) {
    assert.equal(puzzle.size, 13)
    assert.equal(new Set([puzzle.start, ...puzzle.keys, puzzle.exit]).size, 5)
    assert.ok([puzzle.start, ...puzzle.keys, puzzle.exit].every((p) => !puzzle.walls.includes(p)))
    let board = initialAirBoard(puzzle)
    for (const [i, direction] of puzzle.solution.entries()) {
      const old = structuredClone(board), move = slideAir(puzzle, board, direction)
      assert.deepEqual(board, old)
      assert.equal(move.escaped, i === puzzle.solution.length - 1)
      assert.ok(move.path.every((p) => !puzzle.walls.includes(p)))
      board = move.board
    }
    assert.equal(board.position, puzzle.exit)
    assert.equal(board.collected, 3)
  }
  assert.deepEqual([0, 1, 2].map((level) => airPuzzles.filter((p) => p.level === level).length), [4, 4, 4])
})
test('puck slides to walls, ignores future keys until recrossed and cannot enter a locked exit', () => {
  const p = { size: 7, start: 8, keys: [11, 9, 12], exit: 13, walls: [] }
  p.walls = Array.from({ length: 49 }, (_, i) => i).filter((i) => (Math.floor(i / 7) !== 1 || i % 7 === 0) && i !== p.exit)
  const first = slideAir(p, initialAirBoard(p), 'right')
  assert.deepEqual(first.board, { position: 12, collected: 1 })
  assert.equal(first.escaped, false)
  const second = slideAir(p, first.board, 'left')
  assert.deepEqual(second.board, { position: 8, collected: 2 })
  const third = slideAir(p, second.board, 'right')
  assert.equal(third.escaped, true)
  assert.deepEqual(third.board, { position: 13, collected: 3 })
  assert.throws(() => slideAir(p, initialAirBoard(p), 'up'), /wall/)
  assert.throws(() => slideAir(p, initialAirBoard(p), '__proto__'))
  assert.throws(() => slideAir(p, { position: 0, collected: 0 }, 'right'), /Invalid/)
})
function solve(run, action) {
  for (const id of run.puzzleIds) for (const direction of airPuzzle(id).solution) action({ type: 'air-move', direction })
}
test('three-stage ice routes preserve total timer through resets and recover ordered keys by validated replay', () => {
  const start = 1794430000000
  let run = createAirRun('ice-test', start), clock = start
  assert.equal(run.pausedAt, undefined)
  assert.equal(run.pausedMs, undefined)
  const first = airPuzzle(run.puzzleIds[0]).solution[0]
  run = advanceAir(run, { type: 'air-move', direction: first }, ++clock)
  assert.deepEqual(restoreAirRun(JSON.parse(JSON.stringify(run)), clock + 100), run)
  run = advanceAir(run, { type: 'air-reset' }, ++clock)
  assert.equal(run.startedAt, start)
  assert.equal(run.board.collected, 0)
  solve(run, (action) => { run = advanceAir(run, action, ++clock) })
  assert.equal(run.splits.length, 3)
  assert.equal(run.finishedAt, clock)
  assert.deepEqual(restoreAirRun(JSON.parse(JSON.stringify(run)), clock + 100), run)
  assert.throws(() => advanceAir(run, { type: 'air-reset' }))
  const corrupt = structuredClone(run)
  corrupt.log[0].direction = 'teleport'
  assert.equal(restoreAirRun(corrupt, clock + 100), null)
  assert.equal(restoreAirRun({ ...run, startedAt: clock + 200 }, clock + 100), null)
  assert.throws(() => advanceAir(createAirRun('ice-test'), { type: 'traffic-reset' }))
})
test('legacy version-one solo saves still restore without changing route identities', () => {
  const startedAt = 1794430000000
  const saved = createAirRun('legacy-ice-save', startedAt, 1)
  const direction = airPuzzle(saved.puzzleIds[0]).solution[0]
  const progressed = advanceAir(saved, { type: 'air-move', direction }, startedAt + 50)

  const restored = restoreAirRun(JSON.parse(JSON.stringify(progressed)), startedAt + 100)
  assert.equal(restored.version, 1)
  assert.deepEqual(restored.puzzleIds, saved.puzzleIds)
  assert.deepEqual(restored.board, progressed.board)
  assert.equal(restored.resetCount, 0)
})
test('air resets publish an epoch through room views and legacy save replay', () => {
  const startedAt = 1794430000000
  let run = createAirRun('reset-epoch', startedAt, 1)
  assert.equal(run.resetCount, 0)
  run = advanceAir(run, { type: 'air-move', direction: airPuzzle(run.puzzleIds[0]).solution[0] }, startedAt + 1)
  run = advanceAir(run, { type: 'air-reset' }, startedAt + 2)
  assert.equal(run.resetCount, 1)
  assert.deepEqual(restoreAirRun(JSON.parse(JSON.stringify(run)), startedAt + 100), run)

  const room = { phase: 'lobby', airMode: 'cooperative', players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
  startAir(room, 2000)
  const [player] = room.players, game = room.game
  const direction = airPuzzle(game.team.puzzleIds[0]).solution[0]
  airAction(room, player, { type: 'air-move', direction, matchId: game.matchId, revision: 0 }, 2100)
  airAction(room, player, { type: 'air-reset', matchId: game.matchId, revision: 1 }, 2200)
  assert.equal(airView(room, player).run.resetCount, 1)
})
test('ice race results use authoritative boards and clocks, with old match/revision and false completion rejected', () => {
  const r = { phase: 'lobby', airMode: 'competitive', players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
  startAir(r, 1000)
  const g = r.game, [a, b] = r.players
  assert.deepEqual(g.runs.a.puzzleIds, g.runs.b.puzzleIds)
  assert.equal(airView(r, a).runs, undefined)
  assert.equal(airView(r, a).run.log, undefined)
  let clock = 2000
  solve(g.runs.a, (data) => airAction(r, a, { ...data, matchId: g.matchId, revision: g.runs.a.revision, elapsed: -999, playerId: b.id, collected: 3 }, ++clock))
  assert.equal(g.runs.b.revision, 0)
  assert.equal(r.phase, 'playing')
  assert.equal(g.runs.a.finishedAt, clock)
  assert.throws(() => airAction(r, b, { type: 'air-reset', matchId: 'old', revision: 0 }))
  solve(g.runs.b, (data) => airAction(r, b, { ...data, matchId: g.matchId, revision: g.runs.b.revision }, ++clock))
  assert.equal(r.phase, 'finished')
  assert.equal(a.score, 3)
  assert.equal(b.score, 3)
})
test('cooperative ice keeps a single puck and key order through simultaneous moves and departed players', () => {
  const r = { phase: 'lobby', airMode: 'cooperative', players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
  startAir(r, 1000)
  const g = r.game, [a, b] = r.players, first = airPuzzle(g.team.puzzleIds[0]).solution[0]
  const action = { type: 'air-move', direction: first, matchId: g.matchId, revision: 0 }
  airAction(r, a, action, 1100)
  assert.throws(() => airAction(r, b, action, 1100), /changed/)
  assert.deepEqual(airView(r, a).run, airView(r, b).run)
  const saved = structuredClone(g.team)
  r.players.splice(0, 1); airLeave(r, a)
  assert.deepEqual(g.team, saved)
  airAction(r, b, { type: 'air-reset', matchId: g.matchId, revision: 1 }, 1200)
  assert.equal(airView(r, b).run.resetCount, 1)
  let clock = 1300
  solve(g.team, (data) => airAction(r, b, { ...data, matchId: g.matchId, revision: g.team.revision }, ++clock))
  assert.equal(r.phase, 'finished')
  assert.equal(g.team.splits.length, 3)
})
