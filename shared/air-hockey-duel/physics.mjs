import { createInitialState, startMatch } from './state.mjs'
import { MAX_PHYSICS_SUBSTEPS } from './config.mjs'
import { validateDuelState } from './state.mjs'

const CONTACT_EPSILON = 1e-7

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function finiteVector(vector) {
  return {
    vx: Number.isFinite(vector?.vx) ? vector.vx : 0,
    vy: Number.isFinite(vector?.vy) ? vector.vy : 0,
  }
}

function limitVector(vx, vy, maximum) {
  const speed = Math.hypot(vx, vy)
  if (speed <= maximum || speed === 0) return { vx, vy }
  const scale = maximum / speed
  return { vx: vx * scale, vy: vy * scale }
}

function limitForStoppingDistance(position, min, max, velocity, acceleration) {
  if (velocity > 0) {
    return Math.min(velocity, Math.sqrt(Math.max(0, 2 * acceleration * (max - position))))
  }
  if (velocity < 0) {
    return Math.max(velocity, -Math.sqrt(Math.max(0, 2 * acceleration * (position - min))))
  }
  return velocity
}

function commandVelocity(mallet, target, velocityTarget, maxSpeed, dt, xKey, yKey) {
  if (velocityTarget) {
    const requested = finiteVector(velocityTarget)
    return limitVector(requested.vx, requested.vy, maxSpeed)
  }
  if (!target || !Number.isFinite(target[xKey]) || !Number.isFinite(target[yKey])) {
    return { vx: 0, vy: 0 }
  }
  const dx = target[xKey] - mallet[xKey]
  const dy = target[yKey] - mallet[yKey]
  const distance = Math.hypot(dx, dy)
  if (distance === 0) return { vx: 0, vy: 0 }
  const speed = Math.min(maxSpeed, distance / dt)
  return { vx: (dx / distance) * speed, vy: (dy / distance) * speed }
}

function boundedBotLimits(requested, mallet) {
  const bounded = (value, normalLimit) => (
    Number.isFinite(value) && value > 0 ? Math.min(value, normalLimit) : normalLimit
  )
  return {
    maxSpeed: bounded(requested?.maxSpeed, mallet.maxSpeed),
    maxAcceleration: bounded(requested?.maxAcceleration, mallet.maxAcceleration),
  }
}

function stepMallet(mallet, desiredVelocity, limits, half, table, dt, xKey, yKey, vxKey, vyKey) {
  const xMin = table.xMin + mallet.radius
  const xMax = table.xMax - mallet.radius
  const yMin = Math.max(table.yMin, half.yMin) + mallet.radius
  const yMax = Math.min(table.yMax, half.yMax) - mallet.radius
  const speedLimited = limitVector(desiredVelocity.vx, desiredVelocity.vy, limits.maxSpeed)
  const desired = {
    vx: limitForStoppingDistance(mallet[xKey], xMin, xMax, speedLimited.vx, limits.maxAcceleration),
    vy: limitForStoppingDistance(mallet[yKey], yMin, yMax, speedLimited.vy, limits.maxAcceleration),
  }
  const current = finiteVector({ vx: mallet[vxKey], vy: mallet[vyKey] })
  const delta = limitVector(
    desired.vx - current.vx,
    desired.vy - current.vy,
    limits.maxAcceleration * dt,
  )
  const velocity = limitVector(current.vx + delta.vx, current.vy + delta.vy, limits.maxSpeed)
  const x = clamp(mallet[xKey] + velocity.vx * dt, xMin, xMax)
  const y = clamp(mallet[yKey] + velocity.vy * dt, yMin, yMax)
  return { ...mallet, [xKey]: x, [yKey]: y, [vxKey]: velocity.vx, [vyKey]: velocity.vy }
}

function displacementForVelocity(velocity, drag, dt) {
  if (drag <= 1e-12) return velocity * dt
  return velocity * ((1 - Math.exp(-drag * dt)) / drag)
}

function applyDragAndDamping(puck, dt, fixedDt, config) {
  const decay = config.puck.drag === 0 ? 1 : Math.exp(-config.puck.drag * dt)
  const spinDecay = config.puck.spinDamping === 0
    ? 0
    : config.puck.spinDamping ** (dt / fixedDt)
  return {
    vx: puck.pvx * decay,
    vy: puck.pvy * decay,
    displacementX: displacementForVelocity(puck.pvx, config.puck.drag, dt),
    displacementY: displacementForVelocity(puck.pvy, config.puck.drag, dt),
    spin: puck.spin * spinDecay,
  }
}

