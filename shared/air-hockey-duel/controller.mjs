import { createVelocityFilter, updateVelocityFilter } from './smoother.mjs'
import { predictLineCrossings } from './predictor.mjs'
import {
  createContactTarget,
  planSafeDetour,
  targetVelocityForWaypoint,
  timeToTarget,
} from './actuator.mjs'
import {
  deterministicDifficultyNoise,
  resolveDifficultyProfile,
} from './difficulty.mjs'
import { createPuckForecaster } from './physics.mjs'

const STRATEGIES = new Set(['HOME', 'INTERCEPT', 'CLEAR', 'BANK_ATTACK'])
const GEOMETRY_EPSILON = 1e-8
const MAX_INTERCEPT_REACH_STEPS = 240

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function normalize(x, y) {
  const length = Math.hypot(x, y)
  if (!Number.isFinite(length) || length === 0) return { x: 0, y: 1 }
  return { x: x / length, y: y / length }
}

function pointSegmentDistance(point, start, end) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y)
  const progress = clamp(
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared,
    0,
    1,
  )
  return Math.hypot(
    point.x - (start.x + progress * dx),
    point.y - (start.y + progress * dy),
  )
}

function botCenterBounds(config) {
  return {
    xMin: config.table.xMin + config.mallet.radius,
    xMax: config.table.xMax - config.mallet.radius,
    yMin: Math.max(config.table.yMin, config.table.botHalf.yMin) + config.mallet.radius,
    yMax: Math.min(config.table.yMax, config.table.botHalf.yMax) - config.mallet.radius,
  }
}

function boundedContactTarget(puck, shotNormal, config) {
  const contact = createContactTarget(puck, shotNormal, config)
  const bounds = botCenterBounds(config)
  const gap = config.mallet.contactGap
    ?? config.controller.contactGap
    ?? config.mallet.safetyMargin
  const offset = puck.radius + config.mallet.radius + gap
  const insideBounds = (point) => point.x >= bounds.xMin - GEOMETRY_EPSILON
    && point.x <= bounds.xMax + GEOMETRY_EPSILON
    && point.y >= bounds.yMin - GEOMETRY_EPSILON
    && point.y <= bounds.yMax + GEOMETRY_EPSILON
  if (insideBounds(contact)) {
    return { ...contact, shotNormal: normalize(shotNormal.x, shotNormal.y) }
  }

  const preferredX = contact.x - puck.px
  const preferredY = contact.y - puck.py
  const candidates = []
  const addAngle = (angle) => {
    const candidate = {
      x: puck.px + Math.cos(angle) * offset,
      y: puck.py + Math.sin(angle) * offset,
    }
    if (insideBounds(candidate)) candidates.push(candidate)
  }

  for (const x of [bounds.xMin, bounds.xMax]) {
    const ratio = (x - puck.px) / offset
    if (ratio >= -1 && ratio <= 1) {
      const angle = Math.acos(clamp(ratio, -1, 1))
      addAngle(angle)
      addAngle(-angle)
    }
  }
  for (const y of [bounds.yMin, bounds.yMax]) {
    const ratio = (y - puck.py) / offset
    if (ratio >= -1 && ratio <= 1) {
      const angle = Math.asin(clamp(ratio, -1, 1))
      addAngle(angle)
      addAngle(Math.PI - angle)
    }
  }
  const selected = candidates.sort((a, b) => {
    const aAlignment = ((a.x - puck.px) * preferredX) + ((a.y - puck.py) * preferredY)
    const bAlignment = ((b.x - puck.px) * preferredX) + ((b.y - puck.py) * preferredY)
    return bAlignment - aAlignment
  })[0]
  if (!selected) return null

  const adjustedNormal = normalize(puck.px - selected.x, puck.py - selected.y)
  const followThroughSpeed = Math.hypot(contact.followThrough.vx, contact.followThrough.vy)
  return {
    ...selected,
    shotNormal: adjustedNormal,
    followThrough: {
      vx: adjustedNormal.x * followThroughSpeed,
      vy: adjustedNormal.y * followThroughSpeed,
    },
  }
}

