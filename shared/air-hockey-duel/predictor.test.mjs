import test from 'node:test'
import assert from 'node:assert/strict'

import { createDuelConfig } from './config.mjs'
import { dragTravelTime, predictGoalArrivals, predictLineCrossings } from './predictor.mjs'

function config(overrides = {}) {
  return createDuelConfig({
    ...overrides,
    predictor: { horizon: 5, maxEvents: 64, ...overrides.predictor },
    puck: { drag: 0, wallRestitution: 1, ...overrides.puck },
  })
}

function puck(px, py, pvx, pvy, radius = 12) {
  return { px, py, pvx, pvy, radius }
}

test('dragTravelTime inverts proportional drag and has a zero-drag limit', () => {
  assert.equal(dragTravelTime(120, 240, 0), 0.5)
  const speed = 300
  const drag = 0.2
  const expected = 0.7
  const distance = speed / drag * (1 - Math.exp(-drag * expected))
  assert.ok(Math.abs(dragTravelTime(distance, speed, drag) - expected) < 1e-12)
  assert.equal(dragTravelTime(1, 0, drag), null)
  assert.equal(dragTravelTime(speed / drag, speed, drag), null)
})

test('predicts a direct zero-drag crossing with exact position, time and velocity', () => {
  const result = predictLineCrossings(puck(100, 200, 50, 100), { axis: 'y', value: 500 }, config())
  assert.equal(result.overflow, false)
  assert.equal(result.crossings.length, 1)
  assert.equal(result.crossings[0].x, 250)
  assert.equal(result.crossings[0].y, 500)
  assert.ok(Math.abs(result.crossings[0].tHit - 3) < 1e-12)
  assert.deepEqual(result.crossings[0].incomingVelocity, { vx: 50, vy: 100 })
  assert.equal(result.crossings[0].bounceCount, 0)
})

test('predicts one and multiple side-wall banks analytically', () => {
  const duelConfig = config({ predictor: { horizon: 6, maxEvents: 96 } })
  const oneBank = predictLineCrossings(
    puck(100, 200, -240, 120),
    { axis: 'y', value: 500 },
    duelConfig,
  )
  assert.equal(oneBank.overflow, false)
  assert.equal(oneBank.crossings.length, 1)
  assert.ok(Math.abs(oneBank.crossings[0].tHit - 2.5) < 1e-12)
  assert.ok(Math.abs(oneBank.crossings[0].x - 524) < 1e-12)
  assert.deepEqual(oneBank.crossings[0].incomingVelocity, { vx: 240, vy: 120 })
  assert.equal(oneBank.crossings[0].bounceCount, 1)

  const multipleBanks = predictLineCrossings(
    puck(100, 200, -240, 120),
    { axis: 'y', value: 800 },
    duelConfig,
  )
  assert.equal(multipleBanks.overflow, false)
  assert.equal(multipleBanks.crossings.length, 1)
  assert.ok(Math.abs(multipleBanks.crossings[0].tHit - 5) < 1e-12)
  assert.ok(Math.abs(multipleBanks.crossings[0].x - 652) < 1e-12)
  assert.deepEqual(multipleBanks.crossings[0].incomingVelocity, { vx: -240, vy: 120 })
  assert.equal(multipleBanks.crossings[0].bounceCount, 2)
})

test('x-line crossings account for a closed end-wall reflection', () => {
  const duelConfig = config()
  const initial = puck(100, 1180, 1000, 100)
  const line = { axis: 'x', value: 500 }
  const result = predictLineCrossings(
    initial,
    line,
    duelConfig,
  )
  const reference = referenceCrossing(initial, line, duelConfig)
  assert.equal(result.overflow, false)
  assert.ok(result.crossings.length >= 1)
  assert.ok(Math.abs(result.crossings[0].tHit - 0.4) < 1e-12)
  assert.equal(result.crossings[0].x, 500)
  assert.ok(Math.abs(result.crossings[0].y - 1156) < 1e-12)
  assert.deepEqual(result.crossings[0].incomingVelocity, { vx: 1000, vy: -100 })
  assert.equal(result.crossings[0].bounceCount, 1)
  assertReferenceMatch(result.crossings[0], reference, 'closed end-wall repro')
})

test('applies wall restitution only to incoming normal velocity', () => {
  const duelConfig = config({ puck: { drag: 0, wallRestitution: 0.5 } })
  const result = predictLineCrossings(
    puck(100, 200, -100, 100),
    { axis: 'y', value: 300 },
    duelConfig,
  )
  assert.equal(result.overflow, false)
  assert.equal(result.crossings.length, 1)
  assert.equal(result.crossings[0].bounceCount, 1)
  assert.ok(Math.abs(result.crossings[0].x - 18) < 1e-12)
  assert.deepEqual(result.crossings[0].incomingVelocity, { vx: 50, vy: 100 })
})

