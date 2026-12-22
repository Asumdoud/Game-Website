import test from 'node:test'
import assert from 'node:assert/strict'

import { createDuelConfig } from './config.mjs'
import {
  createInitialState,
  pauseMatch,
  restartMatch,
  resumeMatch,
  startMatch,
} from './state.mjs'
import { createPuckForecaster, stepSimulation } from './physics.mjs'

const neutralCommands = {
  humanVelocityTarget: { vx: 0, vy: 0 },
  botCommand: { vx: 0, vy: 0 },
}

function withPuck(state, changes) {
  return { ...state, puck: { ...state.puck, ...changes } }
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

function farthestMalletPosition(puck, half, config) {
  const radius = config.mallet.radius
  const xBounds = [config.table.xMin + radius, config.table.xMax - radius]
  const yBounds = [
    Math.max(config.table.yMin, half.yMin) + radius,
    Math.min(config.table.yMax, half.yMax) - radius,
  ]
  let selected = null
  for (const x of xBounds) {
    for (const y of yBounds) {
      const distance = (x - puck.px) ** 2 + (y - puck.py) ** 2
      if (!selected || distance > selected.distance) selected = { x, y, distance }
    }
  }
  return selected
}

test('config merges overrides, derives puck-center bounds and rejects invalid dimensions/restitution', () => {
  const config = createDuelConfig({ puck: { radius: 14, drag: 0.2 } })
  assert.equal(config.fixedDt, 1 / 120)
  assert.equal(config.puck.drag, 0.2)
  assert.equal(config.table.puckCenterBounds.xMin, config.table.xMin + 14)
  assert.equal(config.table.puckCenterBounds.xMax, config.table.xMax - 14)
  assert.equal(createDuelConfig().smoother.bounceEpsilon, 4)
  assert.throws(() => createDuelConfig({ puck: { radius: 0 } }), /radius|positive/i)
  assert.throws(() => createDuelConfig({ puck: { wallRestitution: 1.01 } }), /restitution/i)
  assert.throws(() => createDuelConfig({ smoother: { bounceEpsilon: 500 } }), /bounceEpsilon.*half/i)
  assert.throws(() => createDuelConfig({ table: { xMax: 0 } }), /table|dimension|bound/i)
  assert.throws(() => createDuelConfig({
    table: { xMax: 50, goalXMin: 5, goalXMax: 45 },
  }), /mallet|width|horizontal|bounds/i)
})

test('config rejects a maximum puck speed beyond the bounded physics substep capacity', () => {
  assert.throws(() => createDuelConfig({ puck: { maxSpeed: 1e9 } }), /speed|substep|bound/i)
})

test('puck-only forecast matches full physics with the former farthest-corner ghost mallets', () => {
  const config = createDuelConfig()
  const initial = startMatch(createInitialState(config, 817))
  const cases = [
    {
      name: 'straight travel',
      puck: { px: config.table.centerX, py: 760, pvx: 0, pvy: -420 },
    },
    {
      name: 'side-wall rebound',
      puck: {
        px: config.table.puckCenterBounds.xMax - 1,
        py: 550,
        pvx: 900,
        pvy: -500,
      },
    },
    {
      name: 'closed top-wall rebound',
      puck: {
        px: config.table.xMin + 250,
        py: config.table.puckCenterBounds.yMin + 1,
        pvx: 0,
        pvy: -600,
      },
    },
    {
      name: 'open-goal crossing',
      puck: {
        px: config.table.centerX,
        py: config.table.puckCenterBounds.yMin + 1,
        pvx: 0,
        pvy: -1200,
      },
    },
  ]

  for (const { name, puck } of cases) {
    let state = {
      ...initial,
      puck: { ...initial.puck, ...puck },
    }
    const forecastStep = createPuckForecaster(state.puck, config)
    for (let tick = 0; tick < 90; tick += 1) {
      const forecast = forecastStep()
      const botCorner = farthestMalletPosition(state.puck, config.table.botHalf, config)
      const playerCorner = farthestMalletPosition(state.puck, config.table.playerHalf, config)
      const ghostedState = {
        ...state,
        bot: { ...state.bot, mx: botCorner.x, my: botCorner.y, mvx: 0, mvy: 0 },
        player: {
          ...state.player,
          hx: playerCorner.x,
          hy: playerCorner.y,
          hvx: 0,
          hvy: 0,
        },
      }
      const simulated = stepSimulation(ghostedState, neutralCommands, config)
      const goal = simulated.events.find((event) => event.type === 'goal') ?? null

      assert.equal(forecast.goal, goal?.side ?? null, `${name}, tick ${tick}`)
      if (goal) break
      assert.deepEqual(forecast.puck, simulated.state.puck, `${name}, tick ${tick}`)
      state = simulated.state
    }
  }
})

test('seeded state and match phase transitions are deterministic and immutable', () => {
  const config = createDuelConfig()
  const initial = createInitialState(config, 41)
  assert.deepEqual(initial, createInitialState(config, 41))
  assert.equal(initial.phase, 'ready')
  assert.equal(startMatch(initial).phase, 'playing')
  const playing = startMatch(initial)
  const paused = pauseMatch(playing)
  assert.equal(paused.phase, 'paused')
  assert.equal(resumeMatch(paused).phase, 'playing')
  assert.equal(restartMatch(config, 42).phase, 'ready')
  assert.notDeepEqual(initial, createInitialState(config, 42))
  assert.notEqual(playing, initial)
  const pausedRun = pauseMatch(playing)
  const idle = stepSimulation(pausedRun, neutralCommands, config)
  assert.equal(idle.state, pausedRun)
  assert.equal(idle.state.tick, pausedRun.tick)
})

test('replay from the same seed and commands is identical and does not mutate input state', () => {
  const config = createDuelConfig()
  const initial = deepFreeze(startMatch(createInitialState(config, 91)))
  const commands = Array.from({ length: 180 }, (_, index) => ({
    humanTarget: { x: config.table.centerX + (index % 3) * 25, y: config.table.playerHalf.yMin + 70 },
    botCommand: { vx: index % 2 ? 180 : -180, vy: 40 },
  }))
  const replay = () => commands.reduce((state, command) => stepSimulation(state, command, config).state, initial)
  const first = replay()
  const second = replay()
  assert.deepEqual(first, second)
  assert.equal(initial.tick, 0)
  assert.equal(first.tick, commands.length)
})

test('playing ticks reject non-finite puck and mallet state values', () => {
  const config = createDuelConfig()
  const state = startMatch(createInitialState(config, 92))
  assert.throws(() => stepSimulation(withPuck(state, { px: Number.NaN }), neutralCommands, config), /finite|state|puck/i)
  assert.throws(() => stepSimulation({
    ...state,
    bot: { ...state.bot, mx: Number.POSITIVE_INFINITY },
  }, neutralCommands, config), /finite|state|bot/i)
})

test('mallets stay in their half and obey speed and per-tick acceleration caps', () => {
  const config = createDuelConfig()
  let state = startMatch(createInitialState(config, 7))
  let previousBotVelocity = { vx: state.bot.mvx, vy: state.bot.mvy }
  let previousPlayerVelocity = { vx: state.player.hvx, vy: state.player.hvy }
  for (let i = 0; i < 120; i += 1) {
    state = stepSimulation(state, {
      humanTarget: { x: config.table.centerX, y: config.table.yMin },
      botCommand: { vx: config.mallet.maxSpeed * 4, vy: config.mallet.maxSpeed * 4 },
    }, config).state
    assert.ok(Math.hypot(state.bot.mvx, state.bot.mvy) <= config.mallet.maxSpeed + 1e-9)
    assert.ok(Math.hypot(state.bot.mvx - previousBotVelocity.vx, state.bot.mvy - previousBotVelocity.vy)
      <= config.mallet.maxAcceleration * config.fixedDt + 1e-9)
    assert.ok(Math.hypot(state.player.hvx, state.player.hvy) <= config.mallet.maxSpeed + 1e-9)
    assert.ok(Math.hypot(state.player.hvx - previousPlayerVelocity.vx, state.player.hvy - previousPlayerVelocity.vy)
      <= config.mallet.maxAcceleration * config.fixedDt + 1e-9)
    previousBotVelocity = { vx: state.bot.mvx, vy: state.bot.mvy }
    previousPlayerVelocity = { vx: state.player.hvx, vy: state.player.hvy }
  }
  assert.ok(state.bot.mx >= config.table.xMin + config.mallet.radius)
  assert.ok(state.bot.mx <= config.table.xMax - config.mallet.radius)
  assert.ok(state.bot.my >= config.table.botHalf.yMin + config.mallet.radius)
  assert.ok(state.bot.my <= config.table.botHalf.yMax - config.mallet.radius)
  assert.ok(state.player.hy >= config.table.playerHalf.yMin + config.mallet.radius)
  assert.ok(state.player.hy <= config.table.playerHalf.yMax - config.mallet.radius)
})

test('puck bounces off its radius-inset side wall', () => {
  const config = createDuelConfig({ puck: { drag: 0, maxSpeed: 3000 } })
  const started = startMatch(createInitialState(config, 5))
  const state = withPuck(started, {
    px: config.table.puckCenterBounds.xMax - 2,
    py: config.table.centerY,
    pvx: 1200,
    pvy: 0,
  })
  const next = stepSimulation(state, neutralCommands, config).state
  assert.ok(next.puck.px <= config.table.puckCenterBounds.xMax + 1e-9)
  assert.ok(next.puck.pvx < 0)
})

test('swept mallet contact separates circles without overlap at high puck speed', () => {
  const config = createDuelConfig({ puck: { drag: 0, maxSpeed: 30000 } })
  const started = startMatch(createInitialState(config, 3))
  const state = withPuck(started, {
    px: started.bot.mx,
    py: started.bot.my + started.bot.radius + started.puck.radius + 45,
    pvx: 0,
    pvy: -24000,
  })
  const next = stepSimulation(state, neutralCommands, config).state
  const separation = Math.hypot(next.puck.px - next.bot.mx, next.puck.py - next.bot.my)
  assert.ok(separation >= next.puck.radius + next.bot.radius - 1e-6)
  assert.ok(next.puck.pvy > 0, 'the high-speed puck should rebound from the mallet')
})

test('a resting puck stays clear of both simultaneously overlapping legal mallets', () => {
  const config = createDuelConfig({ puck: { drag: 0 } })
  const started = startMatch(createInitialState(config, 37))
  const state = {
    ...started,
    bot: { ...started.bot, mx: 450, my: 572, mvx: 0, mvy: 0 },
    player: { ...started.player, hx: 450, hy: 628, hvx: 0, hvy: 0 },
    puck: { ...started.puck, px: 450, py: 600, pvx: 0, pvy: 0, spin: 0 },
  }

  const next = stepSimulation(state, neutralCommands, config).state
  const required = next.puck.radius + config.mallet.radius
  const botDistance = Math.hypot(next.puck.px - next.bot.mx, next.puck.py - next.bot.my)
  const playerDistance = Math.hypot(next.puck.px - next.player.hx, next.puck.py - next.player.hy)
  assert.ok(botDistance >= required - 1e-6, `puck overlaps bot by ${required - botDistance}`)
  assert.ok(playerDistance >= required - 1e-6, `puck overlaps player by ${required - playerDistance}`)
})

test('a side-wall correction leaves the puck clear of a moving mallet', () => {
  const config = createDuelConfig({ mallet: { maxAcceleration: 160_600 } })
  const started = startMatch(createInitialState(config, 38))
  const state = {
    ...started,
    bot: { ...started.bot, mx: 55, my: 300, mvx: 680, mvy: 0 },
    puck: { ...started.puck, px: 12, py: 300, pvx: 0, pvy: 0, spin: 0 },
  }

  const next = stepSimulation(state, {
    ...neutralCommands,
    botCommand: { vx: -680, vy: 0 },
  }, config).state
  const bounds = config.table.puckCenterBounds
  const required = next.puck.radius + next.bot.radius
  const separation = Math.hypot(next.puck.px - next.bot.mx, next.puck.py - next.bot.my)
  assert.ok(next.puck.px >= bounds.xMin - 1e-6, `puck crossed left bound to ${next.puck.px}`)
  assert.ok(separation >= required - 1e-6,
    `puck overlaps bot by ${required - separation} after wall correction`)
})

test('goal-mouth mallet separation does not score without a puck trajectory crossing', () => {
  const config = createDuelConfig({ puck: { drag: 0 } })
  const started = startMatch(createInitialState(config, 39))
  const state = {
    ...started,
    bot: { ...started.bot, mx: 450, my: 28, mvx: 0, mvy: 0 },
    puck: { ...started.puck, px: 450, py: 10, pvx: 0, pvy: 0, spin: 0 },
  }

  const result = stepSimulation(state, neutralCommands, config)
  assert.equal(result.events.some((event) => event.type === 'goal'), false)
  assert.equal(result.state.score.player, 0)
})

test('open goal scores and resets while a closed end segment bounces', () => {
  const config = createDuelConfig({ puck: { drag: 0, maxSpeed: 5000 } })
  const started = startMatch(createInitialState(config, 11))
  const goalStart = withPuck(started, {
    px: config.table.centerX,
    py: config.table.yMin + config.puck.radius + 2,
    pvx: 0,
    pvy: -2400,
  })
  const scored = stepSimulation(goalStart, neutralCommands, config)
  assert.equal(scored.events[0].type, 'goal')
  assert.equal(scored.events[0].scorer, 'player')
  assert.ok(scored.events.some((event) => event.type === 'reset'))
  assert.equal(scored.state.score.player, 1)
  assert.equal(scored.state.puck.px, config.table.centerX)
  assert.equal(scored.state.puck.py, config.table.centerY)
  assert.notEqual(scored.state.puck.pvy, 0)
  assert.equal(scored.state.bot.mx, started.bot.mx)
  assert.equal(scored.state.bot.my, started.bot.my)
  assert.equal(scored.state.player.hx, started.player.hx)
  assert.equal(scored.state.player.hy, started.player.hy)
  assert.equal(scored.state.tick, goalStart.tick + 1)

  const closed = withPuck(started, {
    px: config.table.goalXMin - config.puck.radius - 8,
    py: config.table.yMin + config.puck.radius + 2,
    pvx: 0,
    pvy: -2400,
  })
  const bounced = stepSimulation(closed, neutralCommands, config)
  assert.equal(bounced.events.length, 0)
  assert.ok(bounced.state.puck.pvy > 0)
  assert.equal(bounced.state.score.player, 0)
})

test('a mallet covering an open goal prevents the puck from scoring through contact', () => {
  const config = createDuelConfig({
    puck: { drag: 0 },
    mallet: { maxSpeed: 1700, maxAcceleration: 100000 },
  })
  const started = startMatch(createInitialState(config, 31))
  const bot = {
    ...started.bot,
    mx: config.table.goalXMin + config.puck.radius + 30.2,
    my: config.table.yMin + config.mallet.radius,
    mvx: -1500,
  }
  const covered = {
    ...started,
    bot,
    puck: {
      ...started.puck,
      px: config.table.goalXMin + config.puck.radius,
      py: config.puck.radius - 10,
      pvx: 900,
      pvy: -1500,
    },
  }

  const result = stepSimulation(covered, {
    humanVelocityTarget: { vx: 0, vy: 0 },
    botCommand: { vx: -1500, vy: 0 },
  }, config)
  assert.equal(result.events.some((event) => event.type === 'goal'), false)
  assert.equal(result.state.score.player, 0)
  assert.ok(result.state.puck.pvy > 0, 'the goal-covering mallet should rebound the puck')
})

test('a moving mallet collision advances the puck using post-impact world velocity once', () => {
  const config = createDuelConfig({
    puck: { drag: 0, maxSpeed: 3000 },
    mallet: { maxSpeed: 1700, maxAcceleration: 100000 },
  })
  const started = startMatch(createInitialState(config, 33))
  const bot = { ...started.bot, mx: config.table.centerX, my: config.table.centerY - 100, mvx: 1500, mvy: 0 }
  const puck = {
    ...started.puck,
    px: bot.mx + bot.radius + started.puck.radius + 0.1,
    py: bot.my,
    pvx: 1000,
    pvy: 0,
  }
  const state = { ...started, bot, puck }
  const result = stepSimulation(state, {
    humanVelocityTarget: { vx: 0, vy: 0 },
    botCommand: { vx: 1500, vy: 0 },
  }, config)
  const contactTime = 0.1 / (1500 - 1000)
  const expectedPx = bot.mx + 1500 * contactTime + bot.radius + puck.radius
    + (1500 + 0.92 * (1500 - 1000)) * (config.fixedDt - contactTime)
  assert.ok(Math.abs(result.state.puck.px - expectedPx) < 1e-6,
    `expected post-impact x ${expectedPx}, got ${result.state.puck.px}`)
})

test('match finishes at seven while preserving the score and advancing one tick only when playing', () => {
  const config = createDuelConfig()
  let state = startMatch(createInitialState(config, 27))
  for (let goal = 0; goal < config.match.targetScore; goal += 1) {
    state = withPuck(state, {
      px: config.table.centerX,
      py: config.table.yMin + config.puck.radius + 1,
      pvx: 0,
      pvy: -config.puck.maxSpeed,
    })
    state = stepSimulation(state, neutralCommands, config).state
  }
  assert.equal(state.phase, 'finished')
  assert.equal(state.score.player, 7)
  assert.ok(state.tick >= 7)

  const paused = pauseMatch(state)
  const idle = stepSimulation(paused, neutralCommands, config)
  assert.equal(idle.state, paused)
  assert.deepEqual(idle.events, [])
})
