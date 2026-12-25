import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAirRun, advanceAir, restoreAirRun, airPuzzle } from '../shared/air-rules.mjs'
import { createTrafficRun, advanceTraffic, restoreTrafficRun, trafficPuzzle, initialTrafficBoard } from '../shared/traffic-rules.mjs'
test('new route hashes reach all 64 tier combinations while version-one saves retain their exact original puzzles', () => {
  const at = 1794430000000
  for (const game of [
    {
      create: createAirRun,
      createLegacy: (seed, now) => createAirRun(seed, now, 1),
      restore: restoreAirRun,
      advance: advanceAir,
      puzzle: airPuzzle,
      event: (p) => ({ type: 'air-move', direction: p.solution[0] }),
      originalIds: ['ice-0-2', 'ice-1-3', 'ice-2-4'],
    },
    {
      create: createTrafficRun,
      createLegacy: (seed, now, originalIds) => {
        const run = createTrafficRun(seed, now, 6)
        return {
          ...run,
          version: 1,
          puzzleIds: originalIds,
          board: initialTrafficBoard(trafficPuzzle(originalIds[0], 6)),
        }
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
  }
})

test('routes without pause fields are not considered paused', async () => {
  const { routePaused } = await import('../shared/staged-run.mjs')
  assert.equal(typeof routePaused, 'function')
  assert.equal(routePaused({ startedAt: 100 }), false)
  assert.equal(routePaused({ pausedAt: null }), false)
  assert.equal(routePaused({ pausedAt: 150 }), true)
})