function resolveMalletContact(start, end, malletStart, malletEnd, puckVelocity, puckRadius, malletRadius, restitution, dt) {
  const relativeStartX = start.x - malletStart.x
  const relativeStartY = start.y - malletStart.y
  const puckDeltaX = end.x - start.x
  const puckDeltaY = end.y - start.y
  const malletDeltaX = malletEnd.x - malletStart.x
  const malletDeltaY = malletEnd.y - malletStart.y
  const relativeDeltaX = puckDeltaX - malletDeltaX
  const relativeDeltaY = puckDeltaY - malletDeltaY
  const combinedRadius = puckRadius + malletRadius
  const c = relativeStartX ** 2 + relativeStartY ** 2 - combinedRadius ** 2
  let hitTime = null

  if (c <= 0) {
    hitTime = 0
  } else {
    const a = relativeDeltaX ** 2 + relativeDeltaY ** 2
    const b = 2 * (relativeStartX * relativeDeltaX + relativeStartY * relativeDeltaY)
    const discriminant = b * b - 4 * a * c
    if (a > 0 && discriminant >= 0) {
      const candidate = (-b - Math.sqrt(discriminant)) / (2 * a)
      if (candidate >= 0 && candidate <= 1) hitTime = candidate
    }
  }
  if (hitTime === null) {
    return { point: end, velocity: puckVelocity, hit: false, trajectory: [{ start, end }] }
  }

  const malletX = malletStart.x + malletDeltaX * hitTime
  const malletY = malletStart.y + malletDeltaY * hitTime
  const contactX = start.x + puckDeltaX * hitTime
  const contactY = start.y + puckDeltaY * hitTime
  let normalX = contactX - malletX
  let normalY = contactY - malletY
  const normalLength = Math.hypot(normalX, normalY)
  if (normalLength > 1e-12) {
    normalX /= normalLength
    normalY /= normalLength
  } else {
    const relativeSpeed = Math.hypot(puckVelocity.vx, puckVelocity.vy)
    normalX = relativeSpeed > 1e-12 ? -puckVelocity.vx / relativeSpeed : 1
    normalY = relativeSpeed > 1e-12 ? -puckVelocity.vy / relativeSpeed : 0
  }

  const malletVx = malletDeltaX / dt
  const malletVy = malletDeltaY / dt
  const relativeVx = puckVelocity.vx - malletVx
  const relativeVy = puckVelocity.vy - malletVy
  const normalSpeed = relativeVx * normalX + relativeVy * normalY
  let nextVelocity = puckVelocity
  if (normalSpeed < 0) {
    nextVelocity = {
      vx: puckVelocity.vx - (1 + restitution) * normalSpeed * normalX,
      vy: puckVelocity.vy - (1 + restitution) * normalSpeed * normalY,
    }
  }

  const remaining = dt * (1 - hitTime)
  const separatedPoint = {
    x: malletX + normalX * (combinedRadius + CONTACT_EPSILON),
    y: malletY + normalY * (combinedRadius + CONTACT_EPSILON),
  }
  const point = {
    x: separatedPoint.x + nextVelocity.vx * remaining,
    y: separatedPoint.y + nextVelocity.vy * remaining,
  }
  return {
    point,
    velocity: nextVelocity,
    hit: true,
    trajectory: [
      { start, end: { x: contactX, y: contactY } },
      { start: separatedPoint, end: point },
    ],
  }
}

function goalOpeningContains(x, config) {
  const min = config.table.goalXMin + config.puck.radius
  const max = config.table.goalXMax - config.puck.radius
  return x >= min && x <= max
}

function pointAtY(start, end, y) {
  const dy = end.y - start.y
  if (Math.abs(dy) < 1e-12) return end.x
  const t = clamp((y - start.y) / dy, 0, 1)
  return start.x + (end.x - start.x) * t
}

function goalAlongTrajectory(segments, config) {
  const { table } = config
  for (const { start, end } of segments) {
    const crossedTop = start.y >= table.yMin && end.y <= table.yMin && start.y > end.y
    if (crossedTop && goalOpeningContains(pointAtY(start, end, table.yMin), config)) return 'top'

    const crossedBottom = start.y <= table.yMax && end.y >= table.yMax && start.y < end.y
    if (crossedBottom && goalOpeningContains(pointAtY(start, end, table.yMax), config)) return 'bottom'
  }
  return null
}

