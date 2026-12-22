import test from 'node:test'
import assert from 'node:assert/strict'

import { createDuelConfig } from './config.mjs'
import { chooseBotCommand, createBotMemory } from './controller.mjs'
import { createInitialState, startMatch } from './state.mjs'
import { createVelocityFilter, updateVelocityFilter } from './smoother.mjs'

const bounds = { xMin: 12, xMax: 888, yMin: 12, yMax: 1188 }

function filter(alpha = 0.5, spinAlpha = 0.5) {
  return createVelocityFilter({ alpha, spinAlpha })
}

function makeSeededNoise(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return (state / 0x1_0000_0000 - 0.5) * 4
  }
}

test('velocity and spin use their configured EMA coefficients', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: 400, py: 200, pvx: 100, pvy: -50, spin: 8 },
    bounds,
  )
  assert.deepEqual(first.velocity, { vx: 50, vy: -25 })
  assert.equal(first.spin, 4)

  const second = updateVelocityFilter(
    first.filter,
    { px: 410, py: 195, pvx: 200, pvy: 50, spin: 12 },
    bounds,
  )
  assert.deepEqual(second.velocity, { vx: 125, vy: 12.5 })
  assert.equal(second.spin, 8)
})

test('updates preserve their filter, observation, and bounds inputs', () => {
  const initialFilter = filter()
  const observation = { px: 400, py: 200, pvx: 100, pvy: -50, spin: 8 }
  const inputBounds = { ...bounds }
  const originalFilter = structuredClone(initialFilter)
  const originalObservation = structuredClone(observation)
  const originalBounds = structuredClone(inputBounds)

  const result = updateVelocityFilter(initialFilter, observation, inputBounds)

  assert.deepEqual(initialFilter, originalFilter)
  assert.deepEqual(observation, originalObservation)
  assert.deepEqual(inputBounds, originalBounds)
  assert.deepEqual(result.filter.previousPosition, { px: 400, py: 200 })
})

test('injected seeded observation noise replays deterministically without mutating input', () => {
  const observations = [
    { px: 400, py: 200, pvx: 100, pvy: -50, spin: 8 },
    { px: 402, py: 198, pvx: 120, pvy: -20, spin: 12 },
  ]
  const original = structuredClone(observations)
  const replay = () => {
    let current = filter(0.4, 0.25)
    const results = []
    const noiseSource = makeSeededNoise(734)
    for (const observation of observations) {
      const result = updateVelocityFilter(current, observation, bounds, {
        noisy: true,
        noiseSource,
        bounceEpsilon: 1,
      })
      current = result.filter
      results.push({ velocity: result.velocity, spin: result.spin })
    }
    return results
  }

  assert.deepEqual(replay(), replay())
  assert.notDeepEqual(replay()[0], {
    velocity: { vx: 40, vy: -20 },
    spin: 2,
  })
  assert.deepEqual(observations, original)
})

test('x-wall reversal resets vx immediately and the next estimate has no stale sign', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: 400, py: 500, pvx: 100, pvy: 20, spin: 6 },
    bounds,
    { bounceEpsilon: 1 },
  )
  const bounced = updateVelocityFilter(
    first.filter,
    { px: bounds.xMax - 0.5, py: 500, pvx: -100, pvy: 40, spin: 10 },
    bounds,
    { bounceEpsilon: 1 },
  )
  assert.deepEqual(bounced.bounce, { x: true, y: false })
  assert.equal(bounced.velocity.vx, -100)
  assert.equal(bounced.velocity.vy, 25)
  assert.equal(bounced.spin, 6.5)

  const afterBounce = updateVelocityFilter(
    bounced.filter,
    { px: bounds.xMax - 2, py: 500, pvx: -80, pvy: 40, spin: 10 },
    bounds,
    { bounceEpsilon: 1 },
  )
  assert.deepEqual(afterBounce.bounce, { x: false, y: false })
  assert.equal(afterBounce.velocity.vx, -90)
})

test('a zero normal velocity preserves the history needed for an immediate wall reset', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: 400, py: 500, pvx: 100, pvy: 20, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )
  const stoppedNearWall = updateVelocityFilter(
    first.filter,
    { px: bounds.xMax - 0.5, py: 500, pvx: 0, pvy: 20, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )
  assert.equal(stoppedNearWall.filter.previousNormalSigns.x, 1)

  const bounced = updateVelocityFilter(
    stoppedNearWall.filter,
    { px: bounds.xMax, py: 500, pvx: -100, pvy: 20, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )
  assert.deepEqual(bounced.bounce, { x: true, y: false })
  assert.equal(bounced.velocity.vx, -100)
})

test('preserved zero-sample history does not reset velocity away from a wall', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: 400, py: 500, pvx: 100, pvy: 20, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )
  const stopped = updateVelocityFilter(
    first.filter,
    { px: 410, py: 500, pvx: 0, pvy: 20, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )
  const reversedAwayFromWall = updateVelocityFilter(
    stopped.filter,
    { px: 420, py: 500, pvx: -100, pvy: 20, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )

  assert.deepEqual(reversedAwayFromWall.bounce, { x: false, y: false })
  assert.equal(reversedAwayFromWall.velocity.vx, -37.5)
})