export function createBotMemory(config, difficulty) {
  if (!config?.smoother) throw new TypeError('config with smoother settings is required')
  const memory = {
    strategy: 'HOME',
    stateTicks: 0,
    smoother: createVelocityFilter({
      alpha: config.smoother.alpha,
      spinAlpha: config.smoother.spinAlpha,
    }),
  }
  if (difficulty === undefined) return memory

  const difficultyId = typeof difficulty === 'string' ? difficulty : difficulty.id
  const profile = resolveDifficultyProfile(difficultyId, config)
  return { ...memory, difficultyId: profile.id, observationHistory: [] }
}

export function homeGuardPoint(puck, config) {
  const { table, mallet, controller } = config
  const goalX = table.centerX
  const goalY = table.yMin
  const creaseY = clamp(
    table.botHalf.yMax - controller.creaseDepth,
    table.botHalf.yMin + mallet.radius,
    table.botHalf.yMax - mallet.radius,
  )
  const denominator = goalY - puck.py
  let x = table.centerX
  if (Math.abs(denominator) > 1e-9) {
    const t = (creaseY - puck.py) / denominator
    if (Number.isFinite(t)) x = puck.px + (goalX - puck.px) * t
  }
  return {
    x: clamp(x, table.xMin + mallet.radius, table.xMax - mallet.radius),
    y: creaseY,
  }
}

function creaseY(config) {
  const { table, mallet, controller } = config
  return clamp(
    table.botHalf.yMax - controller.creaseDepth,
    table.botHalf.yMin + mallet.radius,
    table.botHalf.yMax - mallet.radius,
  )
}

function incomingCreaseCrossings(state, velocity, config) {
  if (velocity.vy >= 0 || Math.hypot(velocity.vx, velocity.vy) === 0) return []
  const prediction = predictLineCrossings(
    { ...state.puck, pvx: velocity.vx, pvy: velocity.vy },
    { axis: 'y', value: creaseY(config) },
    config,
  )
  if (prediction.overflow) return []
  return prediction.crossings.filter((crossing) => crossing.incomingVelocity.vy < 0)
}

function interceptCandidates(state, velocity, config, limits = config.mallet) {
  return incomingCreaseCrossings(state, velocity, config).map((crossing) => {
    // Return the puck down-table. That puts the contact point on the goal side
    // of the crossing and gives the mallet a defensive, nonzero follow-through.
    const contact = boundedContactTarget(
      { ...state.puck, px: crossing.x, py: crossing.y },
      { x: 0, y: 1 },
      config,
    )
    if (!contact) return null
    const bounds = botCenterBounds(config)
    const approachOffset = (state.puck.radius + state.bot.radius) * 0.5
    const target = {
      x: clamp(crossing.x, bounds.xMin, bounds.xMax),
      y: clamp(crossing.y + approachOffset, bounds.yMin, bounds.yMax),
    }
    return {
      ...crossing,
      target,
      followThrough: contact.followThrough,
      tMallet: timeToTarget(state.bot, target, limits),
      shotNormal: contact.shotNormal,
    }
  }).filter(Boolean)
}

function earliestInterceptCandidate(state, velocity, config) {
  return interceptCandidates(state, velocity, config)
    .sort((a, b) => a.tHit - b.tHit)[0] ?? null
}

function sweptContactWithinFraction(startPuck, endPuck, startBot, endBot, fraction) {
  const relativeStart = {
    x: startPuck.px - startBot.mx,
    y: startPuck.py - startBot.my,
  }
  const fullRelativeEnd = {
    x: endPuck.px - endBot.mx,
    y: endPuck.py - endBot.my,
  }
  const relativeEnd = {
    x: relativeStart.x + (fullRelativeEnd.x - relativeStart.x) * fraction,
    y: relativeStart.y + (fullRelativeEnd.y - relativeStart.y) * fraction,
  }
  return pointSegmentDistance({ x: 0, y: 0 }, relativeStart, relativeEnd)
    <= startPuck.radius + startBot.radius + GEOMETRY_EPSILON
}

function createPuckForecast(state, velocity, config) {
  const segments = []
  const initialPuck = { ...state.puck, pvx: velocity.vx, pvy: velocity.vy }
  const stepPuck = createPuckForecaster(initialPuck, config)
  let goalReached = false

  return (index) => {
    while (segments.length <= index && segments.length < MAX_INTERCEPT_REACH_STEPS && !goalReached) {
      const start = segments.length === 0 ? initialPuck : segments.at(-1).end
      const step = stepPuck()
      segments.push({ start, end: step.puck, goal: step.goal })
      goalReached = Boolean(step.goal)
    }
    return segments[index] ?? null
  }
}

