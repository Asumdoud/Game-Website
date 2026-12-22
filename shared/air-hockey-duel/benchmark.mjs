import { performance } from 'node:perf_hooks'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { chooseBotCommand, createBotMemory } from './controller.mjs'
import { createDuelConfig } from './config.mjs'
import { resolveDifficultyProfile } from './difficulty.mjs'
import { stepSimulation } from './physics.mjs'
import { createInitialState, startMatch, validateDuelState } from './state.mjs'

const CONTACT_EPSILON = 1
const MAX_DEFAULT_DRILL_TICKS = 20_000

function requireSafeInteger(value, label, { min = 0 } = {}) {
  if (!Number.isSafeInteger(value) || value < min) {
    throw new RangeError(`${label} must be a safe integer greater than or equal to ${min}`)
  }
  return value
}

function requireConfig(config) {
  if (!config?.table || !config?.puck || !config?.mallet || !config?.match) {
    throw new TypeError('config must be a duel configuration')
  }
  return config
}

function makeRandom(seed) {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let mixed = value
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000
  }
}

function trialSeedFor(seed, index) {
  return (Math.imul(seed >>> 0, 0x9e3779b1) + index + 1) >>> 0
}

function makeIncomingShot(config, random) {
  const { table, puck } = config
  const bounds = table.puckCenterBounds
  const openingMin = Math.max(bounds.xMin, table.goalXMin + puck.radius + 2)
  const openingMax = Math.min(bounds.xMax, table.goalXMax - puck.radius - 2)
  const targetX = openingMax > openingMin
    ? openingMin + random() * (openingMax - openingMin)
    : (table.goalXMin + table.goalXMax) / 2
  const speed = Math.min(puck.maxSpeed, 360 + random() * 180)
  const pvy = -speed
  const pvx = (random() * 2 - 1) * Math.min(65, speed * 0.15)
  const py = Math.min(bounds.yMax, table.playerHalf.yMax - puck.radius * 1.5)
  const approximateFlightTime = Math.max(0, py - table.yMin) / speed
  const px = Math.max(bounds.xMin, Math.min(bounds.xMax, targetX - pvx * approximateFlightTime))

  return { px, py, pvx, pvy, radius: puck.radius, spin: 0 }
}

function defaultDrillTickLimit(config) {
  const tableHeight = config.table.yMax - config.table.yMin
  const slowestScriptedSpeed = Math.max(1, Math.min(config.puck.maxSpeed, 360))
  return Math.min(
    MAX_DEFAULT_DRILL_TICKS,
    Math.max(120, Math.ceil((tableHeight * 4.5) / (slowestScriptedSpeed * config.fixedDt))),
  )
}

function reflectedY(y, centerY) {
  return 2 * centerY - y
}

function mirrorStateForBottomBot(state, config) {
  const reflect = (y) => reflectedY(y, config.table.centerY)
  return {
    ...state,
    puck: { ...state.puck, py: reflect(state.puck.py), pvy: -state.puck.pvy },
    bot: {
      mx: state.player.hx,
      my: reflect(state.player.hy),
      mvx: state.player.hvx,
      mvy: -state.player.hvy,
      radius: state.player.radius,
    },
    player: {
      hx: state.bot.mx,
      hy: reflect(state.bot.my),
      hvx: state.bot.mvx,
      hvy: -state.bot.mvy,
      radius: state.bot.radius,
    },
    score: { bot: state.score.player, player: state.score.bot },
    serveDirection: -state.serveDirection,
  }
}

function snapshotSweptContact(before, after, mallet, xKey, yKey) {
  const relativeStartX = before.puck.px - before.mallet[xKey]
  const relativeStartY = before.puck.py - before.mallet[yKey]
  const relativeEndX = after.puck.px - after.mallet[xKey]
  const relativeEndY = after.puck.py - after.mallet[yKey]
  const deltaX = relativeEndX - relativeStartX
  const deltaY = relativeEndY - relativeStartY
  const denominator = deltaX * deltaX + deltaY * deltaY
  const t = denominator === 0
    ? 0
    : Math.max(0, Math.min(1, -(relativeStartX * deltaX + relativeStartY * deltaY) / denominator))
  const distance = Math.hypot(relativeStartX + deltaX * t, relativeStartY + deltaY * t)
  const initialDistance = Math.hypot(relativeStartX, relativeStartY)
  const requiredDistance = before.puck.radius + mallet.radius
  return initialDistance > requiredDistance + CONTACT_EPSILON && distance <= requiredDistance + CONTACT_EPSILON
    ? distance
    : null
}

