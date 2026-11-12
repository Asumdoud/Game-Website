import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trafficPuzzles, initialTrafficBoard, validateTrafficBoard, moveTraffic, trafficMoves, trafficPuzzle, createTrafficRun, advanceTraffic, restoreTrafficRun } from '../shared/traffic-rules.mjs'
import { startTraffic, trafficAction, trafficView, trafficLeave } from './games/traffic.js'

test('all twelve original traffic puzzles have legal solutions, blockers and three difficulty tiers', () => {
  assert.equal(trafficPuzzles.length, 12)
  for (const puzzle of trafficPuzzles) {
    let board = initialTrafficBoard(puzzle)
    validateTrafficBoard(puzzle, board)
    assert.equal(puzzle.blocks.length, 2)
    assert.equal(puzzle.solution.length, puzzle.par)
    assert.ok(!trafficMoves(puzzle, board, 'R').includes(6))
    for (const [index, [id, to]] of puzzle.solution.entries()) {
      const next = moveTraffic(puzzle, board, id, to)
      assert.equal(next.escaped, index === puzzle.solution.length - 1)
      if (!next.escaped) validateTrafficBoard(puzzle, next.board)
      board = next.board
    }
  }
  assert.deepEqual([0, 1, 2].map((level) => trafficPuzzles.filter((p) => p.level === level).length), [4, 4, 4])
})
test('traffic movement rejects jumping collisions, wrong coordinates, overlap and non-target exits', () => {
  const p = { blocks: [16], cars: [{ id: 'R', axis: 'h', lane: 2, pos: 0, length: 2 }, { id: 'A', axis: 'v', lane: 3, pos: 1, length: 3 }] }
  const b = initialTrafficBoard(p)
  assert.throws(() => moveTraffic(p, b, 'R', 6), /blocked/)
  assert.throws(() => moveTraffic(p, b, 'R', 3), /blocked/)
  assert.throws(() => moveTraffic(p, b, 'A', 6), /board/)
  assert.throws(() => moveTraffic(p, b, 'R', .5))
  assert.throws(() => moveTraffic(p, b, 'Z', 1))
  assert.throws(() => moveTraffic(p, b, 'R', 0))
  assert.throws(() => validateTrafficBoard(p, [3, 1]), /overlap/)
  const moved = moveTraffic(p, b, 'A', 3)
  assert.deepEqual(b, [0, 1])
  assert.deepEqual(moved.board, [0, 3])
})
function solveRun(run, act) {
  for (const id of run.puzzleIds) for (const [carId, to] of trafficPuzzle(id).solution) act({ type: 'traffic-move', carId, to })
}
test('seeded three-stage solo routes reset without stopping time and safely recover by replay', () => {
  const now = 1794430000000
  let run = createTrafficRun('seed-test', now), clock = now
  assert.deepEqual(run.puzzleIds, createTrafficRun('seed-test', now + 1).puzzleIds)
  assert.deepEqual(run.puzzleIds.map((id) => trafficPuzzle(id).level), [0, 1, 2])
  const [carId, to] = trafficPuzzle(run.puzzleIds[0]).solution[0]
  run = advanceTraffic(run, { type: 'traffic-move', carId, to }, ++clock)
  run = advanceTraffic(run, { type: 'traffic-reset' }, ++clock)
  assert.equal(run.startedAt, now)
  assert.equal(run.moves, 1)
  assert.deepEqual(run.board, initialTrafficBoard(trafficPuzzle(run.puzzleIds[0])))
  solveRun(run, (data) => { run = advanceTraffic(run, data, ++clock) })
  assert.equal(run.splits.length, 3)
  assert.equal(run.finishedAt, clock)
  assert.throws(() => advanceTraffic(run, { type: 'traffic-reset' }))
  assert.deepEqual(restoreTrafficRun(JSON.parse(JSON.stringify(run)), clock + 1), run)
  const corrupt = structuredClone(run)
  corrupt.log[0].carId = 'NOT-A-CAR'
  assert.equal(restoreTrafficRun(corrupt, clock + 1), null)
  assert.equal(restoreTrafficRun({ ...run, startedAt: clock + 20 }, clock), null)
  assert.equal(restoreTrafficRun({ version: 1, seed: 'a', startedAt: now, log: Array(6001).fill({}) }, clock), null)
})
function room(mode) {
  return { phase: 'lobby', trafficMode: mode, players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
}
test('traffic races isolate boards, keep server timing and never let a player submit someone else’s result', () => {
  const r = room('competitive')
  startTraffic(r, 1000)
  const [a, b] = r.players, g = r.game
  assert.deepEqual(g.runs.a.puzzleIds, g.runs.b.puzzleIds)
  const view = trafficView(r, a, 1010)
  assert.equal(view.runs, undefined)
  assert.equal(view.run.log, undefined)
  const [carId, to] = trafficPuzzle(g.runs.a.puzzleIds[0]).solution[0]
  trafficAction(r, a, { type: 'traffic-move', matchId: g.matchId, revision: 0, carId, to, playerId: 'b', elapsed: -100 }, 1020)
  assert.equal(g.runs.b.revision, 0)
  assert.equal(g.runs.a.revision, 1)
  assert.throws(() => trafficAction(r, a, { type: 'traffic-reset', revision: 0, matchId: g.matchId }), /changed/)
  trafficAction(r, a, { type: 'traffic-reset', revision: 1, matchId: g.matchId }, 1030)
  let clock = 2000
  for (const player of [a, b]) {
    solveRun(g.runs[player.id], (data) => trafficAction(r, player, { ...data, revision: g.runs[player.id].revision, matchId: g.matchId }, ++clock))
    if (player === a) assert.equal(r.phase, 'playing')
  }
  assert.equal(r.phase, 'finished')
  assert.ok(g.runs.a.finishedAt < g.runs.b.finishedAt)
  assert.equal(a.score, 3)
})
test('co-op serializes simultaneous moves and survives leave without discarding shared progress', () => {
  const r = room('cooperative')
  startTraffic(r, 1000)
  const [a, b] = r.players, g = r.game
  const [carId, to] = trafficPuzzle(g.team.puzzleIds[0]).solution[0]
  const data = { type: 'traffic-move', matchId: g.matchId, revision: 0, carId, to }
  trafficAction(r, a, data, 1100)
  assert.throws(() => trafficAction(r, b, data, 1100), /changed/)
  assert.deepEqual(trafficView(r, a).run, trafficView(r, b).run)
  const board = [...g.team.board]
  r.players.splice(0, 1); trafficLeave(r, a)
  assert.deepEqual(g.team.board, board)
  trafficAction(r, b, { type: 'traffic-reset', matchId: g.matchId, revision: 1 }, 1200)
  let clock = 1300
  solveRun(g.team, (action) => trafficAction(r, b, { ...action, matchId: g.matchId, revision: g.team.revision }, ++clock))
  assert.equal(r.phase, 'finished')
  assert.equal(g.team.splits.length, 3)
  assert.throws(() => trafficAction(r, b, { ...data, matchId: 'old-match' }))
})