function reflectPuck(puck, axis, boundary, direction, restitution) {
  const next = { ...puck }
  if (axis === 'x') {
    next.px = boundary
    next.pvx = direction * Math.abs(next.pvx) * restitution
  } else {
    next.py = boundary
    next.pvy = direction * Math.abs(next.pvy) * restitution
  }
  return next
}

function resolvePuckBoundary(puck, config, trajectoryGoal) {
  let next = { ...puck }
  const bounds = config.table.puckCenterBounds
  const restitution = config.puck.wallRestitution
  if (next.px < bounds.xMin) next = reflectPuck(next, 'x', bounds.xMin, 1, restitution)
  else if (next.px > bounds.xMax) next = reflectPuck(next, 'x', bounds.xMax, -1, restitution)

  if (next.py < bounds.yMin) {
    if (!goalOpeningContains(next.px, config)) {
      next = reflectPuck(next, 'y', bounds.yMin, 1, restitution)
    }
  } else if (next.py > bounds.yMax) {
    if (!goalOpeningContains(next.px, config)) {
      next = reflectPuck(next, 'y', bounds.yMax, -1, restitution)
    }
  }
  return { puck: next, goal: trajectoryGoal ?? null }
}

function advancePuck(puck, dt, config) {
  const damped = applyDragAndDamping(puck, dt, config.fixedDt, config)
  const start = { x: puck.px, y: puck.py }
  let next = {
    ...puck,
    px: puck.px + damped.displacementX,
    py: puck.py + damped.displacementY,
    pvx: damped.vx,
    pvy: damped.vy,
    spin: damped.spin,
  }
  const bounds = config.table.puckCenterBounds
  const restitution = config.puck.wallRestitution

  if (next.px < bounds.xMin) next = reflectPuck(next, 'x', bounds.xMin, 1, restitution)
  else if (next.px > bounds.xMax) next = reflectPuck(next, 'x', bounds.xMax, -1, restitution)

  if (next.py < bounds.yMin) {
    const endpoint = { x: next.px, y: next.py }
    const openingX = pointAtY(start, endpoint, bounds.yMin)
    if (!goalOpeningContains(openingX, config)) {
      next = reflectPuck(next, 'y', bounds.yMin, 1, restitution)
    } else if (next.py <= config.table.yMin) {
      const goalX = pointAtY(start, endpoint, config.table.yMin)
      if (!goalOpeningContains(goalX, config)) {
        next = reflectPuck(next, 'y', bounds.yMin, 1, restitution)
      }
    }
  } else if (next.py > bounds.yMax) {
    const endpoint = { x: next.px, y: next.py }
    const openingX = pointAtY(start, endpoint, bounds.yMax)
    if (!goalOpeningContains(openingX, config)) {
      next = reflectPuck(next, 'y', bounds.yMax, -1, restitution)
    } else if (next.py >= config.table.yMax) {
      const goalX = pointAtY(start, endpoint, config.table.yMax)
      if (!goalOpeningContains(goalX, config)) {
        next = reflectPuck(next, 'y', bounds.yMax, -1, restitution)
      }
    }
  }
  return { puck: next, goal: null }
}