function newlyContactedSide(before, after, config, topLabel, bottomLabel) {
  const candidates = []
  const topDistance = snapshotSweptContact(
    { puck: before.puck, mallet: before.bot },
    { puck: after.puck, mallet: after.bot },
    before.bot,
    'mx',
    'my',
  )
  if (topDistance !== null) candidates.push({ side: topLabel, distance: topDistance })
  const bottomDistance = snapshotSweptContact(
    { puck: before.puck, mallet: before.player },
    { puck: after.puck, mallet: after.player },
    before.player,
    'hx',
    'hy',
  )
  if (bottomDistance !== null) candidates.push({ side: bottomLabel, distance: bottomDistance })
  candidates.sort((left, right) => left.distance - right.distance)
  return candidates[0]?.side ?? null
}

function scoreEvent(events) {
  return events.find((event) => event.type === 'goal') ?? null
}

function outcomeForGoal(goal, lastTouch) {
  if (goal.side === 'top' && lastTouch === 'bot') return 'own-goal'
  if (goal.side === 'top') return 'conceded'
  return 'scored'
}

function scenarioResult({ index, seed, shot, ticks, saved, attempts, completed, termination, goal, lastTouch }) {
  let outcome = 'unresolved'
  if (goal) outcome = outcomeForGoal(goal, lastTouch)
  else if (saved) outcome = 'saved-no-goal'
  return {
    trial: index + 1,
    seed,
    shot: { px: shot.px, py: shot.py, pvx: shot.pvx, pvy: shot.pvy },
    ticks,
    saved,
    attempts,
    completed,
    termination,
    outcome,
    goalSide: goal?.side ?? null,
    lastTouch,
  }
}

/**
 * Run reproducible top-bot incoming-shot trials through the production controller and physics.
 * `maxTicksPerTrial` is an optional safety bound useful for short diagnostic runs.
 */
export function runScriptedShotDrill({
  seed = 1,
  trials = 200,
  config = createDuelConfig(),
  maxTicksPerTrial,
  difficulty,
} = {}) {
  requireSafeInteger(seed, 'seed')
  requireSafeInteger(trials, 'trials', { min: 1 })
  requireConfig(config)
  const profile = difficulty === undefined ? null : resolveDifficultyProfile(difficulty, config)
  const tickLimit = maxTicksPerTrial ?? defaultDrillTickLimit(config)
  requireSafeInteger(tickLimit, 'maxTicksPerTrial', { min: 1 })

  let saves = 0
  let attempts = 0
  let completedTrials = 0
  let horizonLimitedTrials = 0
  let goals = 0
  let ownGoals = 0
  let concededGoals = 0
  let botScore = 0
  let opponentScore = 0
  let totalTicks = 0
  const scenarios = []

  for (let index = 0; index < trials; index += 1) {
    const trialSeed = trialSeedFor(seed, index)
    const random = makeRandom(trialSeed)
    const shot = makeIncomingShot(config, random)
    let state = {
      ...startMatch(createInitialState(config, trialSeed)),
      puck: shot,
    }
    let memory = createBotMemory(config, profile ?? undefined)
    let saved = false
    let trialAttempts = 0
    let lastTouch = null
    let goal = null
    let ticks = 0

    for (; ticks < tickLimit && !goal; ticks += 1) {
      const before = state
      const decision = chooseBotCommand(before, memory, config, profile ?? undefined)
      memory = decision.memory
      const result = stepSimulation(before, {
        botCommand: decision.command,
        ...(profile ? { botLimits: profile.botLimits } : {}),
        humanVelocityTarget: { vx: 0, vy: 0 },
      }, config)
      state = result.state
      goal = scoreEvent(result.events)
      if (goal) break

      const contact = newlyContactedSide(before, state, config, 'bot', 'opponent')
      if (contact) lastTouch = contact
      if (before.puck.py < config.table.centerY
        && state.puck.py >= config.table.centerY
        && state.puck.pvy > 0) {
        attempts += 1
        trialAttempts += 1
        if (!saved) {
          saved = true
          saves += 1
        }
      }
    }

    const completedTicks = Math.min(ticks + (goal ? 1 : 0), tickLimit)
    const completed = Boolean(goal)
    const termination = completed ? 'goal' : 'tick-limit'
    totalTicks += completedTicks
    if (completed) completedTrials += 1
    else horizonLimitedTrials += 1
    if (goal?.side === 'top') {
      concededGoals += 1
      opponentScore += 1
      if (lastTouch === 'bot') ownGoals += 1
    } else if (goal?.side === 'bottom') {
      goals += 1
      botScore += 1
    }
    scenarios.push(scenarioResult({
      index,
      seed: trialSeed,
      shot,
      ticks: completedTicks,
      saved,
      attempts: trialAttempts,
      completed,
      termination,
      goal,
      lastTouch,
    }))
  }

  return {
    ...(profile ? { difficulty: profile.id } : {}),
    seed,
    generator: 'seeded-linear-incoming-v1',
    trials,
    incoming: trials,
    saves,
    attempts,
    completedTrials,
    horizonLimitedTrials,
    goals,
    ownGoals,
    concededGoals,
    score: { bot: botScore, opponent: opponentScore },
    ticks: totalTicks,
    maxTicksPerTrial: tickLimit,
    scenarios,
  }
}

