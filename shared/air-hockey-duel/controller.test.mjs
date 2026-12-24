import test from 'node:test'
import assert from 'node:assert/strict'

import { createDuelConfig } from './config.mjs'
import { resolveDifficultyProfile } from './difficulty.mjs'
import { createInitialState, startMatch } from './state.mjs'
import { chooseBotCommand, createBotMemory, homeGuardPoint } from './controller.mjs'
import { stepSimulation } from './physics.mjs'

function makeScenario({ config: overrides = {}, puck = {}, bot = {}, player = {} } = {}) {
  const config = createDuelConfig(overrides)
  const initial = startMatch(createInitialState(config, 41))
  return {
    config,
    state: {
      ...initial,
      puck: { ...initial.puck, ...puck },
      bot: { ...initial.bot, ...bot },
      player: { ...initial.player, ...player },
    },
  }
}

function memoryIn(config, strategy = 'HOME', stateTicks = 8) {
  return { ...createBotMemory(config), strategy, stateTicks }
}

function assertCommandCaps(decision, state, config) {
  assert.ok(Number.isFinite(decision.command.vx))
  assert.ok(Number.isFinite(decision.command.vy))
  assert.ok(Math.hypot(decision.command.vx, decision.command.vy) <= config.mallet.maxSpeed + 1e-9)
  assert.ok(Math.hypot(
    decision.command.vx - state.bot.mvx,
    decision.command.vy - state.bot.mvy,
  ) <= config.mallet.maxAcceleration * config.fixedDt + 1e-9)
}

function distanceToSegment(point, start, end) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y)
  const progress = Math.max(0, Math.min(1,
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (start.x + progress * dx), point.y - (start.y + progress * dy))
}

function relativeSegmentClearance(botStart, puckStart, botEnd, puckEnd) {
  return distanceToSegment(
    { x: 0, y: 0 },
    { x: botStart.x - puckStart.x, y: botStart.y - puckStart.y },
    { x: botEnd.x - puckEnd.x, y: botEnd.y - puckEnd.y },
  )
}

test('controller config provides the validated documented hysteresis defaults', () => {
  const { controller } = createDuelConfig()
  assert.deepEqual({
    interceptEnterSpeed: controller.interceptEnterSpeed,
    interceptExitSpeed: controller.interceptExitSpeed,
    clearEnterSpeed: controller.clearEnterSpeed,
    clearExitSpeed: controller.clearExitSpeed,
    attackEnterMargin: controller.attackEnterMargin,
    attackExitMargin: controller.attackExitMargin,
    stateHoldTicks: controller.stateHoldTicks,
  }, {
    interceptEnterSpeed: 780,
    interceptExitSpeed: 620,
    clearEnterSpeed: 180,
    clearExitSpeed: 280,
    attackEnterMargin: 30,
    attackExitMargin: 12,
    stateHoldTicks: 8,
  })
})

test('controller config rejects invalid threshold ordering and range values', () => {
  assert.throws(() => createDuelConfig({ controller: { clearExitSpeed: 620 } }), /controller/)
  assert.throws(() => createDuelConfig({ controller: { clearEnterSpeed: -1 } }), /controller/)
  assert.throws(() => createDuelConfig({ controller: { interceptEnterSpeed: 1801 } }), /controller/)
  assert.throws(() => createDuelConfig({ controller: { attackEnterMargin: 600 } }), /controller/)
  assert.throws(() => createDuelConfig({ controller: { attackExitMargin: 600 } }), /controller/)
})

test('HOME guard projects the puck-to-own-goal line onto a bounded crease point', () => {
  const config = createDuelConfig()
  const state = startMatch(createInitialState(config, 13))
  const puck = { ...state.puck, px: config.table.centerX + 120, py: config.table.centerY + 180 }
  const target = homeGuardPoint(puck, config)
  const creaseY = config.table.botHalf.yMax - config.controller.creaseDepth
  assert.ok(Number.isFinite(target.x) && Number.isFinite(target.y))
  assert.equal(target.y, creaseY)
  const projection = (creaseY - puck.py) / (config.table.yMin - puck.py)
  const expectedX = puck.px + (config.table.centerX - puck.px) * projection
  assert.ok(Math.abs(target.x - expectedX) < 1e-9)
  assert.ok(target.x >= config.table.xMin + config.mallet.radius)
  assert.ok(target.x <= config.table.xMax - config.mallet.radius)

  const degenerate = homeGuardPoint({ ...puck, py: config.table.yMin }, config)
  assert.equal(degenerate.x, config.table.centerX)
})