test('compensates crossing time and incoming speed for proportional drag', () => {
  const duelConfig = config({
    predictor: { horizon: 2, maxEvents: 64 },
    puck: { drag: 0.2 },
  })
  const result = predictLineCrossings(
    puck(400, 200, 0, 200),
    { axis: 'y', value: 300 },
    duelConfig,
  )
  assert.equal(result.overflow, false)
  assert.equal(result.crossings.length, 1)
  assert.ok(Math.abs(result.crossings[0].tHit - (-Math.log(0.9) / 0.2)) < 1e-12)
  assert.equal(result.crossings[0].x, 400)
  assert.ok(Math.abs(result.crossings[0].incomingVelocity.vy - 180) < 1e-12)
})

test('returns no crossing for zero speed, unreachable drag distance, or an out-of-bounds line', () => {
  const duelConfig = config({ predictor: { horizon: 100, maxEvents: 2048 }, puck: { drag: 1 } })
  assert.deepEqual(
    predictLineCrossings(puck(400, 200, 0, 0), { axis: 'y', value: 300 }, duelConfig),
    { crossings: [], overflow: false },
  )
  assert.deepEqual(
    predictLineCrossings(puck(400, 200, 0, 100), { axis: 'y', value: 300 }, duelConfig),
    { crossings: [], overflow: false },
  )
  assert.deepEqual(
    predictLineCrossings(puck(400, 200, 0, 100), { axis: 'y', value: -1 }, duelConfig),
    { crossings: [], overflow: false },
  )
})

test('predicts only radius-clear goal openings, not closed end-wall contacts', () => {
  const duelConfig = config({ predictor: { horizon: 2, maxEvents: 64 } })
  const open = predictGoalArrivals(puck(450, 100, 0, -100), duelConfig, 'top')
  assert.equal(open.overflow, false)
  assert.equal(open.arrivals.length, 1)
  assert.equal(open.arrivals[0].y, duelConfig.table.yMin)
  const closed = predictGoalArrivals(puck(100, 100, 0, -100), duelConfig, 'top')
  assert.deepEqual(closed, { arrivals: [], overflow: false })
})

test('goal arrivals use the score plane and reject a puck that exits the opening before it', () => {
  const duelConfig = config({ predictor: { horizon: 2, maxEvents: 64 } })
  const closedAtScorePlane = predictGoalArrivals(puck(571, 20, 20, -100), duelConfig, 'top')
  assert.deepEqual(closedAtScorePlane, { arrivals: [], overflow: false })

  const edgeOfOpening = predictGoalArrivals(puck(571, 20, 10, -100), duelConfig, 'top')
  assert.equal(edgeOfOpening.overflow, false)
  assert.equal(edgeOfOpening.arrivals.length, 1)
  assert.equal(edgeOfOpening.arrivals[0].y, duelConfig.table.yMin)
  assert.equal(edgeOfOpening.arrivals[0].x, duelConfig.table.goalXMax - 12)
})

test('reports overflow when the configured event budget is insufficient', () => {
  const duelConfig = config({ predictor: { horizon: 2, maxEvents: 1 } })
  const result = predictLineCrossings(
    puck(100, 200, 1000, 100),
    { axis: 'y', value: 1000 },
    duelConfig,
  )
  assert.equal(result.overflow, true)
  assert.deepEqual(result.crossings, [])
})

test('derives the conservative event budget from maximum speed, horizon and table spans', () => {
  // At maxSpeed * horizon = 3,600 units, x walls bound to 6 events, y ends
  // to 5 entries plus at most 5 score-plane events: 16 physical events plus
  // at most 17 line crossings yields a derived budget of 33.
  const insufficient = config({ predictor: { horizon: 2, maxEvents: 32 } })
  const sufficient = config({ predictor: { horizon: 2, maxEvents: 33 } })
  const line = { axis: 'y', value: 500 }
  const initial = puck(100, 200, 100, 100)
  assert.equal(predictLineCrossings(initial, line, insufficient).overflow, true)
  assert.equal(predictLineCrossings(initial, line, sufficient).overflow, false)
})

function seededRandom(seed) {
  let value = seed >>> 0
  return () => {
    value = (1664525 * value + 1013904223) >>> 0
    return value / 0x100000000
  }
}

