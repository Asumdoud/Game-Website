import { test } from 'node:test'
import assert from 'node:assert/strict'

test('legacy Tile Fit and Block Blast use separate best-score records', async () => {
  const storage = await import('./tile-fit-storage.mjs').catch(() => null)
  const keyForRun = storage?.tileBestStorageKey
  assert.equal(typeof keyForRun, 'function')
  assert.equal(keyForRun({ version: 1 }), 'afterhours-tile-fit-best-v1')
  assert.equal(keyForRun({ version: 2 }), 'afterhours-block-blast-best-v1')
})

test('updating one ruleset best score preserves the other record and never lowers the selected best', async () => {
  const storage = await import('./tile-fit-storage.mjs').catch(() => null)
  const updateBest = storage?.updateTileBestScores
  assert.equal(typeof updateBest, 'function')
  if (typeof updateBest !== 'function') return
  const existing = { legacy: 500, blockBlast: 900 }
  assert.deepEqual(updateBest(existing, { version: 1, score: 800 }), { legacy: 800, blockBlast: 900 })
  assert.deepEqual(updateBest(existing, { version: 2, score: 400 }), { legacy: 500, blockBlast: 900 })
  assert.deepEqual(existing, { legacy: 500, blockBlast: 900 })
})
