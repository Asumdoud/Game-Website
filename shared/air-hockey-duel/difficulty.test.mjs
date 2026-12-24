import assert from 'node:assert/strict'
import test from 'node:test'

import { chooseBotCommand, createBotMemory } from './controller.mjs'
import { createDuelConfig } from './config.mjs'
import { runScriptedShotDrill } from './benchmark.mjs'
import {
  DEFAULT_DIFFICULTY_ID,
  DIFFICULTY_PROFILES,
  deterministicDifficultyNoise,
  resolveDifficultyProfile,
} from './difficulty.mjs'
import { createInitialState, startMatch } from './state.mjs'
import { stepSimulation } from './physics.mjs'

function runSeededTrace(difficultyId, seed = 47) {
  const config = createDuelConfig()
  const profile = resolveDifficultyProfile(difficultyId, config)
  const initial = startMatch(createInitialState(config, seed))
  let memory = createBotMemory(config, profile)
  const trace = []

  for (let tick = 0; tick < 180; tick += 1) {
    const phase = (seed + tick) * 0.071
    const puck = {
      ...initial.puck,
      px: config.table.centerX + Math.sin(phase) * 330,
      py: 600 + Math.sin(phase * 0.47) * 480,
      pvx: Math.cos(phase) * 540,
      pvy: Math.cos(phase * 0.47) * 340,
    }
    const state = { ...initial, tick, puck }
    const decision = chooseBotCommand(state, memory, config, profile)
    memory = decision.memory

    const speed = Math.hypot(decision.command.vx, decision.command.vy)
    assert.ok(speed <= profile.botLimits.maxSpeed + 1e-7, difficultyId + ' command exceeded its bot speed cap')
    if (puck.py < state.bot.my) {
      assert.match(decision.diagnostics.reason, /^own-goal (detour|retreat)$/)
    }
    trace.push({
      vx: decision.command.vx,
      vy: decision.command.vy,
      strategy: decision.diagnostics.strategy,
      reason: decision.diagnostics.reason,
    })
  }

  return trace
}

test('difficulty profiles are immutable and ordered from Casual through Unbeatable', () => {
  assert.deepEqual(
    DIFFICULTY_PROFILES.map(({ label }) => label),
    ['Casual', 'Club', 'Competitive', 'Expert', 'Unbeatable'],
  )
  assert.ok(Object.isFrozen(DIFFICULTY_PROFILES))
  for (const profile of DIFFICULTY_PROFILES) assert.ok(Object.isFrozen(profile))
  assert.equal(DEFAULT_DIFFICULTY_ID, 'competitive')

  for (let index = 1; index < DIFFICULTY_PROFILES.length; index += 1) {
    const easier = DIFFICULTY_PROFILES[index - 1]
    const harder = DIFFICULTY_PROFILES[index]
    assert.ok(harder.reactionDelayTicks < easier.reactionDelayTicks)
    assert.ok(harder.observationNoise < easier.observationNoise)
    assert.ok(harder.botSpeedScale > easier.botSpeedScale)
    assert.ok(harder.botAccelerationScale > easier.botAccelerationScale)
    assert.ok(harder.shotAggression > easier.shotAggression)
  }
  const config = createDuelConfig()
  const resolved = DIFFICULTY_PROFILES.map(({ id }) => resolveDifficultyProfile(id, config))
  for (let index = 1; index < resolved.length; index += 1) {
    assert.ok(resolved[index].controller.attackEnterMargin < resolved[index - 1].controller.attackEnterMargin)
    assert.ok(resolved[index].controller.attackExitMargin > resolved[index - 1].controller.attackExitMargin)
  }
  for (const profile of resolved) {
    assert.ok(profile.controller.attackEnterMargin > 0)
    assert.ok(profile.controller.attackEnterMargin < config.table.botHalf.yMax - config.table.botHalf.yMin)
    assert.ok(profile.controller.attackExitMargin > 0)
    assert.ok(profile.controller.attackExitMargin < config.table.playerHalf.yMax - config.table.playerHalf.yMin)
  }
  assert.equal(DIFFICULTY_PROFILES.at(-1).reactionDelayTicks, 0)
  assert.equal(DIFFICULTY_PROFILES.at(-1).observationNoise, 0)
})