test('baseline bot returns an immutable HOME decision with speed and acceleration caps', () => {
  const config = createDuelConfig()
  const state = startMatch(createInitialState(config, 17))
  const memory = createBotMemory(config)
  assert.deepEqual(memory, {
    strategy: 'HOME',
    stateTicks: 0,
    smoother: {
      alpha: config.smoother.alpha,
      spinAlpha: config.smoother.spinAlpha,
      velocity: { vx: 0, vy: 0 },
      spin: 0,
      previousNormalSigns: { x: 0, y: 0 },
      previousPosition: null,
    },
  })
  const decision = chooseBotCommand(state, memory, config)
  assert.deepEqual(Object.keys(decision).sort(), ['command', 'diagnostics', 'memory'])
  assert.equal(decision.diagnostics.strategy, 'HOME')
  assert.equal(decision.diagnostics.reason, 'guard crease')
  assert.ok(Number.isFinite(decision.command.vx))
  assert.ok(Number.isFinite(decision.command.vy))
  assert.ok(Math.hypot(decision.command.vx, decision.command.vy) <= config.mallet.maxSpeed + 1e-9)
  assert.ok(Math.hypot(
    decision.command.vx - state.bot.mvx,
    decision.command.vy - state.bot.mvy,
  ) <= config.mallet.maxAcceleration * config.fixedDt + 1e-9)
  assert.notEqual(decision.memory, memory)
  assert.equal(decision.memory.strategy, 'HOME')
  assert.equal(decision.memory.stateTicks, 1)
  assert.equal(Object.hasOwn(decision.memory, 'ticks'), false)
  assert.equal(decision.diagnostics.target.y, config.table.botHalf.yMax - config.controller.creaseDepth)
})

test('slow or stalled own-half puck enters CLEAR with a safe contact-side target', () => {
  const { config, state } = makeScenario({
    puck: { px: 420, py: 420, pvx: 0, pvy: 0 },
    bot: { mx: 420, my: 350 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'CLEAR')
  assert.ok(decision.diagnostics.target.y < state.puck.py)
  assert.match(decision.diagnostics.reason, /clear/i)
  assertCommandCaps(decision, state, config)
})

test('slow CLEAR preempts a held BANK_ATTACK strategy', () => {
  const { config, state } = makeScenario({
    puck: { px: 450, py: 450, pvx: 0, pvy: 0 },
  })
  const decision = chooseBotCommand(state, memoryIn(config, 'BANK_ATTACK', 2), config)
  assert.equal(decision.diagnostics.strategy, 'CLEAR')
  assert.equal(decision.memory.strategy, 'CLEAR')
})

test('ordinary state hold delays entry but reachable incoming interception bypasses the hold', () => {
  const ordinary = makeScenario({ puck: { px: 420, py: 420, pvx: 0, pvy: 0 } })
  const held = chooseBotCommand(ordinary.state, memoryIn(ordinary.config, 'HOME', 7), ordinary.config)
  assert.equal(held.diagnostics.strategy, 'HOME')
  const released = chooseBotCommand(ordinary.state, memoryIn(ordinary.config, 'HOME', 8), ordinary.config)
  assert.equal(released.diagnostics.strategy, 'CLEAR')

  const urgent = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 800, pvx: 0, pvy: -1000 },
    bot: { mx: 450, my: 540 },
  })
  const intercept = chooseBotCommand(urgent.state, memoryIn(urgent.config, 'BANK_ATTACK', 1), urgent.config)
  assert.equal(intercept.diagnostics.strategy, 'INTERCEPT')
  assert.ok(intercept.diagnostics.tMallet <= intercept.diagnostics.tHit)
})

test('CLEAR uses its higher exit threshold and exits only after the boundary is exceeded', () => {
  const withinExit = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 590, pvx: 250, pvy: 0 },
  })
  const retained = chooseBotCommand(withinExit.state, memoryIn(withinExit.config, 'CLEAR', 2), withinExit.config)
  assert.equal(retained.diagnostics.strategy, 'CLEAR')

  const beyondExit = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 590, pvx: 300, pvy: 0 },
  })
  const exited = chooseBotCommand(beyondExit.state, memoryIn(beyondExit.config, 'CLEAR', 8), beyondExit.config)
  assert.equal(exited.diagnostics.strategy, 'HOME')
})