function canReachIntercept(state, candidate, config, botLimits, forecastStep, stepBudget) {
  if (state.phase !== 'playing') return { reachable: false, stepsUsed: 0 }
  const dt = config.fixedDt
  const requiredSteps = Math.ceil(Math.max(0, candidate.tHit) / dt)
  if (requiredSteps > stepBudget) return { reachable: false, stepsUsed: stepBudget }

  let bot = state.bot
  if (Math.hypot(state.puck.px - bot.mx, state.puck.py - bot.my)
    <= state.puck.radius + bot.radius + GEOMETRY_EPSILON) {
    return { reachable: true, stepsUsed: 0 }
  }

  let elapsed = 0
  for (let stepsUsed = 0; stepsUsed < requiredSteps; stepsUsed += 1) {
    const remaining = candidate.tHit - elapsed
    const fraction = Math.min(1, Math.max(0, remaining / dt))
    const command = targetVelocityForWaypoint(bot, candidate.target, config.mallet, dt)
    const nextBotPosition = predictMalletStep({ bot }, command, config, botLimits)
    const puckStep = forecastStep(stepsUsed)
    if (!puckStep) return { reachable: false, stepsUsed: stepsUsed + 1 }
    if (puckStep.goal) {
      return { reachable: false, stepsUsed: stepsUsed + 1 }
    }
    if (sweptContactWithinFraction(
      puckStep.start,
      puckStep.end,
      bot,
      { ...bot, mx: nextBotPosition.x, my: nextBotPosition.y },
      fraction,
    )) {
      return { reachable: true, stepsUsed: stepsUsed + 1 }
    }

    bot = {
      ...bot,
      mx: nextBotPosition.x,
      my: nextBotPosition.y,
      mvx: nextBotPosition.vx,
      mvy: nextBotPosition.vy,
    }
    elapsed += dt
  }
  return { reachable: false, stepsUsed: requiredSteps }
}

function reachableInterceptCandidate(state, velocity, config, minimumSpeed, botLimits = config.mallet) {
  if (Math.hypot(velocity.vx, velocity.vy) < minimumSpeed) return null
  let remainingSteps = MAX_INTERCEPT_REACH_STEPS
  const candidates = interceptCandidates(state, velocity, config, botLimits)
    .filter((candidate) => candidate.tMallet <= candidate.tHit + GEOMETRY_EPSILON)
    .sort((a, b) => a.tHit - b.tHit)
  const forecastStep = createPuckForecast(state, velocity, config)

  for (const candidate of candidates) {
    const result = canReachIntercept(state, candidate, config, botLimits, forecastStep, remainingSteps)
    remainingSteps -= result.stepsUsed
    if (result.reachable) return candidate
    if (remainingSteps <= 0) return null
  }
  return null
}

function isOwnHalfPuck(state, config) {
  return state.puck.py <= config.table.botHalf.yMax
}

function stateAfterTransition(strategy, stateTicks, interceptCandidate = null) {
  return {
    strategy,
    stateTicks,
    ...(interceptCandidate ? { interceptCandidate } : {}),
  }
}

