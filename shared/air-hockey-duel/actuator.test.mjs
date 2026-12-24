import test from 'node:test'
import assert from 'node:assert/strict'

import { createDuelConfig } from './config.mjs'
import {
  createContactTarget,
  planSafeDetour,
  targetVelocityForWaypoint,
  timeToTarget,
} from './actuator.mjs'

function point(mallet, x, y) {
  return { mx: x, my: y, mvx: mallet.mvx ?? 0, mvy: mallet.mvy ?? 0, radius: mallet.radius ?? 28 }
}

function assertVelocityCaps(command, mallet, limits, dt) {
  assert.ok(Math.hypot(command.vx, command.vy) <= limits.maxSpeed + 1e-9)
  assert.ok(Math.hypot(command.vx - mallet.mvx, command.vy - mallet.mvy)
    <= limits.maxAcceleration * dt + 1e-9)
}

function assertSweptClearance(mallet, puck, waypoints, config) {
  const clearance = puck.radius + config.mallet.radius + config.mallet.safetyMargin
  const bounds = {
    xMin: config.table.xMin + config.mallet.radius,
    xMax: config.table.xMax - config.mallet.radius,
    yMin: Math.max(config.table.yMin, config.table.botHalf.yMin) + config.mallet.radius,
    yMax: Math.min(config.table.yMax, config.table.botHalf.yMax) - config.mallet.radius,
  }
  const path = [{ x: mallet.mx, y: mallet.my }, ...waypoints]

  for (let segment = 1; segment < path.length; segment += 1) {
    const from = path[segment - 1]
    const to = path[segment]
    for (let sample = 0; sample <= 200; sample += 1) {
      const t = sample / 200
      const x = from.x + (to.x - from.x) * t
      const y = from.y + (to.y - from.y) * t
      assert.ok(x >= bounds.xMin - 1e-8 && x <= bounds.xMax + 1e-8)
      assert.ok(y >= bounds.yMin - 1e-8 && y <= bounds.yMax + 1e-8)
      assert.ok(Math.hypot(x - puck.px, y - puck.py) >= clearance - 1e-6,
        `swept path enters puck clearance at (${x}, ${y})`)
    }
  }
}

test('timeToTarget handles zero distance, acceleration transition, and current velocity', () => {
  const limits = { maxSpeed: 10, maxAcceleration: 2 }
  assert.equal(timeToTarget({ mx: 2, my: 3, mvx: 0, mvy: 0 }, { x: 2, y: 3 }, limits), 0)
  // Starting at rest, 25 units is exactly the 0-to-10 speed transition distance.
  assert.equal(timeToTarget({ mx: 0, my: 0, mvx: 0, mvy: 0 }, { x: 25, y: 0 }, limits), 5)
  assert.equal(timeToTarget({ mx: 0, my: 0, mvx: 0, mvy: 0 }, { x: 30, y: 0 }, limits), 5.5)

  const movingToward = timeToTarget(
    { mx: 0, my: 0, mvx: 2, mvy: 0 },
    { x: 30, y: 0 },
    limits,
  )
  assert.equal(movingToward, 4.6)
  assert.ok(Number.isFinite(movingToward))
})

test('timeToTarget accounts for velocity projected away from a target behind the mallet', () => {
  const actual = timeToTarget(
    { mx: 0, my: 0, mvx: 2, mvy: 0 },
    { x: -10, y: 0 },
    { maxSpeed: 10, maxAcceleration: 4 },
  )
  const expected = (2 + Math.sqrt(84)) / 4
  assert.ok(Number.isFinite(actual))
  assert.ok(Math.abs(actual - expected) < 1e-12)
  assert.equal(timeToTarget(
    { mx: 0, my: 0, mvx: 0, mvy: 0 },
    { x: 10, y: 0 },
    { maxSpeed: 10, maxAcceleration: 0 },
  ), Infinity)
})