function mirrorSnapshot(state) {
  return {
    tick: state.tick,
    phase: state.phase,
    score: { ...state.score },
    puck: { ...state.puck },
    bot: { ...state.bot },
    player: { ...state.player },
    serveDirection: state.serveDirection,
  }
}

function defaultSelfPlayTickLimit(pointsToWin) {
  return Math.max(3_600, pointsToWin * 3_600)
}

/**
 * Run top and mirrored-bottom controller instances against one another. `maxTicks` and
 * `initialState` are optional deterministic hooks for bounded regression fixtures.
 */
export function runSelfPlay(options = {}) {
  const config = options.config ?? createDuelConfig()
  const seed = options.seed ?? 1
  const pointsToWin = options.pointsToWin ?? config.match.targetScore
  requireSafeInteger(seed, 'seed')
  requireSafeInteger(pointsToWin, 'pointsToWin', { min: 1 })
  requireConfig(config)
  const maxTicks = options.maxTicks ?? defaultSelfPlayTickLimit(pointsToWin)
  requireSafeInteger(maxTicks, 'maxTicks', { min: 1 })

  const matchConfig = pointsToWin === config.match.targetScore
    ? config
    : createDuelConfig({ ...config, match: { ...config.match, targetScore: pointsToWin } })
  let state = options.initialState
    ? validateDuelState(options.initialState, matchConfig)
    : createInitialState(matchConfig, seed)
  if (state.phase === 'ready') state = startMatch(state)
  if (state.phase !== 'playing') throw new RangeError('self-play initialState must be ready or playing')

  const mirrorInitialState = mirrorSnapshot(mirrorStateForBottomBot(state, matchConfig))
  let topMemory = createBotMemory(matchConfig)
  let bottomMemory = createBotMemory(matchConfig)
  let topAttempts = 0
  let bottomAttempts = 0
  let topGoals = 0
  let bottomGoals = 0
  let topOwnGoals = 0
  let bottomOwnGoals = 0
  let totalTicks = 0
  let lastTouch = null

  while (totalTicks < maxTicks
    && state.phase === 'playing'
    && state.score.bot < pointsToWin
    && state.score.player < pointsToWin) {
    const before = state
    const topDecision = chooseBotCommand(before, topMemory, matchConfig)
    topMemory = topDecision.memory
    const mirrored = mirrorStateForBottomBot(before, matchConfig)
    const bottomDecision = chooseBotCommand(mirrored, bottomMemory, matchConfig)
    bottomMemory = bottomDecision.memory
    const result = stepSimulation(before, {
      botCommand: topDecision.command,
      humanVelocityTarget: {
        vx: bottomDecision.command.vx,
        vy: -bottomDecision.command.vy,
      },
    }, matchConfig)
    state = result.state
    totalTicks += 1

    const goal = scoreEvent(result.events)
    if (goal) {
      if (goal.side === 'top') {
        bottomGoals += 1
        if (lastTouch === 'topBot') topOwnGoals += 1
      } else {
        topGoals += 1
        if (lastTouch === 'bottomBot') bottomOwnGoals += 1
      }
      lastTouch = null
      topMemory = createBotMemory(matchConfig)
      bottomMemory = createBotMemory(matchConfig)
      continue
    }

    const contact = newlyContactedSide(before, state, matchConfig, 'topBot', 'bottomBot')
    if (contact) lastTouch = contact
    if (before.puck.py <= matchConfig.table.centerY
      && state.puck.py > matchConfig.table.centerY
      && state.puck.pvy > 0) topAttempts += 1
    if (before.puck.py >= matchConfig.table.centerY
      && state.puck.py < matchConfig.table.centerY
      && state.puck.pvy < 0) bottomAttempts += 1
  }

  const completed = state.phase === 'finished'
    || state.score.bot >= pointsToWin
    || state.score.player >= pointsToWin
  return {
    seed,
    pointsToWin,
    ticks: totalTicks,
    maxTicks,
    completed,
    termination: completed ? 'points-to-win' : 'max-ticks',
    attempts: topAttempts + bottomAttempts,
    goals: topGoals + bottomGoals,
    ownGoals: topOwnGoals + bottomOwnGoals,
    attemptsByBot: { topBot: topAttempts, bottomBot: bottomAttempts },
    goalsByBot: { topBot: topGoals, bottomBot: bottomGoals },
    ownGoalsByBot: { topBot: topOwnGoals, bottomBot: bottomOwnGoals },
    score: { topBot: state.score.bot, bottomBot: state.score.player },
    mirrorInitialState,
  }
}