function selectHystereticStrategy(state, velocity, memory, config, botLimits = config.mallet) {
  const controller = config.controller
  const previousStrategy = STRATEGIES.has(memory?.strategy) ? memory.strategy : 'HOME'
  const previousTicks = Number.isInteger(memory?.stateTicks) && memory.stateTicks >= 0
    ? memory.stateTicks
    : 0
  const speed = Math.hypot(velocity.vx, velocity.vy)
  const incoming = incomingCreaseCrossings(state, velocity, config)
  const threatening = incoming.length > 0 && velocity.vy < 0
  const reachableIntercept = threatening
    ? reachableInterceptCandidate(state, velocity, config, controller.interceptEnterSpeed, botLimits)
    : null

  // A genuinely reachable incoming shot is urgent; the ordinary minimum hold
  // must never keep a lower-priority CLEAR or BANK_ATTACK command in control.
  if (reachableIntercept) {
    return stateAfterTransition(
      'INTERCEPT',
      previousStrategy === 'INTERCEPT' ? previousTicks + 1 : 1,
      reachableIntercept,
    )
  }

  const ownHalf = isOwnHalfPuck(state, config)
  const stillIntercepting = previousStrategy === 'INTERCEPT'
    && threatening
    && speed >= controller.interceptExitSpeed
  const stillClearing = previousStrategy === 'CLEAR'
    && ownHalf
    && speed <= controller.clearExitSpeed
  const attackExitY = config.table.playerHalf.yMin + controller.attackExitMargin
  const stillAttacking = previousStrategy === 'BANK_ATTACK' && state.puck.py < attackExitY

  let desiredStrategy
  if (stillIntercepting) {
    desiredStrategy = 'INTERCEPT'
  } else if (stillClearing) {
    desiredStrategy = 'CLEAR'
  } else if (ownHalf && speed <= controller.clearEnterSpeed) {
    desiredStrategy = 'CLEAR'
  } else if (stillAttacking) {
    desiredStrategy = 'BANK_ATTACK'
  } else {
    const attackEntryY = config.table.botHalf.yMax - controller.attackEnterMargin
    const incomingThreat = threatening && speed >= controller.interceptExitSpeed
    desiredStrategy = ownHalf && state.puck.py <= attackEntryY && !incomingThreat
      ? 'BANK_ATTACK'
      : 'HOME'
  }

  const nextStrategy = desiredStrategy !== previousStrategy && previousTicks < controller.stateHoldTicks
    && !(desiredStrategy === 'CLEAR' && previousStrategy === 'BANK_ATTACK')
    ? previousStrategy
    : desiredStrategy
  const nextStateTicks = nextStrategy === previousStrategy ? previousTicks + 1 : 1
  const heldInterceptCandidate = nextStrategy === 'INTERCEPT' && !reachableIntercept
    && speed >= controller.interceptExitSpeed && speed < controller.interceptEnterSpeed
    ? reachableInterceptCandidate(state, velocity, config, controller.interceptExitSpeed, botLimits)
    : null
  return stateAfterTransition(nextStrategy, nextStateTicks, heldInterceptCandidate)
}

function clearShotNormal(state, config) {
  const width = config.table.xMax - config.table.xMin
  const horizontal = clamp(
    (config.table.centerX - state.puck.px) / (width / 2),
    -0.35,
    0.35,
  )
  return normalize(horizontal, 1)
}

function attackCorners(state, config) {
  const { table } = config
  const puckRadius = state.puck.radius
  const human = { x: state.player.hx, y: state.player.hy }
  const puckCenter = { x: state.puck.px, y: state.puck.py }
  return [
    { x: table.goalXMin + puckRadius, y: table.yMax },
    { x: table.goalXMax - puckRadius, y: table.yMax },
  ].map((corner) => {
    const clearance = pointSegmentDistance(human, puckCenter, corner)
    return { corner, clearance }
  })
}

function reflectedBank(state, corner, side, config) {
  const bounds = config.table.puckCenterBounds
  const wallX = side === 'left' ? bounds.xMin : bounds.xMax
  const restitution = config.puck.wallRestitution
  if (restitution <= GEOMETRY_EPSILON) return null
  const reflectedX = wallX + ((wallX - corner.x) / restitution)
  const dx = reflectedX - state.puck.px
  if (Math.abs(dx) < GEOMETRY_EPSILON) return null
  const fraction = (wallX - state.puck.px) / dx
  if (fraction <= 0 || fraction >= 1) return null
  const bounce = {
    x: wallX,
    y: state.puck.py + ((corner.y - state.puck.py) * fraction),
  }
  if (bounce.y < bounds.yMin || bounce.y > bounds.yMax) return null
  const human = { x: state.player.hx, y: state.player.hy }
  const puckCenter = { x: state.puck.px, y: state.puck.py }
  const clearance = Math.min(
    pointSegmentDistance(human, puckCenter, bounce),
    pointSegmentDistance(human, bounce, corner),
  )
  return {
    side,
    bounce,
    corner,
    clearance,
    normal: normalize(dx, corner.y - state.puck.py),
  }
}