/** Create a fixed-step no-contact puck forecast using the production puck integrator. */
export function createPuckForecaster(puck, config) {
  if (!config) throw new TypeError('config is required')
  if (!config.puck || !config.mallet || !config.table || !Number.isFinite(config.fixedDt)
    || config.fixedDt <= 0) {
    throw new TypeError('config must contain validated puck, mallet, table, and fixed-step settings')
  }
  if (!puck || !['px', 'py', 'pvx', 'pvy', 'spin', 'radius'].every((key) => Number.isFinite(puck[key]))
    || puck.radius <= 0 || puck.radius !== config.puck.radius) {
    throw new TypeError('puck must contain finite state values and match the configured radius')
  }
  const dt = config.fixedDt
  const { mallet } = config
  const smallestRadius = Math.min(config.puck.radius, mallet.radius) * 0.5
  const requiredSubsteps = Math.ceil((config.puck.maxSpeed + mallet.maxSpeed) * dt / smallestRadius)
  if (!Number.isFinite(requiredSubsteps) || requiredSubsteps > MAX_PHYSICS_SUBSTEPS) {
    throw new RangeError(
      `combined puck/mallet speed exceeds the deterministic substep bound of ${MAX_PHYSICS_SUBSTEPS}`,
    )
  }

  const substeps = Math.max(1, requiredSubsteps)
  const subDt = dt / substeps
  const initialVelocity = limitVector(puck.pvx, puck.pvy, config.puck.maxSpeed)
  let currentPuck = { ...puck, pvx: initialVelocity.vx, pvy: initialVelocity.vy }
  let terminalGoal = null

  return () => {
    if (terminalGoal) return { puck: currentPuck, goal: terminalGoal }
    for (let index = 0; index < substeps; index += 1) {
      const start = { x: currentPuck.px, y: currentPuck.py }
      const advanced = advancePuck(currentPuck, subDt, config)
      const trajectoryGoal = goalAlongTrajectory([{
        start,
        end: { x: advanced.puck.px, y: advanced.puck.py },
      }], config)
      const boundary = resolvePuckBoundary(advanced.puck, config, trajectoryGoal)
      if (boundary.goal) {
        currentPuck = boundary.puck
        terminalGoal = boundary.goal
        return { puck: currentPuck, goal: terminalGoal }
      }

      currentPuck = correctPuckPosition(boundary.puck, [], config)
      const velocity = limitVector(currentPuck.pvx, currentPuck.pvy, config.puck.maxSpeed)
      currentPuck = { ...currentPuck, pvx: velocity.vx, pvy: velocity.vy }
    }

    return { puck: currentPuck, goal: null }
  }
}

function separateFromMallet(puck, mallet, xKey, yKey, vxKey, vyKey, restitution) {
  let dx = puck.px - mallet[xKey]
  let dy = puck.py - mallet[yKey]
  const distance = Math.hypot(dx, dy)
  const required = puck.radius + mallet.radius
  if (distance >= required) return puck
  if (distance > 1e-12) {
    dx /= distance
    dy /= distance
  } else {
    dx = 1
    dy = 0
  }
  const next = { ...puck, px: mallet[xKey] + dx * (required + CONTACT_EPSILON), py: mallet[yKey] + dy * (required + CONTACT_EPSILON) }
  const malletVx = mallet[vxKey]
  const malletVy = mallet[vyKey]
  const inward = (next.pvx - malletVx) * dx + (next.pvy - malletVy) * dy
  if (inward < 0) {
    next.pvx -= (1 + restitution) * inward * dx
    next.pvy -= (1 + restitution) * inward * dy
  }
  return next
}