test('higher shot aggression holds BANK_ATTACK longer without overriding reachable defense', () => {
  const config = createDuelConfig({ smoother: { alpha: 1 } })
  const easy = resolveDifficultyProfile('casual', config)
  const aggressive = resolveDifficultyProfile('unbeatable', config)
  const initial = startMatch(createInitialState(config, 73))
  const attackMemory = (profile) => ({
    ...createBotMemory(config, profile),
    strategy: 'BANK_ATTACK',
    stateTicks: config.controller.stateHoldTicks,
  })
  const decide = (profile, puck, bot = initial.bot, tick = initial.tick) => chooseBotCommand(
    { ...initial, tick, puck: { ...initial.puck, ...puck }, bot },
    attackMemory(profile),
    config,
    profile,
  )
  const compensateObservation = (profile, puck, tick) => ({
    ...puck,
    px: puck.px - deterministicDifficultyNoise(tick, 'x', profile.observationNoise),
    py: puck.py - deterministicDifficultyNoise(tick, 'y', profile.observationNoise),
  })

  const easyExitY = config.table.playerHalf.yMin + easy.controller.attackExitMargin
  const aggressiveExitY = config.table.playerHalf.yMin + aggressive.controller.attackExitMargin
  const exitTick = Array.from({ length: 1000 }, (_, tick) => tick).find((tick) => (
    easyExitY - deterministicDifficultyNoise(tick, 'y', easy.observationNoise) < aggressiveExitY
  ))
  assert.notEqual(exitTick, undefined)
  const easyNoise = deterministicDifficultyNoise(exitTick, 'y', easy.observationNoise)
  const puckY = (
    Math.max(config.table.playerHalf.yMin, easyExitY - easyNoise) + aggressiveExitY
  ) / 2
  const exitMarginPuck = { px: 450, py: puckY, pvx: 400, pvy: 0 }
  assert.equal(decide(easy, exitMarginPuck, initial.bot, exitTick).diagnostics.strategy, 'HOME')
  assert.equal(decide(aggressive, exitMarginPuck, initial.bot, exitTick).diagnostics.strategy, 'BANK_ATTACK')

  const incomingPuck = { px: 450, py: 800, pvx: 0, pvy: -1000 }
  const reachableIncoming = decide(
    easy,
    compensateObservation(easy, incomingPuck, initial.tick),
    { ...initial.bot, mx: 450, my: 490, mvx: 0, mvy: 0 },
  )
  const aggressiveReachableIncoming = decide(
    aggressive,
    compensateObservation(aggressive, incomingPuck, initial.tick),
    { ...initial.bot, mx: 450, my: 490, mvx: 0, mvy: 0 },
  )
  for (const decision of [reachableIncoming, aggressiveReachableIncoming]) {
    assert.equal(decision.diagnostics.strategy, 'INTERCEPT')
    assert.ok(decision.diagnostics.tMallet <= decision.diagnostics.tHit)
  }

  const clearPuck = { px: 450, py: 430, pvx: 0, pvy: 0 }
  const clearBot = { ...initial.bot, mx: 450, my: 520, mvx: 0, mvy: 0 }
  assert.equal(decide(easy, clearPuck, clearBot).diagnostics.strategy, 'CLEAR')
  assert.equal(decide(aggressive, clearPuck, clearBot).diagnostics.strategy, 'CLEAR')
})

test('difficulty resolution derives clamped bot limits without changing player config', () => {
  const config = createDuelConfig()
  const resolved = DIFFICULTY_PROFILES.map(({ id }) => resolveDifficultyProfile(id, config))

  assert.equal(config.mallet.maxSpeed, 680)
  assert.equal(config.mallet.maxAcceleration, 2600)
  for (const profile of resolved) {
    assert.ok(Object.isFrozen(profile))
    assert.ok(Object.isFrozen(profile.botLimits))
    assert.ok(profile.botLimits.maxSpeed > 0)
    assert.ok(profile.botLimits.maxSpeed <= config.mallet.maxSpeed)
    assert.ok(profile.botLimits.maxAcceleration > 0)
    assert.ok(profile.botLimits.maxAcceleration <= config.mallet.maxAcceleration)
  }
  assert.ok(resolved.at(-1).botLimits.maxSpeed > resolved[0].botLimits.maxSpeed)
  assert.ok(resolved.at(-1).botLimits.maxAcceleration > resolved[0].botLimits.maxAcceleration)
  assert.throws(() => resolveDifficultyProfile('impossible', config), RangeError)
})

test('difficulty observation noise is deterministic, bounded, and zero at the hardest profile', () => {
  for (const profile of DIFFICULTY_PROFILES) {
    for (let tick = 0; tick < 100; tick += 1) {
      for (const axis of ['x', 'y']) {
        const offset = deterministicDifficultyNoise(tick, axis, profile.observationNoise)
        assert.equal(offset, deterministicDifficultyNoise(tick, axis, profile.observationNoise))
        assert.ok(Math.abs(offset) <= profile.observationNoise)
      }
    }
  }
  assert.equal(deterministicDifficultyNoise(12, 'x', 0), 0)
  assert.equal(deterministicDifficultyNoise(12, 'y', 0), 0)
})

test('seeded controller traces repeat exactly across all profiles and keep own-goal guard active', () => {
  const traces = DIFFICULTY_PROFILES.map(({ id }) => runSeededTrace(id))

  for (let index = 0; index < DIFFICULTY_PROFILES.length; index += 1) {
    assert.deepEqual(traces[index], runSeededTrace(DIFFICULTY_PROFILES[index].id))
  }
  assert.equal(new Set(traces.map((trace) => JSON.stringify(trace))).size, DIFFICULTY_PROFILES.length)
})

test('short seeded scripted-shot drills repeat for every difficulty profile', () => {
  const config = createDuelConfig()
  for (const { id } of DIFFICULTY_PROFILES) {
    const options = { seed: 71, trials: 2, maxTicksPerTrial: 180, config, difficulty: id }
    const first = runScriptedShotDrill(options)
    assert.deepEqual(first, runScriptedShotDrill(options))
    assert.equal(first.difficulty, id)
    assert.equal(first.trials, 2)
    assert.ok(Number.isInteger(first.ownGoals))
  }
})

test('per-difficulty movement caps affect only the bot mallet', () => {
  const config = createDuelConfig()
  const state = startMatch(createInitialState(config, 53))
  const profile = resolveDifficultyProfile('casual', config)
  const commands = {
    humanVelocityTarget: { vx: config.mallet.maxSpeed, vy: 0 },
    botCommand: { vx: config.mallet.maxSpeed, vy: 0 },
  }
  const normal = stepSimulation(state, commands, config).state
  const limited = stepSimulation(state, { ...commands, botLimits: profile.botLimits }, config).state

  assert.deepEqual(limited.player, normal.player)
  assert.ok(Math.hypot(limited.bot.mvx, limited.bot.mvy) < Math.hypot(normal.bot.mvx, normal.bot.mvy))
  assert.ok(Math.hypot(limited.bot.mvx, limited.bot.mvy) <= profile.botLimits.maxSpeed + 1e-7)
})