function chooseAttackShot(state, config) {
  const corners = attackCorners(state, config)
  const coveredDistance = state.player.radius + state.puck.radius + config.mallet.safetyMargin
  const openCorners = corners.filter(({ clearance }) => clearance > coveredDistance)
  if (openCorners.length > 0) {
    const selected = openCorners.sort((a, b) => b.clearance - a.clearance)[0]
    return { normal: normalize(selected.corner.x - state.puck.px, selected.corner.y - state.puck.py), path: 'direct' }
  }

  const banks = corners.flatMap(({ corner }) => ['left', 'right']
    .map((side) => reflectedBank(state, corner, side, config))
    .filter(Boolean))
  if (banks.length > 0) {
    const selected = banks.sort((a, b) => b.clearance - a.clearance)[0]
    return { normal: selected.normal, path: 'bank' }
  }

  const selected = corners.sort((a, b) => b.clearance - a.clearance)[0]
  return { normal: normalize(selected.corner.x - state.puck.px, selected.corner.y - state.puck.py), path: 'direct' }
}

function commandForStrategy(strategy, state, velocity, spin, config, interceptCandidate = null) {
  if (strategy === 'INTERCEPT') {
    if (interceptCandidate) {
      return {
        target: interceptCandidate.target,
        followThrough: interceptCandidate.followThrough,
        reason: 'reachable incoming intercept',
        tHit: interceptCandidate.tHit,
        tMallet: interceptCandidate.tMallet,
      }
    }
    const fallback = homeGuardPoint(state.puck, config)
    const crossing = earliestInterceptCandidate(state, velocity, config)
    return {
      target: fallback,
      followThrough: null,
      reason: 'defensive fallback',
      tHit: crossing?.tHit ?? null,
      tMallet: crossing?.tMallet ?? timeToTarget(state.bot, fallback, config.mallet),
    }
  }

  if (strategy === 'CLEAR') {
    const contact = boundedContactTarget(state.puck, clearShotNormal(state, config), config)
    if (!contact) {
      const target = homeGuardPoint(state.puck, config)
      return {
        target,
        followThrough: null,
        reason: 'clear contact unavailable; guard crease',
        tHit: null,
        tMallet: timeToTarget(state.bot, target, config.mallet),
      }
    }
    return {
      target: { x: contact.x, y: contact.y },
      followThrough: contact.followThrough,
      reason: 'clear toward the opponent half',
      tHit: null,
      tMallet: timeToTarget(state.bot, contact, config.mallet),
      shotNormal: contact.shotNormal,
      goalY: config.table.yMax,
    }
  }

  if (strategy === 'BANK_ATTACK') {
    const shot = chooseAttackShot(state, config)
    const contact = boundedContactTarget(state.puck, shot.normal, config)
    if (!contact) {
      const target = homeGuardPoint(state.puck, config)
      return {
        target,
        followThrough: null,
        reason: 'attack contact unavailable; guard crease',
        tHit: null,
        tMallet: timeToTarget(state.bot, target, config.mallet),
        attackPath: shot.path,
        goalY: config.table.yMax,
      }
    }
    return {
      target: { x: contact.x, y: contact.y },
      followThrough: contact.followThrough,
      reason: shot.path === 'bank' ? 'single-wall bank attack' : 'direct open-corner attack',
      tHit: null,
      tMallet: timeToTarget(state.bot, contact, config.mallet),
      attackPath: shot.path,
      shotNormal: contact.shotNormal,
      goalY: config.table.yMax,
    }
  }

  const target = homeGuardPoint(state.puck, config)
  const crossing = earliestInterceptCandidate(state, velocity, config)
  return {
    target,
    followThrough: null,
    reason: 'guard crease',
    tHit: crossing?.tHit ?? null,
    tMallet: crossing?.tMallet ?? timeToTarget(state.bot, target, config.mallet),
    estimatedSpin: spin,
  }
}

function limitVector(vx, vy, maximum) {
  const speed = Math.hypot(vx, vy)
  if (speed <= maximum || speed === 0) return { vx, vy }
  const scale = maximum / speed
  return { vx: vx * scale, vy: vy * scale }
}