test('BANK_ATTACK enters for an offensive own-half puck and selects a direct open corner', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 450, pvx: 420, pvy: 0 },
    player: { hx: 450, hy: 1050 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'BANK_ATTACK')
  assert.equal(decision.diagnostics.attackPath, 'direct')
  assert.equal(decision.diagnostics.goalY, config.table.yMax)
  assert.ok(decision.diagnostics.shotNormal.y > 0)
  assertCommandCaps(decision, state, config)
})

test('BANK_ATTACK contact stays inside bot mallet bounds at the entry edge', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 570, pvx: 420, pvy: 0 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'BANK_ATTACK')
  assert.equal(decision.diagnostics.goalY, config.table.yMax)
  assert.ok(decision.diagnostics.target.y >= config.table.botHalf.yMin + config.mallet.radius)
  assert.ok(decision.diagnostics.target.y <= config.table.botHalf.yMax - config.mallet.radius)
})

test('CLEAR aims its contact normal toward the opponent bottom goal', () => {
  const { config, state } = makeScenario({
    puck: { px: 420, py: 420, pvx: 0, pvy: 0 },
    bot: { mx: 420, my: 350 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'CLEAR')
  assert.equal(decision.diagnostics.goalY, config.table.yMax)
  assert.ok(decision.diagnostics.shotNormal.y > 0)
})

test('BANK_ATTACK holds through the neutral band and exits beyond the player-half margin', () => {
  const neutral = makeScenario({ puck: { px: 450, py: 606, pvx: 400, pvy: 0 } })
  const held = chooseBotCommand(neutral.state, memoryIn(neutral.config, 'BANK_ATTACK', 2), neutral.config)
  assert.equal(held.diagnostics.strategy, 'BANK_ATTACK')

  const exited = makeScenario({ puck: { px: 450, py: 613, pvx: 400, pvy: 0 } })
  const released = chooseBotCommand(exited.state, memoryIn(exited.config, 'BANK_ATTACK', 8), exited.config)
  assert.equal(released.diagnostics.strategy, 'HOME')
})

test('a fast incoming shot chooses a reachable fixed-step crease intercept', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 800, pvx: 0, pvy: -1000 },
    bot: { mx: 450, my: 540 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'INTERCEPT')
  assert.ok(Number.isFinite(decision.diagnostics.tHit))
  assert.ok(decision.diagnostics.tMallet <= decision.diagnostics.tHit)
  assertCommandCaps(decision, state, config)
})

test('INTERCEPT rejects a 1D-reachable candidate with no 2D swept contact', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 100, py: 900, pvx: -700, pvy: -1050 },
    bot: { mx: 100, my: 500, mvx: 0, mvy: 0 },
  })
  const profile = resolveDifficultyProfile('unbeatable', config)
  const decision = chooseBotCommand(state, createBotMemory(config, profile), config, profile)

  assert.equal(decision.diagnostics.strategy, 'HOME')
  assert.ok(Number.isFinite(decision.diagnostics.tHit))
  assert.ok(decision.diagnostics.tMallet <= decision.diagnostics.tHit)
})

test('2D reachability keeps a reachable side-wall bank interception', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 700, py: 820, pvx: 520, pvy: -850 },
    bot: { mx: 760, my: 480, mvx: 0, mvy: 0 },
  })
  const profile = resolveDifficultyProfile('unbeatable', config)
  const decision = chooseBotCommand(state, createBotMemory(config, profile), config, profile)

  assert.equal(decision.diagnostics.strategy, 'INTERCEPT')
  assert.ok(Number.isFinite(decision.diagnostics.tHit))
})

test('INTERCEPT retains at its lower exit boundary, holds briefly below it, then exits', () => {
  const atExit = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 800, pvx: 0, pvy: -620 },
    bot: { mx: 450, my: 540 },
  })
  const retained = chooseBotCommand(atExit.state, memoryIn(atExit.config, 'INTERCEPT', 2), atExit.config)
  assert.equal(retained.diagnostics.strategy, 'INTERCEPT')

  const belowExit = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 800, pvx: 0, pvy: -600 },
    bot: { mx: 450, my: 540 },
  })
  const held = chooseBotCommand(belowExit.state, memoryIn(belowExit.config, 'INTERCEPT', 2), belowExit.config)
  assert.equal(held.diagnostics.strategy, 'INTERCEPT')
  const exited = chooseBotCommand(belowExit.state, memoryIn(belowExit.config, 'INTERCEPT', 8), belowExit.config)
  assert.equal(exited.diagnostics.strategy, 'HOME')
})