test('the default epsilon preserves ordinary center EMA and valid near-wall reversal detection', () => {
  const config = createDuelConfig()
  const configBounds = config.table.puckCenterBounds
  assert.throws(() => updateVelocityFilter(
    filter(),
    { px: config.table.centerX, py: config.table.centerY, pvx: 100, pvy: 0, spin: 0 },
    configBounds,
    { bounceEpsilon: 500 },
  ), /bounceEpsilon.*half/i)

  const first = updateVelocityFilter(
    filter(),
    {
      px: config.table.centerX,
      py: config.table.centerY,
      pvx: 100,
      pvy: 0,
      spin: 0,
    },
    configBounds,
    { bounceEpsilon: config.smoother.bounceEpsilon },
  )

  const reversedAtCenter = updateVelocityFilter(
    first.filter,
    {
      px: config.table.centerX,
      py: config.table.centerY,
      pvx: -100,
      pvy: 0,
      spin: 0,
    },
    configBounds,
    { bounceEpsilon: config.smoother.bounceEpsilon },
  )
  assert.deepEqual(reversedAtCenter.bounce, { x: false, y: false })
  assert.equal(reversedAtCenter.velocity.vx, -25)

  const reversedNearRightWall = updateVelocityFilter(
    first.filter,
    {
      px: configBounds.xMax - 0.5,
      py: config.table.centerY,
      pvx: -100,
      pvy: 0,
      spin: 0,
    },
    configBounds,
    { bounceEpsilon: config.smoother.bounceEpsilon },
  )
  assert.deepEqual(reversedNearRightWall.bounce, { x: true, y: false })
  assert.equal(reversedNearRightWall.velocity.vx, -100)
})

test('a fast wall bounce is detected from the previous sample near the wall', () => {
  const config = createDuelConfig()
  const configBounds = config.table.puckCenterBounds
  const first = updateVelocityFilter(
    filter(),
    { px: configBounds.xMax - 0.1, py: config.table.centerY, pvx: 1800, pvy: 0, spin: 0 },
    configBounds,
    { bounceEpsilon: config.smoother.bounceEpsilon },
  )
  const bounced = updateVelocityFilter(
    first.filter,
    { px: 876.75, py: config.table.centerY, pvx: -1800, pvy: 0, spin: 0 },
    configBounds,
    { bounceEpsilon: config.smoother.bounceEpsilon },
  )

  assert.deepEqual(bounced.bounce, { x: true, y: false })
  assert.equal(bounced.velocity.vx, -1800)
})

test('y-wall reversal resets vy immediately', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: 400, py: 500, pvx: 20, pvy: -80, spin: 4 },
    bounds,
    { bounceEpsilon: 1 },
  )
  const bounced = updateVelocityFilter(
    first.filter,
    { px: 400, py: bounds.yMin + 0.5, pvx: 40, pvy: 60, spin: 8 },
    bounds,
    { bounceEpsilon: 1 },
  )
  assert.deepEqual(bounced.bounce, { x: false, y: true })
  assert.equal(bounced.velocity.vy, 60)
  assert.equal(bounced.velocity.vx, 25)
})

test('a corner reversal resets both normal components while spin keeps blending', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: 400, py: 500, pvx: 100, pvy: -100, spin: 8 },
    bounds,
    { bounceEpsilon: 1 },
  )
  const bounced = updateVelocityFilter(
    first.filter,
    {
      px: bounds.xMax - 0.25,
      py: bounds.yMin + 0.25,
      pvx: -120,
      pvy: 140,
      spin: 16,
    },
    bounds,
    { bounceEpsilon: 1 },
  )
  assert.deepEqual(bounced.bounce, { x: true, y: true })
  assert.deepEqual(bounced.velocity, { vx: -120, vy: 140 })
  assert.equal(bounced.spin, 10)
})

test('an away-from-wall velocity reversal remains an ordinary EMA update', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: 400, py: 500, pvx: 80, pvy: 0, spin: 0 },
    bounds,
    { bounceEpsilon: 2 },
  )
  const reversed = updateVelocityFilter(
    first.filter,
    { px: 410, py: 500, pvx: -80, pvy: 0, spin: 0 },
    bounds,
    { bounceEpsilon: 2 },
  )
  assert.deepEqual(reversed.bounce, { x: false, y: false })
  assert.equal(reversed.velocity.vx, -20)
})

test('a reversal at a wall is not reset unless its normal direction matches that wall', () => {
  const first = updateVelocityFilter(
    filter(),
    { px: bounds.xMax - 0.5, py: 500, pvx: -100, pvy: 0, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )
  const reversed = updateVelocityFilter(
    first.filter,
    { px: bounds.xMax - 0.5, py: 500, pvx: 100, pvy: 0, spin: 0 },
    bounds,
    { bounceEpsilon: 1 },
  )

  assert.deepEqual(reversed.bounce, { x: false, y: false })
  assert.equal(reversed.velocity.vx, 25)
})

test('HOME memory owns one config-based filter update per command without changing the guard contract', () => {
  const config = createDuelConfig()
  const state = startMatch(createInitialState(config, 43))
  state.puck = { ...state.puck, px: config.table.centerX, py: config.table.centerY, pvx: 120, pvy: -60, spin: 8 }
  const memory = createBotMemory(config)

  assert.equal(memory.smoother.alpha, config.smoother.alpha)
  assert.equal(memory.smoother.spinAlpha, config.smoother.spinAlpha)
  const decision = chooseBotCommand(state, memory, config)

  assert.deepEqual(Object.keys(decision).sort(), ['command', 'diagnostics', 'memory'])
  assert.equal(decision.diagnostics.strategy, 'HOME')
  assert.equal(decision.diagnostics.reason, 'guard crease')
  assert.equal(decision.memory.stateTicks, 1)
  assert.notEqual(decision.memory.smoother, memory.smoother)
  assert.equal(decision.memory.smoother.velocity.vx, 120 * config.smoother.alpha)
  assert.equal(decision.memory.smoother.velocity.vy, -60 * config.smoother.alpha)
  assert.equal(decision.memory.smoother.spin, 8 * config.smoother.spinAlpha)
})