function referenceTravelTime(distance, speed, drag) {
  if (distance <= 0) return 0
  if (speed <= 0) return null
  if (drag === 0) return distance / speed
  const ratio = drag * distance / speed
  return ratio >= 1 ? null : -Math.log1p(-ratio) / drag
}

function referenceAdvance(state, duration, drag) {
  const speed = Math.hypot(state.vx, state.vy)
  if (drag === 0) return { x: state.x + state.vx * duration, y: state.y + state.vy * duration, vx: state.vx, vy: state.vy }
  const distance = speed * -Math.expm1(-drag * duration) / drag
  const decay = Math.exp(-drag * duration)
  return {
    x: state.x + state.vx / speed * distance,
    y: state.y + state.vy / speed * distance,
    vx: state.vx * decay,
    vy: state.vy * decay,
  }
}

// Test-only high-resolution integration; production prediction never steps time.
function referenceCrossing(initial, line, duelConfig, dt = 1 / 24000) {
  const bounds = duelConfig.table.puckCenterBounds
  const { drag, wallRestitution } = duelConfig.puck
  let state = { x: initial.px, y: initial.py, vx: initial.pvx, vy: initial.pvy }
  let elapsed = 0
  let bounceCount = 0
  const horizon = duelConfig.predictor.horizon

  while (elapsed < horizon) {
    const remaining = Math.min(dt, horizon - elapsed)
    const speed = Math.hypot(state.vx, state.vy)
    if (speed === 0) return null
    const unitX = state.vx / speed
    const unitY = state.vy / speed
    const axisVelocity = line.axis === 'x' ? unitX : unitY
    const axisPosition = line.axis === 'x' ? state.x : state.y
    const delta = line.value - axisPosition
    const lineDistance = axisVelocity !== 0 && delta * axisVelocity > 0
      ? Math.abs(delta / axisVelocity)
      : Infinity
    const lineTime = Number.isFinite(lineDistance)
      ? referenceTravelTime(lineDistance, speed, drag)
      : null
    const wallX = state.vx > 0 ? bounds.xMax : bounds.xMin
    const xWallDistance = state.vx === 0 ? Infinity : (wallX - state.x) / unitX
    const xWallTime = Number.isFinite(xWallDistance)
      ? referenceTravelTime(Math.max(0, xWallDistance), speed, drag)
      : null
    const wallY = state.vy > 0 ? bounds.yMax : bounds.yMin
    const yWallDistance = state.vy === 0 ? Infinity : (wallY - state.y) / unitY
    const yWallTime = Number.isFinite(yWallDistance)
      ? referenceTravelTime(Math.max(0, yWallDistance), speed, drag)
      : null

    if (lineTime !== null && lineTime <= remaining
      && (xWallTime === null || lineTime <= xWallTime)
      && (yWallTime === null || lineTime <= yWallTime)) {
      const hit = referenceAdvance(state, lineTime, drag)
      return {
        x: line.axis === 'x' ? line.value : hit.x,
        y: line.axis === 'y' ? line.value : hit.y,
        tHit: elapsed + lineTime,
        incomingVelocity: { vx: hit.vx, vy: hit.vy },
        bounceCount,
      }
    }
    const wallTimes = [xWallTime, yWallTime].filter((time) => time !== null)
    const wallTime = wallTimes.length > 0 ? Math.min(...wallTimes) : null
    if (wallTime !== null && wallTime <= remaining) {
      state = referenceAdvance(state, wallTime, drag)
      const hitXWall = xWallTime !== null && Math.abs(xWallTime - wallTime) <= 1e-12
      const hitYWall = yWallTime !== null && Math.abs(yWallTime - wallTime) <= 1e-12
      if (hitXWall) {
        state.x = wallX
        state.vx = -state.vx * wallRestitution
      }
      if (hitYWall) {
        state.y = wallY
        state.vy = -state.vy * wallRestitution
      }
      elapsed += wallTime
      bounceCount += Number(hitXWall) + Number(hitYWall)
    } else {
      state = referenceAdvance(state, remaining, drag)
      elapsed += remaining
    }
  }
  return null
}

function assertReferenceMatch(actual, reference, label) {
  assert.ok(reference, `${label}: reference crossing exists`)
  assert.ok(Math.abs(actual.tHit - reference.tHit) <= 2e-4, `${label}: time tolerance 2e-4 s`)
  assert.ok(Math.abs(actual.x - reference.x) <= 0.25, `${label}: x tolerance 0.25`)
  assert.ok(Math.abs(actual.y - reference.y) <= 0.25, `${label}: y tolerance 0.25`)
  assert.ok(Math.abs(actual.incomingVelocity.vx - reference.incomingVelocity.vx) <= 0.5,
    `${label}: vx tolerance 0.5`)
  assert.ok(Math.abs(actual.incomingVelocity.vy - reference.incomingVelocity.vy) <= 0.5,
    `${label}: vy tolerance 0.5`)
  assert.equal(actual.bounceCount, reference.bounceCount, `${label}: bounce count`)
}