function correctPuckPosition(puck, mallets, config) {
  const { table } = config
  const bounds = table.puckCenterBounds
  const circles = mallets.map((mallet) => ({
    x: mallet.x,
    y: mallet.y,
    radius: puck.radius + mallet.radius,
  }))
  const isInsideBoundary = (point) => {
    if (point.x < bounds.xMin || point.x > bounds.xMax) return false
    if (point.y < bounds.yMin
      && (!goalOpeningContains(point.x, config) || point.y <= table.yMin)) return false
    if (point.y > bounds.yMax
      && (!goalOpeningContains(point.x, config) || point.y >= table.yMax)) return false
    return true
  }
  const isOutsideAll = (point) => circles.every((circle) => (
    Math.hypot(point.x - circle.x, point.y - circle.y) >= circle.radius
  ))
  const isFeasible = (point) => isInsideBoundary(point) && isOutsideAll(point)
  const origin = { x: puck.px, y: puck.py }
  if (isFeasible(origin)) return puck

  const candidates = []
  const addCandidate = (x, y) => candidates.push({ x, y })
  const addRadialCandidate = (circle, directionX, directionY) => {
    const radius = circle.radius + CONTACT_EPSILON
    addCandidate(circle.x + directionX * radius, circle.y + directionY * radius)
  }

  for (const circle of circles) {
    const dx = origin.x - circle.x
    const dy = origin.y - circle.y
    const distance = Math.hypot(dx, dy)
    if (distance > 1e-12) {
      addRadialCandidate(circle, dx / distance, dy / distance)
    } else {
      for (const [directionX, directionY] of [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2],
        [Math.SQRT1_2, -Math.SQRT1_2], [-Math.SQRT1_2, -Math.SQRT1_2],
      ]) addRadialCandidate(circle, directionX, directionY)
    }

    const radius = circle.radius + CONTACT_EPSILON
    for (const x of [bounds.xMin, bounds.xMax]) {
      const offset = x - circle.x
      const heightSquared = radius ** 2 - offset ** 2
      if (heightSquared >= -1e-9) {
        const height = Math.sqrt(Math.max(0, heightSquared))
        addCandidate(x, circle.y + height)
        addCandidate(x, circle.y - height)
      }
    }
    for (const y of [
      bounds.yMin,
      bounds.yMax,
      table.yMin + CONTACT_EPSILON,
      table.yMax - CONTACT_EPSILON,
    ]) {
      const offset = y - circle.y
      const widthSquared = radius ** 2 - offset ** 2
      if (widthSquared >= -1e-9) {
        const width = Math.sqrt(Math.max(0, widthSquared))
        addCandidate(circle.x + width, y)
        addCandidate(circle.x - width, y)
      }
    }
  }

  if (circles.length === 2) {
    const [first, second] = circles
    const dx = second.x - first.x
    const dy = second.y - first.y
    const distance = Math.hypot(dx, dy)
    const firstRadius = first.radius + CONTACT_EPSILON
    const secondRadius = second.radius + CONTACT_EPSILON
    if (distance > 1e-12
      && distance <= firstRadius + secondRadius
      && distance >= Math.abs(firstRadius - secondRadius)) {
      const along = (firstRadius ** 2 - secondRadius ** 2 + distance ** 2) / (2 * distance)
      const heightSquared = firstRadius ** 2 - along ** 2
      if (heightSquared >= -1e-9) {
        const height = Math.sqrt(Math.max(0, heightSquared))
        const baseX = first.x + (dx / distance) * along
        const baseY = first.y + (dy / distance) * along
        const offsetX = -(dy / distance) * height
        const offsetY = (dx / distance) * height
        addCandidate(baseX + offsetX, baseY + offsetY)
        addCandidate(baseX - offsetX, baseY - offsetY)
      }
    }
  }

  for (const x of [bounds.xMin, bounds.xMax]) {
    for (const y of [
      bounds.yMin,
      bounds.yMax,
      table.yMin + CONTACT_EPSILON,
      table.yMax - CONTACT_EPSILON,
    ]) addCandidate(x, y)
  }

  const feasible = candidates.filter(isFeasible)
  if (feasible.length === 0) {
    throw new RangeError('could not resolve puck wall and mallet overlaps')
  }
  feasible.sort((left, right) => {
    const leftDistance = (left.x - origin.x) ** 2 + (left.y - origin.y) ** 2
    const rightDistance = (right.x - origin.x) ** 2 + (right.y - origin.y) ** 2
    return leftDistance - rightDistance
  })
  return { ...puck, px: feasible[0].x, py: feasible[0].y }
}

function scoreGoal(state, goal, config) {
  const scorer = goal === 'top' ? 'player' : 'bot'
  const score = { ...state.score, [scorer]: state.score[scorer] + 1 }
  const finished = score[scorer] >= config.match.targetScore
  const direction = -state.serveDirection || 1
  const ready = createInitialState(config, direction > 0 ? 1 : 0)
  const reset = finished
    ? { ...ready, phase: 'finished' }
    : startMatch(ready)
  const nextState = {
    ...reset,
    tick: state.tick + 1,
    score,
    serveDirection: direction,
  }
  return {
    state: nextState,
    events: [
      { type: 'goal', side: goal, scorer, score: { ...score } },
      { type: 'reset', reason: 'goal', phase: nextState.phase },
    ],
  }
}

