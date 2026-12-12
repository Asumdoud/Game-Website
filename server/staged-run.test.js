import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAirRun, advanceAir, restoreAirRun, airPuzzle, initialAirBoard } from '../shared/air-rules.mjs'
import { createTrafficRun, advanceTraffic, restoreTrafficRun, trafficPuzzle, initialTrafficBoard } from '../shared/traffic-rules.mjs'
test('stage-two route selection returns only the requested consecutive tiers', () => {
  const now = 1794430000000
  const full = createAirRun('selection-seed', now)
  const selected = createAirRun('selection-seed', now, { startStage: 1, routeLength: 2 })

  assert.deepEqual(selected.puzzleIds, full.puzzleIds.slice(1))
  assert.deepEqual(selected.puzzleIds.map((id) => airPuzzle(id).level), [1, 2])
  assert.equal(selected.startStage, 1)
  assert.equal(selected.routeLength, 2)
  assert.equal(selected.stage, 0)
  assert.throws(() => createAirRun('selection-seed', now, { startStage: 2, routeLength: 2 }), /route/i)
  assert.throws(() => createAirRun('selection-seed', now, { startStage: 3 }), /stage/i)
  assert.throws(() => createAirRun('selection-seed', now, { startStage: 1.5 }), /stage/i)
  assert.throws(() => createAirRun('selection-seed', now, { routeLength: 0 }), /route/i)
  assert.throws(() => createAirRun('selection-seed', now, { routeLength: 1.5 }), /route/i)
})

test('one-tier routes finish after a single split and reject further actions', () => {
  const now = 1794430000000
  let run = createAirRun('single-stage', now, { startStage: 2, routeLength: 1 })
  let clock = now
  for (const direction of airPuzzle(run.puzzleIds[0]).solution) {
    run = advanceAir(run, { type: 'air-move', direction }, ++clock)
  }
  assert.equal(run.splits.length, 1)
  assert.equal(run.finishedAt, clock)
  assert.throws(() => advanceAir(run, { type: 'air-reset' }), /complete/)
})

test('new default routes preserve their seeded puzzle IDs and use the new save version', () => {
  const run = createAirRun('legacy-check', 1794430000000)
  assert.equal(run.version, 3)
  assert.deepEqual(run.puzzleIds, ['ice-0-1', 'ice-1-4', 'ice-2-3'])
})

test('new route hashes reach all 64 tier combinations while version-one saves retain their exact original puzzles', () => {
  const at = 1794430000000
  for (const game of [
    {
      create: createAirRun,
      createLegacy: (seed, now, originalIds) => ({
        version: 1,
        seed,
        puzzleIds: originalIds,
        stage: 0,
        board: initialAirBoard(airPuzzle(originalIds[0])),
        revision: 0,
        startedAt: now,
        finishedAt: null,
        splits: [],
        moves: 0,
        stageMoves: 0,
        log: [],
      }),
      restore: restoreAirRun,
      advance: advanceAir,
      puzzle: airPuzzle,
      event: (p) => ({ type: 'air-move', direction: p.solution[0] }),
      originalIds: ['ice-0-2', 'ice-1-3', 'ice-2-4'],
    },
    {
      create: createTrafficRun,
      createLegacy: (seed, now, originalIds) => {
        const run = createTrafficRun(seed, now, { boardSize: 6 })
        const legacy = {
          ...run,
          version: 1,
          puzzleIds: originalIds,
          board: initialTrafficBoard(trafficPuzzle(originalIds[0], 6)),
        }
        delete legacy.startStage
        delete legacy.routeLength
        return legacy
      },
      restore: restoreTrafficRun,
      advance: advanceTraffic,
      puzzle: trafficPuzzle,
      event: (p) => ({ type: 'traffic-move', carId: p.solution[0][0], to: p.solution[0][1] }),
      originalIds: ['club-0-2', 'club-1-3', 'club-2-4'],
    },
  ]) {
    assert.equal(new Set(Array.from({ length: 2000 }, (_, i) => game.create(String(i), at).puzzleIds.join())).size, 64)
    const old = game.createLegacy('legacy-check', at, game.originalIds)
    assert.deepEqual(old.puzzleIds, game.originalIds)
    const saved = game.advance(old, game.event(game.puzzle(old.puzzleIds[0])), at + 1000)
    assert.equal(saved.version, 1)
    assert.deepEqual(game.restore(JSON.parse(JSON.stringify(saved)), at + 10000), saved)
    assert.notDeepEqual(game.create('legacy-check', at).puzzleIds, old.puzzleIds)

    const versionTwo = { ...game.create('legacy-check', at), version: 2 }
    delete versionTwo.startStage
    delete versionTwo.routeLength
    const savedVersionTwo = game.advance(versionTwo, game.event(game.puzzle(versionTwo.puzzleIds[0])), at + 1000)
    assert.equal(savedVersionTwo.version, 2)
    assert.deepEqual(game.restore(JSON.parse(JSON.stringify(savedVersionTwo)), at + 10000), savedVersionTwo)
  }
})