test('matches seeded near-boundary and closed end-wall crossings against reference', () => {
  const random = seededRandom(0x7e4d2a91)
  const table = config().table
  const bounds = table.puckCenterBounds
  const edgeOffsets = [1e-12, 1e-9, 1e-6]

  for (let index = 0; index < 12; index += 1) {
    const edge = index % 4
    const offset = edgeOffsets[Math.floor(index / 4)]
    const drag = random() * 0.05
    const wallRestitution = 0.78 + random() * 0.22
    const duelConfig = config({
      predictor: { horizon: 1, maxEvents: 64 },
      puck: { drag, wallRestitution },
    })
    let initial
    let line
    let edgeName

    if (edge === 0 || edge === 1) {
      const atMin = edge === 0
      initial = puck(
        atMin ? bounds.xMin + offset : bounds.xMax - offset,
        table.centerY + (random() - 0.5) * 100,
        (atMin ? -1 : 1) * (600 + random() * 350),
        (random() < 0.5 ? -1 : 1) * (20 + random() * 80),
      )
      line = { axis: 'x', value: atMin
        ? bounds.xMin + 100 + random() * 100
        : bounds.xMax - 100 - random() * 100 }
      edgeName = atMin ? 'x-min side wall' : 'x-max side wall'
    } else {
      const atTop = edge === 2
      // Keep the puck well outside the radius-clear goal mouth so the end is closed.
      const px = bounds.xMin + 80 + random() * 50
      initial = puck(
        px,
        atTop ? bounds.yMin + offset : bounds.yMax - offset,
        350 + random() * 300,
        (atTop ? -1 : 1) * (550 + random() * 350),
      )
      line = { axis: 'x', value: px + 100 + random() * 100 }
      edgeName = atTop ? 'top end wall' : 'bottom end wall'
    }

    const predicted = predictLineCrossings(initial, line, duelConfig)
    const reference = referenceCrossing(initial, line, duelConfig)
    const label = `seeded scenario ${index} (${edgeName}, offset ${offset})`
    assert.equal(predicted.overflow, false, `${label}: bounded prediction`)
    assert.ok(predicted.crossings.length > 0, `${label}: analytic crossing exists`)
    assertReferenceMatch(predicted.crossings[0], reference, label)
  }
})

test('matches a deterministic seeded high-resolution reference within explicit tolerances', () => {
  const random = seededRandom(0x4a1c0ffee)
  for (let index = 0; index < 12; index += 1) {
    const drag = random() * 0.06
    const restitution = 0.72 + random() * 0.28
    const duelConfig = config({
      predictor: { horizon: 4, maxEvents: 64 },
      puck: { drag, wallRestitution: restitution },
    })
    const direction = random() < 0.5 ? -1 : 1
    const startY = 400 + random() * 300
    const targetY = startY + direction * (80 + random() * 260)
    const initial = puck(
      50 + random() * 800,
      startY,
      (random() < 0.5 ? -1 : 1) * (100 + random() * 1000),
      direction * (100 + random() * 600),
    )
    const line = { axis: 'y', value: targetY }
    const predicted = predictLineCrossings(initial, line, duelConfig)
    const reference = referenceCrossing(initial, line, duelConfig)
    assert.equal(predicted.overflow, false, `scenario ${index}`)
    assert.equal(predicted.crossings.length > 0, Boolean(reference), `scenario ${index}`)
    if (!reference) continue
    const actual = predicted.crossings[0]
    assert.ok(Math.abs(actual.tHit - reference.tHit) <= 2e-4, `time scenario ${index}`)
    assert.ok(Math.abs(actual.x - reference.x) <= 0.25, `x scenario ${index}`)
    assert.ok(Math.abs(actual.y - reference.y) <= 0.25, `y scenario ${index}`)
    assert.ok(Math.abs(actual.incomingVelocity.vx - reference.incomingVelocity.vx) <= 0.5, `vx scenario ${index}`)
    assert.ok(Math.abs(actual.incomingVelocity.vy - reference.incomingVelocity.vy) <= 0.5, `vy scenario ${index}`)
    assert.equal(actual.bounceCount, reference.bounceCount, `banks scenario ${index}`)
  }
})