function limitForStoppingDistance(position, minimum, maximum, velocity, acceleration) {
  if (velocity > 0) {
    return Math.min(velocity, Math.sqrt(Math.max(0, 2 * acceleration * (maximum - position))))
  }
  if (velocity < 0) {
    return Math.max(velocity, -Math.sqrt(Math.max(0, 2 * acceleration * (position - minimum))))
  }
  return velocity
}

// Mirror the physics layer's capped mallet step so the final safety decision
// is made against the displacement the engine will actually apply this tick.
function predictMalletStep(state, command, config, limits = config.mallet) {
  const { table } = config
  const bot = state.bot
  const xMin = table.xMin + bot.radius
  const xMax = table.xMax - bot.radius
  const yMin = Math.max(table.yMin, table.botHalf.yMin) + bot.radius
  const yMax = Math.min(table.yMax, table.botHalf.yMax) - bot.radius
  const desiredVelocity = limitVector(command.vx, command.vy, limits.maxSpeed)
  const desired = {
    vx: limitForStoppingDistance(bot.mx, xMin, xMax, desiredVelocity.vx, limits.maxAcceleration),
    vy: limitForStoppingDistance(bot.my, yMin, yMax, desiredVelocity.vy, limits.maxAcceleration),
  }
  const current = { vx: bot.mvx, vy: bot.mvy }
  const delta = limitVector(
    desired.vx - current.vx,
    desired.vy - current.vy,
    limits.maxAcceleration * config.fixedDt,
  )
  const velocity = limitVector(current.vx + delta.vx, current.vy + delta.vy, limits.maxSpeed)
  return {
    x: clamp(bot.mx + velocity.vx * config.fixedDt, xMin, xMax),
    y: clamp(bot.my + velocity.vy * config.fixedDt, yMin, yMax),
    vx: velocity.vx,
    vy: velocity.vy,
  }
}

function puckPositionAfterTick(state, config) {
  const drag = config.puck.drag
  const velocityDecay = drag <= 1e-12 ? 1 : Math.exp(-drag * config.fixedDt)
  const travelFactor = drag <= 1e-12
    ? config.fixedDt
    : -Math.expm1(-drag * config.fixedDt) / drag
  const position = {
    x: state.puck.px + state.puck.pvx * travelFactor,
    y: state.puck.py + state.puck.pvy * travelFactor,
    vx: state.puck.pvx * velocityDecay,
    vy: state.puck.pvy * velocityDecay,
  }
  const bounds = config.table.puckCenterBounds
  if (position.x < bounds.xMin || position.x > bounds.xMax
    || position.y < bounds.yMin || position.y > bounds.yMax) return null
  return position
}

function sweptClearanceForCommand(state, command, config, requiredClearance) {
  const nextBot = predictMalletStep(state, command, config)
  const nextPuck = puckPositionAfterTick(state, config)
  if (!nextPuck) {
    return { clearanceMargin: -Infinity, stoppingMargin: -Infinity, sweptSafe: false, preservesClearance: false }
  }
  const relativeStart = {
    x: state.bot.mx - state.puck.px,
    y: state.bot.my - state.puck.py,
  }
  const relativeEnd = { x: nextBot.x - nextPuck.x, y: nextBot.y - nextPuck.y }
  const minimumDistance = pointSegmentDistance({ x: 0, y: 0 }, relativeStart, relativeEnd)
  const terminalDistance = Math.hypot(relativeEnd.x, relativeEnd.y)
  const relativeVelocity = {
    vx: nextBot.vx - nextPuck.vx,
    vy: nextBot.vy - nextPuck.vy,
  }
  const closingSpeed = terminalDistance > 0
    ? Math.max(0, -((relativeEnd.x * relativeVelocity.vx) + (relativeEnd.y * relativeVelocity.vy)) / terminalDistance)
    : Infinity
  const stoppingDistance = (closingSpeed ** 2) / (2 * config.mallet.maxAcceleration)
  const clearanceMargin = minimumDistance - requiredClearance
  const stoppingMargin = terminalDistance - requiredClearance - stoppingDistance
  const sweptSafe = clearanceMargin >= -1e-7
  return {
    clearanceMargin,
    stoppingMargin,
    sweptSafe,
    preservesClearance: sweptSafe && stoppingMargin >= -1e-7,
  }
}