test('unreachable incoming crossing falls back to defensive HOME positioning', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 800, pvx: 0, pvy: -1000 },
    bot: { mx: 800, my: 540 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'HOME')
  assert.equal(decision.diagnostics.reason, 'guard crease')
  assert.ok(Number.isFinite(decision.diagnostics.tHit))
  assert.ok(decision.diagnostics.tMallet > decision.diagnostics.tHit)
  assertCommandCaps(decision, state, config)
})

test('a human-covered direct corner selects a single-wall bank', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 } },
    puck: { px: 450, py: 565, pvx: 420, pvy: 0 },
    player: { hx: 450, hy: 610 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'BANK_ATTACK')
  assert.equal(decision.diagnostics.attackPath, 'bank')
  assertCommandCaps(decision, state, config)
})

test('restitution-aware bank direction scores through the opponent bottom opening', () => {
  const { config, state } = makeScenario({
    config: { smoother: { alpha: 1 }, puck: { drag: 0 } },
    puck: { px: 240, py: 565, pvx: 420, pvy: 0 },
    bot: { mx: 420, my: 550 },
    player: { hx: 240, hy: 620 },
  })
  const decision = chooseBotCommand(state, memoryIn(config, 'BANK_ATTACK', 8), config)
  assert.equal(decision.diagnostics.attackPath, 'bank')
  assert.equal(decision.diagnostics.goalY, config.table.yMax)
  assert.ok(decision.diagnostics.shotNormal.x > 0)

  let simulation = {
    ...state,
    puck: {
      ...state.puck,
      pvx: decision.diagnostics.shotNormal.x * 1000,
      pvy: decision.diagnostics.shotNormal.y * 1000,
    },
    bot: { ...state.bot, mx: 450, my: 500, mvx: 0, mvy: 0 },
    player: { ...state.player, hx: 100, hy: 900, hvx: 0, hvy: 0 },
  }
  let goal = null
  for (let tick = 0; tick < 360 && !goal; tick += 1) {
    const result = stepSimulation(simulation, {
      humanVelocityTarget: { vx: 0, vy: 0 },
      botCommand: { vx: 0, vy: 0 },
    }, config)
    goal = result.events.find((event) => event.type === 'goal') ?? null
    simulation = result.state
  }
  assert.ok(goal, 'simulated bank shot should cross the goal score plane')
  assert.equal(goal.side, 'bottom')
  assert.equal(goal.scorer, 'bot')
})

test('CLEAR, BANK_ATTACK, and INTERCEPT keep contact targets in bot bounds at both side walls', () => {
  const config = createDuelConfig({ smoother: { alpha: 1 } })
  const xMin = config.table.xMin + config.mallet.radius
  const xMax = config.table.xMax - config.mallet.radius
  const clearance = config.puck.radius + config.mallet.radius + config.mallet.safetyMargin

  for (const puckX of [config.table.puckCenterBounds.xMin, config.table.puckCenterBounds.xMax]) {
    const edgeBotX = puckX === config.table.puckCenterBounds.xMin ? xMin : xMax
    const clear = makeScenario({
      config: { smoother: { alpha: 1 } },
      puck: { px: puckX, py: 450, pvx: 0, pvy: 0 },
      bot: { mx: edgeBotX, my: 400 },
    })
    const clearDecision = chooseBotCommand(clear.state, memoryIn(clear.config), clear.config)
    assert.equal(clearDecision.diagnostics.strategy, 'CLEAR')

    const attack = makeScenario({
      config: { smoother: { alpha: 1 } },
      puck: { px: puckX, py: 565, pvx: 420, pvy: 0 },
      bot: { mx: edgeBotX, my: 500 },
    })
    const attackDecision = chooseBotCommand(attack.state, memoryIn(attack.config), attack.config)
    assert.equal(attackDecision.diagnostics.strategy, 'BANK_ATTACK')

    const intercept = makeScenario({
      config: { smoother: { alpha: 1 } },
      puck: { px: puckX, py: 700, pvx: 0, pvy: -1000 },
      bot: { mx: edgeBotX, my: 480 },
    })
    const interceptDecision = chooseBotCommand(
      intercept.state,
      memoryIn(intercept.config, 'INTERCEPT', 8),
      intercept.config,
    )
    assert.equal(interceptDecision.diagnostics.strategy, 'INTERCEPT')
    assert.ok(interceptDecision.diagnostics.tMallet <= interceptDecision.diagnostics.tHit)

    for (const { state, decision } of [
      { state: clear.state, decision: clearDecision },
      { state: attack.state, decision: attackDecision },
      { state: intercept.state, decision: interceptDecision },
    ]) {
      assert.ok(decision.diagnostics.target.x >= xMin - 1e-9)
      assert.ok(decision.diagnostics.target.x <= xMax + 1e-9)
      assert.ok(decision.diagnostics.target.y >= config.table.botHalf.yMin + config.mallet.radius - 1e-9)
      assert.ok(decision.diagnostics.target.y <= config.table.botHalf.yMax - config.mallet.radius + 1e-9)
      assert.ok(Math.hypot(
        decision.diagnostics.target.x - state.puck.px,
        decision.diagnostics.target.y - state.puck.py,
      ) >= clearance - 1e-6)
    }
  }
})

