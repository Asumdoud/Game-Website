import assert from 'node:assert/strict'
import test from 'node:test'
import { routeOptionsAction, routeProgressLabel } from './multiplayer-route.mjs'

test('multiplayer progress labels show original tier and selected route position', () => {
  const run = { startStage: 1, routeLength: 2, puzzleIds: ['tier-two', 'tier-three'], stage: 0 }

  assert.equal(routeProgressLabel(run), 'Tier 2 / 3 · Route 1 / 2')
  assert.equal(routeProgressLabel({ ...run, stage: 1 }), 'Tier 3 / 3 · Route 2 / 2')
})

test('multiplayer progress labels preserve default full-route values for legacy runs', () => {
  assert.equal(routeProgressLabel({ puzzleIds: ['one', 'two', 'three'], stage: 2 }), 'Tier 3 / 3 · Route 3 / 3')
})

test('game option actions carry a complete route pair in the existing event shape', () => {
  const routeOptions = { startStage: 1, routeLength: 2 }

  assert.deepEqual(routeOptionsAction('air-options', routeOptions, { mode: 'cooperative' }), {
    type: 'air-options',
    mode: 'cooperative',
    routeOptions: { startStage: 1, routeLength: 2 },
  })
  assert.deepEqual(routeOptionsAction('coin-options', routeOptions, { mode: 'competitive' }), {
    type: 'coin-options',
    mode: 'competitive',
    routeOptions: { startStage: 1, routeLength: 2 },
  })
  assert.deepEqual(routeOptionsAction('traffic-options', routeOptions), {
    type: 'traffic-options',
    routeOptions: { startStage: 1, routeLength: 2 },
  })
})