export function stepSimulation(state, commands = {}, config) {
  if (!config) throw new TypeError('config is required')
  validateDuelState(state, config)
  if (state.phase !== 'playing') return { state, events: [] }

  const dt = config.fixedDt
  const { table, mallet } = config
  const humanVelocityTarget = commandVelocity(
    state.player,
    commands.humanTarget,
    commands.humanVelocityTarget,
    mallet.maxSpeed,
    dt,
    'hx',
    'hy',
  )
  const botVelocityTarget = finiteVector(commands.botCommand)
  const botLimits = boundedBotLimits(commands.botLimits, mallet)
  const player = stepMallet(
    state.player,
    humanVelocityTarget,
    mallet,
    table.playerHalf,
    table,
    dt,
    'hx',
    'hy',
    'hvx',
    'hvy',
  )
  const bot = stepMallet(
    state.bot,
    botVelocityTarget,
    botLimits,
    table.botHalf,
    table,
    dt,
    'mx',
    'my',
    'mvx',
    'mvy',
  )

  const smallestRadius = Math.min(config.puck.radius, mallet.radius) * 0.5
  const requiredSubsteps = Math.ceil((config.puck.maxSpeed + mallet.maxSpeed) * dt / smallestRadius)
  if (!Number.isFinite(requiredSubsteps) || requiredSubsteps > MAX_PHYSICS_SUBSTEPS) {
    throw new RangeError(
      `combined puck/mallet speed exceeds the deterministic substep bound of ${MAX_PHYSICS_SUBSTEPS}`,
    )
  }
  const substeps = Math.max(1, requiredSubsteps)
  const subDt = dt / substeps
  const initialPuckVelocity = limitVector(state.puck.pvx, state.puck.pvy, config.puck.maxSpeed)
  let puck = { ...state.puck, pvx: initialPuckVelocity.vx, pvy: initialPuckVelocity.vy }
  for (let index = 0; index < substeps; index += 1) {
    const t0 = index / substeps
    const t1 = (index + 1) / substeps
    const lerpMallet = (before, after, xKey, yKey) => ({
      x: before[xKey] + (after[xKey] - before[xKey]) * t0,
      y: before[yKey] + (after[yKey] - before[yKey]) * t0,
    })
    const lerpMalletEnd = (before, after, xKey, yKey) => ({
      x: before[xKey] + (after[xKey] - before[xKey]) * t1,
      y: before[yKey] + (after[yKey] - before[yKey]) * t1,
    })
    const start = { x: puck.px, y: puck.py }
    const advanced = advancePuck(puck, subDt, config)
    let nextPuck = advanced.puck

    const botStart = lerpMallet(state.bot, bot, 'mx', 'my')
    const botEnd = lerpMalletEnd(state.bot, bot, 'mx', 'my')
    const botAtSubstepEnd = { ...bot, mx: botEnd.x, my: botEnd.y }
    const botContact = resolveMalletContact(
      start,
      { x: nextPuck.px, y: nextPuck.py },
      botStart,
      botEnd,
      { vx: nextPuck.pvx, vy: nextPuck.pvy },
      nextPuck.radius,
      bot.radius,
      config.puck.wallRestitution,
      subDt,
    )
    nextPuck = { ...nextPuck, px: botContact.point.x, py: botContact.point.y, pvx: botContact.velocity.vx, pvy: botContact.velocity.vy }

    const playerStart = lerpMallet(state.player, player, 'hx', 'hy')
    const playerEnd = lerpMalletEnd(state.player, player, 'hx', 'hy')
    const playerAtSubstepEnd = { ...player, hx: playerEnd.x, hy: playerEnd.y }
    const playerContact = resolveMalletContact(
      start,
      { x: nextPuck.px, y: nextPuck.py },
      playerStart,
      playerEnd,
      { vx: nextPuck.pvx, vy: nextPuck.pvy },
      nextPuck.radius,
      player.radius,
      config.puck.wallRestitution,
      subDt,
    )
    nextPuck = { ...nextPuck, px: playerContact.point.x, py: playerContact.point.y, pvx: playerContact.velocity.vx, pvy: playerContact.velocity.vy }
    const trajectory = playerContact.hit ? playerContact.trajectory : botContact.trajectory
    const trajectoryGoal = goalAlongTrajectory(trajectory, config)
    nextPuck = separateFromMallet(nextPuck, botAtSubstepEnd, 'mx', 'my', 'mvx', 'mvy', config.puck.wallRestitution)
    nextPuck = separateFromMallet(nextPuck, playerAtSubstepEnd, 'hx', 'hy', 'hvx', 'hvy', config.puck.wallRestitution)
    const boundary = resolvePuckBoundary(nextPuck, config, trajectoryGoal)
    if (boundary.goal) return scoreGoal(state, boundary.goal, config)
    nextPuck = correctPuckPosition(boundary.puck, [
      { x: botAtSubstepEnd.mx, y: botAtSubstepEnd.my, radius: botAtSubstepEnd.radius },
      { x: playerAtSubstepEnd.hx, y: playerAtSubstepEnd.hy, radius: playerAtSubstepEnd.radius },
    ], config)
    const puckVelocity = limitVector(nextPuck.pvx, nextPuck.pvy, config.puck.maxSpeed)
    nextPuck = { ...nextPuck, pvx: puckVelocity.vx, pvy: puckVelocity.vy }
    puck = nextPuck
  }

  return {
    state: { ...state, tick: state.tick + 1, puck, bot, player },
    events: [],
  }
}
