export const MAX_PHYSICS_SUBSTEPS = 4096

const DEFAULT_DUEL_CONFIG_VALUE = {
  fixedDt: 1 / 120,
  table: {
    xMin: 0,
    xMax: 900,
    yMin: 0,
    yMax: 1200,
    centerX: 450,
    centerY: 600,
    goalXMin: 315,
    goalXMax: 585,
    botHalf: { yMin: 0, yMax: 600 },
    playerHalf: { yMin: 600, yMax: 1200 },
    puckCenterBounds: { xMin: 12, xMax: 888, yMin: 12, yMax: 1188 },
  },
  puck: {
    radius: 12,
    maxSpeed: 1800,
    drag: 0.15,
    wallRestitution: 0.92,
    spinDamping: 0.98,
  },
  mallet: {
    radius: 28,
    maxSpeed: 680,
    maxAcceleration: 2600,
    safetyMargin: 8,
  },
  match: { targetScore: 7 },
  smoother: { alpha: 0.35, spinAlpha: 0.25, bounceEpsilon: 4 },
  predictor: { horizon: 2, maxEvents: 64 },
  controller: {
    creaseDepth: 110,
    stateHoldTicks: 8,
    interceptEnterSpeed: 780,
    interceptExitSpeed: 620,
    clearEnterSpeed: 180,
    clearExitSpeed: 280,
    attackEnterMargin: 30,
    attackExitMargin: 12,
  },
}

function freezeTree(value) {
  Object.values(value).forEach((child) => {
    if (child && typeof child === 'object') freezeTree(child)
  })
  return Object.freeze(value)
}

export const DEFAULT_DUEL_CONFIG = freezeTree(DEFAULT_DUEL_CONFIG_VALUE)

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function deepMerge(base, overrides) {
  if (!isRecord(overrides)) return overrides === undefined ? structuredClone(base) : overrides
  const merged = structuredClone(base)
  for (const [key, value] of Object.entries(overrides)) {
    merged[key] = isRecord(value) && isRecord(merged[key])
      ? deepMerge(merged[key], value)
      : value
  }
  return merged
}

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function requirePositive(value, label) {
  if (!finite(value) || value <= 0) throw new RangeError(`${label} must be a positive finite number`)
}

export function derivePuckCenterBounds(table, puckRadius) {
  return {
    xMin: table.xMin + puckRadius,
    xMax: table.xMax - puckRadius,
    yMin: table.yMin + puckRadius,
    yMax: table.yMax - puckRadius,
  }
}

