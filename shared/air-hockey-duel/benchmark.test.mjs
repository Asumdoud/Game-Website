import assert from 'node:assert/strict'
import test from 'node:test'

import { createDuelConfig } from './config.mjs'
import { createInitialState, startMatch } from './state.mjs'
import {
  runScriptedShotDrill,
  runSelfPlay,
  summarizeBenchmark,
} from './benchmark.mjs'

test('benchmark summaries keep explicit count denominators', () => {
  const report = summarizeBenchmark({ incoming: 4, saves: 3, attempts: 5, goals: 2, ownGoals: 1 })

  assert.equal(report.incoming, 4)
  assert.equal(report.saves, 3)
  assert.equal(report.saveRate, 3 / 4)
  assert.equal(report.attempts, 5)
  assert.equal(report.goals, 2)
  assert.equal(report.shotAccuracy, 2 / 5)
  assert.equal(report.ownGoals, 1)
  assert.equal(report.selfGoalCount, 1)
})

test('benchmark summaries represent zero denominators as null', () => {
  const report = summarizeBenchmark({ incoming: 0, saves: 0, attempts: 0, goals: 0, ownGoals: 0 })

  assert.equal(report.saveRate, null)
  assert.equal(report.shotAccuracy, null)
  assert.equal(report.incoming, 0)
  assert.equal(report.saves, 0)
  assert.equal(report.attempts, 0)
  assert.equal(report.goals, 0)
  assert.equal(report.ownGoals, 0)
})

test('same seeds reproduce drill and self-play metrics', () => {
  const config = createDuelConfig()
  const drillOptions = { seed: 29, trials: 3, config, maxTicksPerTrial: 360 }
  const firstDrill = runScriptedShotDrill(drillOptions)
  const secondDrill = runScriptedShotDrill(drillOptions)
  assert.deepEqual(secondDrill, firstDrill)

  const selfPlayOptions = { seed: 29, pointsToWin: 2, config, maxTicks: 480 }
  const firstSelfPlay = runSelfPlay(selfPlayOptions)
  const secondSelfPlay = runSelfPlay(selfPlayOptions)
  assert.deepEqual(secondSelfPlay, firstSelfPlay)
})

test('mirrored bottom-bot state reflects coordinates, velocities, roles and score', () => {
  const config = createDuelConfig()
  const starting = startMatch(createInitialState(config, 11))
  const initialState = {
    ...starting,
    score: { bot: 2, player: 5 },
    puck: {
      ...starting.puck,
      px: config.table.centerX + 18,
      py: config.table.centerY - 130,
      pvx: 70,
      pvy: -120,
    },
    bot: {
      ...starting.bot,
      mx: config.table.centerX - 30,
      my: config.table.botHalf.yMax - 45,
      mvx: 12,
      mvy: -20,
    },
    player: {
      ...starting.player,
      hx: config.table.centerX + 55,
      hy: config.table.playerHalf.yMin + 60,
      hvx: -8,
      hvy: 17,
    },
  }
  const result = runSelfPlay({
    seed: 11,
    pointsToWin: 99,
    config,
    maxTicks: 1,
    initialState,
  })
  const mirrored = result.mirrorInitialState
  const reflectY = (y) => 2 * config.table.centerY - y

  assert.equal(mirrored.puck.px, initialState.puck.px)
  assert.equal(mirrored.puck.py, reflectY(initialState.puck.py))
  assert.equal(mirrored.puck.pvx, initialState.puck.pvx)
  assert.equal(mirrored.puck.pvy, -initialState.puck.pvy)
  assert.equal(mirrored.bot.mx, initialState.player.hx)
  assert.equal(mirrored.bot.my, reflectY(initialState.player.hy))
  assert.equal(mirrored.bot.mvx, initialState.player.hvx)
  assert.equal(mirrored.bot.mvy, -initialState.player.hvy)
  assert.equal(mirrored.player.hx, initialState.bot.mx)
  assert.equal(mirrored.player.hy, reflectY(initialState.bot.my))
  assert.equal(mirrored.player.hvx, initialState.bot.mvx)
  assert.equal(mirrored.player.hvy, -initialState.bot.mvy)
  assert.deepEqual(mirrored.score, { bot: 5, player: 2 })
  assert.equal(mirrored.serveDirection, -initialState.serveDirection)
})

test('small seeded drill and self-play runs return auditable counts and bounds', () => {
  const config = createDuelConfig()
  const drill = runScriptedShotDrill({ seed: 42, trials: 3, config, maxTicksPerTrial: 360 })
  const selfPlay = runSelfPlay({ seed: 42, pointsToWin: 1, config, maxTicks: 480 })

  assert.equal(drill.incoming, 3)
  assert.equal(drill.scenarios.length, 3)
  assert.ok(drill.ticks > 0 && drill.ticks <= 3 * 360)
  assert.ok(drill.saves >= 0 && drill.saves <= drill.incoming)
  assert.ok(drill.attempts >= 0)
  assert.ok(drill.goals >= 0)
  assert.deepEqual(Object.keys(drill.score).sort(), ['bot', 'opponent'])

  assert.ok(selfPlay.ticks > 0 && selfPlay.ticks <= 480)
  assert.ok(selfPlay.attempts >= 0)
  assert.ok(selfPlay.goals >= 0)
  assert.ok(selfPlay.ownGoals >= 0)
  assert.deepEqual(Object.keys(selfPlay.score).sort(), ['bottomBot', 'topBot'])
  assert.equal(selfPlay.seed, 42)
})

test('scripted drills count every offensive crossing but only one save per incoming trial', () => {
  const drill = runScriptedShotDrill({
    seed: 42,
    trials: 200,
    config: createDuelConfig(),
    maxTicksPerTrial: 1_800,
  })

  assert.equal(drill.incoming, 200)
  assert.equal(drill.saves, 169)
  assert.equal(drill.attempts, 318)
  assert.equal(drill.completedTrials, 98)
  assert.equal(drill.horizonLimitedTrials, 102)
  assert.equal(drill.maxTicksPerTrial, 1_800)
  assert.equal(drill.scenarios.reduce((sum, scenario) => sum + scenario.attempts, 0), 318)
  assert.equal(drill.scenarios.filter((scenario) => scenario.attempts > 1).length, 84)
  assert.equal(drill.scenarios.filter((scenario) => scenario.saved).length, 169)

  const goalCompleted = drill.scenarios.filter((scenario) => scenario.termination === 'goal')
  assert.equal(goalCompleted.length, 98)
  assert.ok(goalCompleted.every((scenario) => scenario.completed && scenario.goalSide !== null))

  const horizonLimited = drill.scenarios.filter((scenario) => scenario.termination === 'tick-limit')
  assert.equal(horizonLimited.length, 102)
  assert.equal(horizonLimited.filter((scenario) => scenario.saved).length, 83)
  assert.equal(horizonLimited.filter((scenario) => !scenario.saved).length, 19)
  assert.ok(horizonLimited.some((scenario) => scenario.attempts > 0))
  assert.ok(horizonLimited.every((scenario) => (
    !scenario.completed && scenario.goalSide === null && scenario.ticks === 1_800
  )))
  const savedNoGoal = horizonLimited.filter((scenario) => scenario.outcome === 'saved-no-goal')
  assert.equal(savedNoGoal.length, 83)
  assert.ok(savedNoGoal.every((scenario) => !scenario.completed && scenario.termination === 'tick-limit'))
})
