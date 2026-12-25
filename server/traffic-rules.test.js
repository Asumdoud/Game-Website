import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trafficPuzzles, trafficPuzzlesForSize, initialTrafficBoard, validateTrafficBoard, moveTraffic, trafficMoves, trafficPuzzle, createTrafficRun, advanceTraffic, restoreTrafficRun, trafficElapsed } from '../shared/traffic-rules.mjs'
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
  for (const id of run.puzzleIds) for (const [carId, to] of trafficPuzzle(id, run.boardSize).solution) act({ type: 'traffic-move', carId, to })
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
test('solo pause and resume freeze route time, block moves, and restore the paused interval from the log', () => {
  const start = 1794430000000
  let run = createTrafficRun('pause-test', start)
  const [carId, to] = trafficPuzzle(run.puzzleIds[0]).solution[0]
  run = advanceTraffic(run, { type: 'traffic-pause' }, start + 200)
  assert.equal(run.pausedAt, start + 200)
  assert.equal(trafficElapsed(run, start + 700), 200)
  assert.throws(() => advanceTraffic(run, { type: 'traffic-move', carId, to }, start + 300), /paused/)
  assert.throws(() => advanceTraffic(run, { type: 'traffic-reset' }, start + 300), /paused/)

  run = advanceTraffic(run, { type: 'traffic-resume' }, start + 500)
  assert.equal(run.pausedAt, null)
  assert.equal(run.pausedMs, 300)
  assert.equal(trafficElapsed(run, start + 600), 300)
  assert.deepEqual(restoreTrafficRun(JSON.parse(JSON.stringify(run)), start + 600), run)
})
function findSolution(puzzle, maxStates = 200000) {
  const extraCars = (puzzle.size - 6) * 2
  const movableCars = puzzle.cars.length - extraCars
  const first = initialTrafficBoard(puzzle), queue = [first], visited = new Set([first.join(',')])
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const board = queue[cursor]
    for (let i = 0; i < movableCars; i++) {
      const car = puzzle.cars[i]
      for (const to of trafficMoves(puzzle, board, car.id)) {
        const result = moveTraffic(puzzle, board, car.id, to)
        if (result.escaped) return visited.size
        const key = result.board.join(',')
        if (visited.has(key)) continue
        visited.add(key)
        if (visited.size > maxStates) throw Error(`${puzzle.id} exceeded the playtest search limit.`)
        queue.push(result.board)
      }
    }
  }
  return 0
}
test('every generated board replays its verified route and each size/difficulty passes a solver search', () => {
  for (const size of [6, 7, 8]) {
    const searchedLevels = new Set()
    for (const puzzle of trafficPuzzlesForSize(size)) {
      const initial = initialTrafficBoard(puzzle)
      validateTrafficBoard(puzzle, initial)
      if (!searchedLevels.has(puzzle.level)) {
        assert.ok(findSolution(puzzle), `${puzzle.id} should be reachable by legal vehicle moves`)
        searchedLevels.add(puzzle.level)
      }
      let board = initial
      for (const [index, [carId, to]] of puzzle.solution.entries()) {
        const result = moveTraffic(puzzle, board, carId, to)
        assert.equal(result.escaped, index === puzzle.solution.length - 1, puzzle.id)
        board = result.board
      }
    }
  }
})
test('solo routes retain the chosen board size through every stage and saved-run recovery', () => {
  for (const size of [6, 7, 8]) {
    const now = 1794430000000
    let run = createTrafficRun(`size-${size}`, now, size), clock = now
    assert.equal(run.boardSize, size)
    assert.deepEqual(run.puzzleIds.map((id) => trafficPuzzle(id, size).level), [0, 1, 2])
    solveRun(run, (data) => { run = advanceTraffic(run, data, ++clock) })
    assert.equal(run.splits.length, 3)
    assert.equal(run.finishedAt, clock)
    assert.equal(restoreTrafficRun(JSON.parse(JSON.stringify(run)), clock + 1).boardSize, size)
  }
  assert.equal(restoreTrafficRun({ ...createTrafficRun('invalid-size', 1794430000000), boardSize: 9 }), null)
})
function room(mode) {
  return { phase: 'lobby', trafficMode: mode, trafficBoardSize: 6, players: [{ id: 'a', score: 0 }, { id: 'b', score: 0 }] }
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
test('competitive pauses are private, while any co-op player can pause and resume the shared route', () => {
  const race = room('competitive')
  startTraffic(race, 1000)
  const [a, b] = race.players
  trafficAction(race, a, { type: 'traffic-pause', matchId: race.game.matchId, revision: 0 }, 1100)
  assert.equal(trafficView(race, a, 1100).run.pausedAt, 1100)
  assert.equal(trafficView(race, b, 1100).run.pausedAt, null)
  assert.throws(() => trafficAction(race, a, { type: 'traffic-reset', matchId: race.game.matchId, revision: 1 }, 1200), /paused/)
  trafficAction(race, a, { type: 'traffic-resume', matchId: race.game.matchId, revision: 1 }, 1600)
  assert.equal(trafficView(race, a, 1700).run.pausedAt, null)

  const coOp = room('cooperative')
  startTraffic(coOp, 1000)
  const [host, guest] = coOp.players
  trafficAction(coOp, host, { type: 'traffic-pause', matchId: coOp.game.matchId, revision: 0 }, 1100)
  assert.equal(trafficView(coOp, guest, 1100).run.pausedAt, 1100)
  assert.throws(() => trafficAction(coOp, guest, { type: 'traffic-reset', matchId: coOp.game.matchId, revision: 1 }, 1200), /paused/)
  trafficAction(coOp, guest, { type: 'traffic-resume', matchId: coOp.game.matchId, revision: 1 }, 1600)
  assert.equal(trafficView(coOp, host, 1700).run.pausedAt, null)
})
test('finished room standings exclude explicit paused time from the server elapsed score', () => {
  const start = 1794430000000
  const r = room('competitive')
  startTraffic(r, start)
  const [a] = r.players
  trafficAction(r, a, { type: 'traffic-pause', matchId: r.game.matchId, revision: 0 }, start + 100)
  trafficAction(r, a, { type: 'traffic-resume', matchId: r.game.matchId, revision: 1 }, start + 600)
  let clock = start + 700
  solveRun(r.game.runs[a.id], (data) => {
    trafficAction(r, a, { ...data, matchId: r.game.matchId, revision: r.game.runs[a.id].revision }, ++clock)
  })
  const finished = r.game.runs[a.id]
  const standing = trafficView(r, a, clock).standings.find((item) => item.playerId === a.id)
  assert.equal(standing.elapsed, finished.finishedAt - start - 500)
})
test('race and co-op rooms use the host-selected expanded board size', () => {
  for (const mode of ['competitive', 'cooperative']) {
    const r = room(mode)
    r.trafficBoardSize = 8
    startTraffic(r, 1000)
    const view = trafficView(r, r.players[0], 1000)
    assert.equal(view.run.boardSize, 8)
    if (mode === 'competitive') assert.ok(Object.values(r.game.runs).every((run) => run.boardSize === 8))
    else assert.equal(r.game.team.boardSize, 8)
  }
})
