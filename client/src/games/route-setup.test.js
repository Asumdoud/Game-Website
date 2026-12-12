import { test } from 'node:test'
import assert from 'node:assert/strict'

test('route setup exposes only remaining lengths and clamps after a later start tier', async () => {
  const setup = await import('./route-setup.mjs').catch(() => null)
  assert.ok(setup, 'route-setup.mjs should exist')
  assert.deepEqual(setup.routeLengthOptions(0), [1, 2, 3])
  assert.deepEqual(setup.routeLengthOptions(1), [1, 2])
  assert.deepEqual(setup.routeLengthOptions(2), [1])
  assert.deepEqual(
    setup.updateRouteSettings({ startStage: 0, routeLength: 3 }, { startStage: 1 }),
    { startStage: 1, routeLength: 2 },
  )
})