test('moving-away puck in the player half leaves the bot on its HOME crease guard', () => {
  const { config, state } = makeScenario({ puck: { px: 560, py: 820, pvx: 0, pvy: 400 } })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.strategy, 'HOME')
  assert.equal(decision.diagnostics.reason, 'guard crease')
  assert.deepEqual(decision.diagnostics.target, homeGuardPoint(state.puck, config))
})

test('own-goal detour unconditionally overrides the CLEAR target and defers follow-through', () => {
  const { config, state } = makeScenario({
    puck: { px: 450, py: 430, pvx: 0, pvy: 0 },
    bot: { mx: 450, my: 520 },
  })
  const decision = chooseBotCommand(state, memoryIn(config, 'BANK_ATTACK', 8), config)
  assert.equal(decision.diagnostics.strategy, 'CLEAR')
  assert.equal(decision.diagnostics.reason, 'own-goal detour')
  assert.equal(decision.diagnostics.safe, true)
  assert.ok(Math.hypot(
    decision.diagnostics.target.x - state.puck.px,
    decision.diagnostics.target.y - state.puck.py,
  ) >= state.puck.radius + state.bot.radius + config.mallet.safetyMargin - 1e-6)
  assertCommandCaps(decision, state, config)
})

test('unsafe own-goal route brakes toward retreat and reports no safe route', () => {
  const { config, state } = makeScenario({
    puck: { px: 450, py: 40, pvx: 0, pvy: 0 },
    bot: { mx: 450, my: 120, mvx: 0, mvy: -680 },
  })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.diagnostics.reason, 'own-goal retreat')
  assert.equal(decision.diagnostics.safe, false)
  assert.equal(decision.diagnostics.trajectorySafe, true)
  assert.equal(decision.diagnostics.target.x, state.bot.mx)
  assert.ok(decision.diagnostics.target.y > state.bot.my)
  assert.ok(decision.command.vy > state.bot.mvy, 'fallback should brake the goalward mallet velocity')
  assertCommandCaps(decision, state, config)
  const next = stepSimulation(state, {
    humanVelocityTarget: { vx: 0, vy: 0 },
    botCommand: decision.command,
  }, config).state
  assert.ok(distanceToSegment(
    { x: state.puck.px, y: state.puck.py },
    { x: state.bot.mx, y: state.bot.my },
    { x: next.bot.mx, y: next.bot.my },
  ) >= state.puck.radius + state.bot.radius + config.mallet.safetyMargin - 1e-6)
})