function commandCandidate(state, target, config, requiredClearance) {
  const command = targetVelocityForWaypoint(state.bot, target, config.mallet, config.fixedDt)
  const safety = sweptClearanceForCommand(state, command, config, requiredClearance)
  return { target, command, ...safety }
}

function retreatCandidates(state, config, clearance) {
  const xMin = config.table.xMin + config.mallet.radius
  const xMax = config.table.xMax - config.mallet.radius
  const yMin = config.table.botHalf.yMin + config.mallet.radius
  const yMax = config.table.botHalf.yMax - config.mallet.radius
  const bot = state.bot
  const awayY = clamp(yMax, yMin, yMax)
  const sideOffset = clearance * 1.5
  const candidates = [
    { x: bot.mx, y: awayY },
    { x: bot.mx, y: bot.my },
    { x: xMin, y: bot.my },
    { x: xMax, y: bot.my },
    { x: clamp(state.puck.px - sideOffset, xMin, xMax), y: bot.my },
    { x: clamp(state.puck.px + sideOffset, xMin, xMax), y: bot.my },
  ]
  const radialX = bot.mx - state.puck.px
  const radialY = bot.my - state.puck.py
  const radialLength = Math.hypot(radialX, radialY)
  if (radialLength > 0) {
    const unitX = radialX / radialLength
    const unitY = radialY / radialLength
    const tangentOffset = clearance * 2
    candidates.push(
      {
        x: clamp(bot.mx - unitY * tangentOffset, xMin, xMax),
        y: clamp(bot.my + unitX * tangentOffset, yMin, yMax),
      },
      {
        x: clamp(bot.mx + unitY * tangentOffset, xMin, xMax),
        y: clamp(bot.my - unitX * tangentOffset, yMin, yMax),
      },
      {
        x: clamp(state.puck.px + unitX * sideOffset, xMin, xMax),
        y: clamp(state.puck.py + unitY * sideOffset, yMin, yMax),
      },
    )
  }
  return candidates
}

function enforceOwnGoalDetour(state, decision, config) {
  if (state.puck.py >= state.bot.my) {
    return { ...decision, safe: true }
  }

  const clearance = state.puck.radius + state.bot.radius + config.mallet.safetyMargin
  const goalSideContact = { x: state.puck.px, y: state.puck.py - clearance }
  const route = planSafeDetour(state.bot, state.puck, goalSideContact, config)
  const routeCandidates = route.safe
    ? route.waypoints.map((waypoint) => commandCandidate(state, waypoint, config, clearance))
    : []
  const safeRouteCandidate = routeCandidates.find((candidate) => candidate.preservesClearance)
  if (safeRouteCandidate) {
    return {
      ...decision,
      target: safeRouteCandidate.target,
      command: safeRouteCandidate.command,
      followThrough: null,
      safe: true,
      trajectorySafe: true,
      reason: 'own-goal detour',
    }
  }

  // If the geometric contact route is unavailable, first brake/turn using
  // reachable capped commands. The controller rechecks this swept segment on
  // every tick; it never claims a route safe merely because its target is far
  // from the puck.
  const fallbacks = retreatCandidates(state, config, clearance)
    .map((target) => commandCandidate(state, target, config, clearance))
  const safeFallback = fallbacks
    .filter((candidate) => candidate.preservesClearance)
    .sort((a, b) => Math.min(b.clearanceMargin, b.stoppingMargin) - Math.min(a.clearanceMargin, a.stoppingMargin))[0]
  const immediateSafeFallback = fallbacks
    .filter((candidate) => candidate.sweptSafe)
    .sort((a, b) => Math.min(b.clearanceMargin, b.stoppingMargin) - Math.min(a.clearanceMargin, a.stoppingMargin))[0]
  const selected = safeFallback ?? immediateSafeFallback
    ?? fallbacks.sort((a, b) => Math.min(b.clearanceMargin, b.stoppingMargin) - Math.min(a.clearanceMargin, a.stoppingMargin))[0]
  const retreatY = clamp(
    config.table.botHalf.yMax - config.mallet.radius,
    config.table.botHalf.yMin + config.mallet.radius,
    config.table.botHalf.yMax - config.mallet.radius,
  )
  return {
    ...decision,
    target: selected?.target ?? { x: state.bot.mx, y: retreatY },
    command: selected?.command,
    followThrough: null,
    safe: false,
    trajectorySafe: selected?.sweptSafe ?? false,
    reason: 'own-goal retreat',
  }
}