test('targetVelocityForWaypoint respects speed and per-tick acceleration caps from nonzero velocity', () => {
  const limits = { maxSpeed: 10, maxAcceleration: 6 }
  const dt = 0.1
  const moving = { mx: 0, my: 0, mvx: 3, mvy: 4 }
  const command = targetVelocityForWaypoint(moving, { x: 100, y: 0 }, limits, dt)
  assertVelocityCaps(command, moving, limits, dt)

  const alreadyAtSpeed = { mx: 0, my: 0, mvx: 10, mvy: 0 }
  const capped = targetVelocityForWaypoint(alreadyAtSpeed, { x: 100, y: 0 }, limits, dt)
  assertVelocityCaps(capped, alreadyAtSpeed, limits, dt)
})

test('contact target offsets by both radii and gap with forward follow-through', () => {
  const config = createDuelConfig()
  const target = createContactTarget(
    { px: 400, py: 500, radius: config.puck.radius },
    { x: 3, y: 4 },
    config,
  )
  const expectedOffset = config.puck.radius + config.mallet.radius + config.mallet.safetyMargin
  assert.ok(Math.abs(target.x - (400 - expectedOffset * 0.6)) < 1e-10)
  assert.ok(Math.abs(target.y - (500 - expectedOffset * 0.8)) < 1e-10)
  assert.ok(Math.hypot(target.followThrough.vx, target.followThrough.vy) > 0)
  assert.ok(target.followThrough.vx * 0.6 + target.followThrough.vy * 0.8 > 0)
})

test('follow-through remains forward after the contact waypoint is reached', () => {
  const mallet = { mx: 2, my: 0, mvx: 0, mvy: 0 }
  const limits = { maxSpeed: 100, maxAcceleration: 20 }
  const followThrough = { vx: 0, vy: 50 }
  const command = targetVelocityForWaypoint(mallet, { x: 0, y: 0 }, limits, 0.1, followThrough)
  assert.ok(command.vy > 0)
  assertVelocityCaps(command, mallet, limits, 0.1)
})

test('safe detours choose the available side and keep every swept segment clear', () => {
  const config = createDuelConfig()
  const cases = [
    { x: 55, expectedSide: 1 },
    { x: 845, expectedSide: -1 },
  ]

  for (const { x, expectedSide } of cases) {
    const mallet = point({}, x, 400)
    const puck = { px: x, py: 300, radius: config.puck.radius }
    const contactPoint = { x, y: 252 }
    const route = planSafeDetour(mallet, puck, contactPoint, config)
    assert.equal(route.safe, true)
    assert.ok(route.waypoints.length > 1)
    assert.ok(route.waypoints.some((waypoint) => (waypoint.x - puck.px) * expectedSide > 20))
    assert.deepEqual(route.waypoints.at(-1), contactPoint)
    assertSweptClearance(mallet, puck, route.waypoints, config)
  }
})

test('the ordinary same-side approach stays direct and swept-clear', () => {
  const config = createDuelConfig()
  const mallet = point({}, 450, 180)
  const puck = { px: 450, py: 300, radius: config.puck.radius }
  const contactPoint = { x: 450, y: 252 }
  const route = planSafeDetour(mallet, puck, contactPoint, config)
  assert.equal(route.safe, true)
  assert.deepEqual(route.waypoints, [contactPoint])
  assertSweptClearance(mallet, puck, route.waypoints, config)
})

test('returns unsafe when both detours leave the bot mallet bounds', () => {
  const config = createDuelConfig({
    table: {
      xMin: 0,
      xMax: 150,
      yMin: 0,
      yMax: 400,
      centerX: 75,
      centerY: 200,
      goalXMin: 35,
      goalXMax: 115,
      botHalf: { yMin: 0, yMax: 200 },
      playerHalf: { yMin: 200, yMax: 400 },
    },
  })
  const mallet = point({}, 75, 170)
  const puck = { px: 75, py: 100, radius: config.puck.radius }
  const route = planSafeDetour(mallet, puck, { x: 75, y: 52 }, config)
  assert.deepEqual(route, { waypoints: [], safe: false })
})