/** Return exact counts plus ratios with explicit nulls for zero denominators. */
export function summarizeBenchmark({ incoming, saves, attempts, goals, ownGoals }) {
  for (const [label, value] of Object.entries({ incoming, saves, attempts, goals, ownGoals })) {
    requireSafeInteger(value, label)
  }
  if (saves > incoming) throw new RangeError('saves cannot exceed incoming')
  if (goals > attempts) throw new RangeError('goals cannot exceed attempts')
  return {
    incoming,
    saves,
    saveRate: incoming === 0 ? null : saves / incoming,
    attempts,
    goals,
    shotAccuracy: attempts === 0 ? null : goals / attempts,
    ownGoals,
    selfGoalCount: ownGoals,
  }
}

/** Measure controller-plus-physics throughput separately from the recorded game run. */
export function measureHeadlessRate(config, ticks) {
  requireConfig(config)
  requireSafeInteger(ticks, 'ticks', { min: 1 })
  let state = startMatch(createInitialState(config, 1))
  let topMemory = createBotMemory(config)
  let bottomMemory = createBotMemory(config)
  const startedAt = performance.now()

  for (let index = 0; index < ticks; index += 1) {
    if (state.phase !== 'playing') {
      state = startMatch(createInitialState(config, index + 2))
      topMemory = createBotMemory(config)
      bottomMemory = createBotMemory(config)
    }
    const topDecision = chooseBotCommand(state, topMemory, config)
    topMemory = topDecision.memory
    const bottomDecision = chooseBotCommand(mirrorStateForBottomBot(state, config), bottomMemory, config)
    bottomMemory = bottomDecision.memory
    const result = stepSimulation(state, {
      botCommand: topDecision.command,
      humanVelocityTarget: { vx: bottomDecision.command.vx, vy: -bottomDecision.command.vy },
    }, config)
    state = result.state
  }

  const elapsedMilliseconds = Math.max(performance.now() - startedAt, Number.EPSILON)
  return ticks / (elapsedMilliseconds / 1_000)
}

function summarizeRuns({ seed, trials, drills, selfPlay, ticksPerSecond }) {
  const metrics = summarizeBenchmark({
    incoming: drills.incoming,
    saves: drills.saves,
    attempts: drills.attempts + selfPlay.attempts,
    goals: drills.goals + selfPlay.goals,
    ownGoals: drills.ownGoals + selfPlay.ownGoals,
  })
  return {
    seed,
    trials,
    ...metrics,
    score: { drills: drills.score, selfPlay: selfPlay.score },
    ticks: drills.ticks + selfPlay.ticks,
    ticksPerSecond,
    drills,
    selfPlay,
  }
}

export function runBenchmark({ seed = 1, trials = 200, config = createDuelConfig() } = {}) {
  requireSafeInteger(seed, 'seed')
  requireSafeInteger(trials, 'trials', { min: 1 })
  requireConfig(config)
  const drills = runScriptedShotDrill({ seed, trials, config })
  const selfPlay = runSelfPlay({ seed, pointsToWin: config.match.targetScore, config })
  const totalTicks = drills.ticks + selfPlay.ticks
  const ticksPerSecond = measureHeadlessRate(config, Math.max(1, totalTicks))
  return summarizeRuns({ seed, trials, drills, selfPlay, ticksPerSecond })
}

function parseCliArgs(args) {
  const options = { seed: 1, trials: 200 }
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index]
    if (flag !== '--seed' && flag !== '--trials') {
      throw new RangeError(`unknown argument: ${flag}`)
    }
    const rawValue = args[index + 1]
    if (rawValue === undefined || !/^-?\d+$/.test(rawValue)) {
      throw new RangeError(`${flag} requires an integer value`)
    }
    const value = Number(rawValue)
    if (flag === '--seed') options.seed = requireSafeInteger(value, 'seed')
    else options.trials = requireSafeInteger(value, 'trials', { min: 1 })
    index += 1
  }
  return options
}

const isDirectExecution = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectExecution) {
  try {
    const report = runBenchmark(parseCliArgs(process.argv.slice(2)))
    process.stdout.write(`${JSON.stringify(report)}\n`)
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 2
  }
}