function difficultyConfig(config, profile) {
  if (!profile) return config
  return {
    ...config,
    mallet: { ...config.mallet, ...profile.botLimits },
    controller: { ...config.controller, ...profile.controller },
  }
}

function observedStateForDifficulty(state, memory, profile, config) {
  const currentTick = Number.isSafeInteger(state.tick) && state.tick >= 0
    ? state.tick
    : (memory.observationHistory.at(-1)?.tick ?? -1) + 1
  const history = (memory.observationHistory ?? [])
    .filter((sample) => sample.tick !== currentTick)
    .concat({
      tick: currentTick,
      puck: {
        px: state.puck.px,
        py: state.puck.py,
        pvx: state.puck.pvx,
        pvy: state.puck.pvy,
        spin: state.puck.spin,
      },
    })
    .slice(-(profile.reactionDelayTicks + 1))
  const targetTick = currentTick - profile.reactionDelayTicks
  let sample = history[0]
  for (const candidate of history) {
    if (candidate.tick > targetTick) break
    sample = candidate
  }

  const bounds = config.table.puckCenterBounds
  const puck = {
    ...state.puck,
    ...sample.puck,
    px: clamp(
      sample.puck.px + deterministicDifficultyNoise(currentTick, 'x', profile.observationNoise),
      bounds.xMin,
      bounds.xMax,
    ),
    py: clamp(
      sample.puck.py + deterministicDifficultyNoise(currentTick, 'y', profile.observationNoise),
      bounds.yMin,
      bounds.yMax,
    ),
  }
  return { state: { ...state, puck }, history }
}

export function chooseBotCommand(state, memory, config, difficulty) {
  if (!config) throw new TypeError('config is required')
  const profile = difficulty === undefined
    ? null
    : resolveDifficultyProfile(typeof difficulty === 'string' ? difficulty : difficulty.id, config)
  let currentMemory = memory ?? createBotMemory(config, profile ?? undefined)
  if (profile && currentMemory.difficultyId !== profile.id) {
    currentMemory = createBotMemory(config, profile)
  }
  const activeConfig = difficultyConfig(config, profile)
  const observation = profile
    ? observedStateForDifficulty(state, currentMemory, profile, config)
    : { state, history: null }
  const observedState = observation.state
  const estimate = updateVelocityFilter(
    currentMemory.smoother,
    observedState.puck,
    config.table.puckCenterBounds,
    { bounceEpsilon: config.smoother.bounceEpsilon },
  )
  const transition = selectHystereticStrategy(
    observedState,
    estimate.velocity,
    currentMemory,
    activeConfig,
    profile?.botLimits ?? activeConfig.mallet,
  )
  const decision = commandForStrategy(
    transition.strategy,
    observedState,
    estimate.velocity,
    estimate.spin,
    activeConfig,
    transition.interceptCandidate,
  )
  // The own-goal rule is intentionally after state selection and command
  // selection: no strategy or hold state can bypass this final guard.
  const safe = enforceOwnGoalDetour(state, decision, activeConfig)
  const command = safe.command ?? targetVelocityForWaypoint(
    state.bot,
    safe.target,
    activeConfig.mallet,
    config.fixedDt,
    safe.followThrough,
  )
  const nextMemory = {
    ...currentMemory,
    strategy: transition.strategy,
    stateTicks: transition.stateTicks,
    smoother: estimate.filter,
  }
  if (profile) {
    nextMemory.difficultyId = profile.id
    nextMemory.observationHistory = observation.history
  }
  return {
    command,
    memory: nextMemory,
    diagnostics: {
      strategy: transition.strategy,
      reason: safe.reason,
      target: safe.target,
      tHit: decision.tHit,
      tMallet: decision.tMallet,
      safe: safe.safe,
      attackPath: decision.attackPath,
      shotNormal: decision.shotNormal,
      goalY: decision.goalY,
      ...(safe.trajectorySafe === undefined ? {} : { trajectorySafe: safe.trajectorySafe }),
      estimatedSpin: estimate.spin,
    },
  }
}