export function validateConfig(config) {
  const { table, puck, mallet } = config
  if (!finite(config.fixedDt) || config.fixedDt !== 1 / 120) {
    throw new RangeError('fixedDt must be exactly 1/120 second')
  }

  for (const [key, value] of Object.entries(table)) {
    if (key === 'botHalf' || key === 'playerHalf' || key === 'puckCenterBounds') continue
    if (!finite(value)) throw new RangeError(`table.${key} must be finite`)
  }
  if (table.xMax <= table.xMin || table.yMax <= table.yMin) {
    throw new RangeError('table dimensions must be positive')
  }
  if (table.centerX < table.xMin || table.centerX > table.xMax
    || table.centerY < table.yMin || table.centerY > table.yMax) {
    throw new RangeError('table center must lie inside the table bounds')
  }
  if (table.goalXMin < table.xMin || table.goalXMax > table.xMax || table.goalXMax <= table.goalXMin) {
    throw new RangeError('goal bounds must be a positive interval inside the table')
  }
  for (const [name, half] of [['botHalf', table.botHalf], ['playerHalf', table.playerHalf]]) {
    if (!half || !finite(half.yMin) || !finite(half.yMax) || half.yMax <= half.yMin
      || half.yMin < table.yMin || half.yMax > table.yMax) {
      throw new RangeError(`table.${name} must be a positive interval inside the table`)
    }
  }
  if (table.botHalf.yMax > table.playerHalf.yMin) {
    throw new RangeError('bot and player halves must not overlap')
  }

  requirePositive(puck.radius, 'puck.radius')
  requirePositive(puck.maxSpeed, 'puck.maxSpeed')
  if (!finite(puck.drag) || puck.drag < 0) throw new RangeError('puck.drag must be finite and nonnegative')
  if (!finite(puck.wallRestitution) || puck.wallRestitution < 0 || puck.wallRestitution > 1) {
    throw new RangeError('puck.wallRestitution must be in [0, 1]')
  }
  if (!finite(puck.spinDamping) || puck.spinDamping < 0 || puck.spinDamping > 1) {
    throw new RangeError('puck.spinDamping must be in [0, 1]')
  }
  requirePositive(mallet.radius, 'mallet.radius')
  requirePositive(mallet.maxSpeed, 'mallet.maxSpeed')
  requirePositive(mallet.maxAcceleration, 'mallet.maxAcceleration')
  if (!finite(mallet.safetyMargin) || mallet.safetyMargin < 0) {
    throw new RangeError('mallet.safetyMargin must be finite and nonnegative')
  }
  if (table.xMax - table.xMin <= mallet.radius * 2) {
    throw new RangeError('table width must be greater than the mallet diameter')
  }

  const bounds = derivePuckCenterBounds(table, puck.radius)
  if (bounds.xMax <= bounds.xMin || bounds.yMax <= bounds.yMin) {
    throw new RangeError('puck radius must fit inside the table dimensions')
  }
  if (table.goalXMax - table.goalXMin <= puck.radius * 2) {
    throw new RangeError('goal opening must be wider than the puck diameter')
  }
  if (table.botHalf.yMax - table.botHalf.yMin <= mallet.radius * 2
    || table.playerHalf.yMax - table.playerHalf.yMin <= mallet.radius * 2) {
    throw new RangeError('each table half must be taller than the mallet diameter')
  }
  const smallestCollisionRadius = Math.min(puck.radius, mallet.radius) * 0.5
  const requiredPhysicsSubsteps = Math.ceil(
    (puck.maxSpeed + mallet.maxSpeed) * config.fixedDt / smallestCollisionRadius,
  )
  if (!Number.isFinite(requiredPhysicsSubsteps) || requiredPhysicsSubsteps > MAX_PHYSICS_SUBSTEPS) {
    throw new RangeError(
      `combined puck/mallet speed exceeds the deterministic substep bound of ${MAX_PHYSICS_SUBSTEPS}`,
    )
  }

  const { match, smoother, predictor, controller } = config
  if (!Number.isInteger(match.targetScore) || match.targetScore <= 0) {
    throw new RangeError('match.targetScore must be a positive integer')
  }
  for (const key of ['alpha', 'spinAlpha']) {
    if (!finite(smoother[key]) || smoother[key] < 0 || smoother[key] > 1) {
      throw new RangeError(`smoother.${key} must be in [0, 1]`)
    }
  }
  if (!finite(smoother.bounceEpsilon) || smoother.bounceEpsilon < 0) {
    throw new RangeError('smoother.bounceEpsilon must be finite and nonnegative')
  }
  const smallestPuckCenterSpan = Math.min(bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin)
  if (smoother.bounceEpsilon >= smallestPuckCenterSpan / 2) {
    throw new RangeError('smoother.bounceEpsilon must be less than half of each puck-center bound span')
  }
  requirePositive(predictor.horizon, 'predictor.horizon')
  if (!Number.isInteger(predictor.maxEvents) || predictor.maxEvents <= 0) {
    throw new RangeError('predictor.maxEvents must be a positive integer')
  }
  requirePositive(controller.creaseDepth, 'controller.creaseDepth')
  if (!Number.isInteger(controller.stateHoldTicks) || controller.stateHoldTicks < 0) {
    throw new RangeError('controller.stateHoldTicks must be a nonnegative integer')
  }
  for (const key of ['interceptEnterSpeed', 'interceptExitSpeed', 'clearEnterSpeed', 'clearExitSpeed']) {
    if (!finite(controller[key]) || controller[key] < 0 || controller[key] > puck.maxSpeed) {
      throw new RangeError(`controller.${key} must be finite and in [0, puck.maxSpeed]`)
    }
  }
  if (!(controller.clearEnterSpeed < controller.clearExitSpeed
    && controller.clearExitSpeed < controller.interceptExitSpeed
    && controller.interceptExitSpeed < controller.interceptEnterSpeed)) {
    throw new RangeError('controller speed thresholds must satisfy clearEnterSpeed < clearExitSpeed < interceptExitSpeed < interceptEnterSpeed')
  }
  if (!finite(controller.attackEnterMargin) || controller.attackEnterMargin <= 0
    || controller.attackEnterMargin >= table.botHalf.yMax - table.botHalf.yMin) {
    throw new RangeError('controller.attackEnterMargin must be positive and smaller than the bot half height')
  }
  if (!finite(controller.attackExitMargin) || controller.attackExitMargin <= 0
    || controller.attackExitMargin >= table.playerHalf.yMax - table.playerHalf.yMin) {
    throw new RangeError('controller.attackExitMargin must be positive and smaller than the player half height')
  }
  return config
}

export function createDuelConfig(overrides = {}) {
  if (!isRecord(overrides)) throw new TypeError('config overrides must be an object')
  const config = deepMerge(DEFAULT_DUEL_CONFIG, overrides)
  const tableOverrides = isRecord(overrides.table) ? overrides.table : {}
  const table = config.table

  if (!Object.hasOwn(tableOverrides, 'centerX')) table.centerX = (table.xMin + table.xMax) / 2
  if (!Object.hasOwn(tableOverrides, 'centerY')) table.centerY = (table.yMin + table.yMax) / 2
  if (!Object.hasOwn(tableOverrides, 'botHalf')) table.botHalf = { yMin: table.yMin, yMax: table.centerY }
  if (!Object.hasOwn(tableOverrides, 'playerHalf')) table.playerHalf = { yMin: table.centerY, yMax: table.yMax }
  table.puckCenterBounds = derivePuckCenterBounds(table, config.puck.radius)

  validateConfig(config)
  return config
}