test('own-goal guard accounts for post-drag puck velocity in moving swept clearance', () => {
  const { config, state: initialState } = makeScenario({
    config: { puck: { drag: 20 }, smoother: { alpha: 1 } },
    puck: { px: 450, py: 200, pvx: 0, pvy: -400 },
    bot: { mx: 450, my: 260, mvx: 0, mvy: -600 },
  })
  let state = initialState
  let memory = memoryIn(config, 'HOME', 8)
  let observedUnsafeDecision = false
  const requiredClearance = state.puck.radius + state.bot.radius + config.mallet.safetyMargin

  for (let tick = 0; tick < 50; tick += 1) {
    const botStart = { x: state.bot.mx, y: state.bot.my }
    const puckStart = { x: state.puck.px, y: state.puck.py }
    const decision = chooseBotCommand(state, memory, config)
    if (tick === 0) {
      assert.equal(decision.diagnostics.safe, false,
        'post-drag closing speed leaves no reachable stopping margin')
    }
    memory = decision.memory
    const next = stepSimulation(state, {
      humanVelocityTarget: { vx: 0, vy: 0 },
      botCommand: decision.command,
    }, config).state
    const actualClearance = relativeSegmentClearance(
      botStart,
      puckStart,
      { x: next.bot.mx, y: next.bot.my },
      { x: next.puck.px, y: next.puck.py },
    )
    if (decision.diagnostics.trajectorySafe !== undefined) {
      assert.equal(
        decision.diagnostics.trajectorySafe,
        actualClearance >= requiredClearance - 1e-6,
        `tick ${tick} trajectorySafe must describe the actual relative sweep`,
      )
    }
    if (actualClearance < requiredClearance - 1e-6) {
      observedUnsafeDecision = true
      assert.equal(decision.diagnostics.safe, false,
        `tick ${tick} marked a post-drag clearance breach safe`)
      assert.equal(decision.diagnostics.trajectorySafe, false,
        `tick ${tick} reported a post-drag swept segment as safe`)
    }
    state = next
  }

  assert.equal(observedUnsafeDecision, true,
    'the test setup should exercise the unavoidable high-speed closing trajectory')
})

test('seeded detour trajectories preserve clearance and command caps while the puck is goal-side', () => {
  const scenarios = [
    { seed: 11, puck: { px: 450, py: 430 }, bot: { mx: 450, my: 520 } },
    { seed: 22, puck: { px: 600, py: 470 }, bot: { mx: 600, my: 550 } },
    { seed: 33, puck: { px: 300, py: 420 }, bot: { mx: 350, my: 500 } },
    { seed: 44, puck: { px: 450, py: 430 }, bot: { mx: 450, my: 500, mvy: -50 } },
  ]
  for (const scenario of scenarios) {
    const config = createDuelConfig({ puck: { drag: 0 } })
    const initial = startMatch(createInitialState(config, scenario.seed))
    let state = {
      ...initial,
      puck: { ...initial.puck, ...scenario.puck, pvx: 0, pvy: 0 },
      bot: { ...initial.bot, ...scenario.bot, mvx: scenario.bot.mvx ?? 0, mvy: scenario.bot.mvy ?? 0 },
    }
    let memory = memoryIn(config, 'HOME', 8)
    const clearance = state.puck.radius + state.bot.radius + config.mallet.safetyMargin
    let reportedUnavoidableSweep = false

    for (let tick = 0; tick < 90; tick += 1) {
      const startsBehind = state.puck.py < state.bot.my
      const start = { x: state.bot.mx, y: state.bot.my }
      const puckCenter = { x: state.puck.px, y: state.puck.py }
      const decision = chooseBotCommand(state, memory, config)
      assertCommandCaps(decision, state, config)
      memory = decision.memory
      const next = stepSimulation(state, {
        humanVelocityTarget: { vx: 0, vy: 0 },
        botCommand: decision.command,
      }, config).state
      if (startsBehind) {
        const end = { x: next.bot.mx, y: next.bot.my }
        const actualClearance = distanceToSegment(puckCenter, start, end)
        if (actualClearance < clearance - 1e-6) {
          assert.equal(decision.diagnostics.safe, false,
            `seed ${scenario.seed}, tick ${tick} crossed while marked safe`)
          assert.equal(decision.diagnostics.trajectorySafe, false,
            `seed ${scenario.seed}, tick ${tick} failed to flag the swept path`)
          reportedUnavoidableSweep = true
        }
      }
      state = next
    }
    if (scenario.seed === 44) {
      assert.equal(reportedUnavoidableSweep, false,
        'predictive braking must preserve clearance with nonzero initial mallet velocity')
    }
  }
})

test('one controller command performs exactly one smoother EMA update', () => {
  const { config, state } = makeScenario({ puck: { px: 450, py: 800, pvx: 120, pvy: 100, spin: 8 } })
  const decision = chooseBotCommand(state, memoryIn(config), config)
  assert.equal(decision.memory.smoother.velocity.vx, 120 * config.smoother.alpha)
  assert.equal(decision.memory.smoother.velocity.vy, 100 * config.smoother.alpha)
  assert.equal(decision.memory.smoother.spin, 8 * config.smoother.spinAlpha)
})
