const OBSERVATION_FIELDS = ['px', 'py', 'pvx', 'pvy', 'spin']

function requireUnitInterval(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${label} must be a finite number in [0, 1]`)
  }
}

function validateObservation(observation) {
  if (!observation || typeof observation !== 'object') {
    throw new TypeError('observation must be an object')
  }
  for (const field of OBSERVATION_FIELDS) {
    if (typeof observation[field] !== 'number' || !Number.isFinite(observation[field])) {
      throw new RangeError(`observation.${field} must be finite`)
    }
  }
}

function validateBounds(bounds) {
  if (!bounds || typeof bounds !== 'object') throw new TypeError('bounds must be an object')
  for (const key of ['xMin', 'xMax', 'yMin', 'yMax']) {
    if (typeof bounds[key] !== 'number' || !Number.isFinite(bounds[key])) {
      throw new RangeError(`bounds.${key} must be finite`)
    }
  }
  if (bounds.xMax <= bounds.xMin || bounds.yMax <= bounds.yMin) {
    throw new RangeError('bounds must have positive width and height')
  }
}

function applyObservationNoise(observation, noiseSource) {
  if (noiseSource === undefined) return { ...observation }
  if (typeof noiseSource !== 'function') {
    throw new TypeError('noiseSource must be a function returning additive field noise')
  }

  const noisyObservation = { ...observation }
  for (const field of OBSERVATION_FIELDS) {
    const noise = noiseSource(field, observation[field])
    if (typeof noise !== 'number' || !Number.isFinite(noise)) {
      throw new RangeError(`noiseSource must return finite noise for ${field}`)
    }
    noisyObservation[field] = observation[field] + noise
  }
  return noisyObservation
}

function sign(value) {
  return Math.sign(value)
}

function nearUniqueWalls(position, minimum, maximum, epsilon) {
  const minimumDistance = Math.abs(position - minimum)
  const maximumDistance = Math.abs(position - maximum)
  return {
    min: minimumDistance <= epsilon && minimumDistance < maximumDistance,
    max: maximumDistance <= epsilon && maximumDistance < minimumDistance,
  }
}

function detectWallReversal(filter, observation, bounds, epsilon) {
  const previous = filter.previousNormalSigns ?? { x: 0, y: 0 }
  const xSign = sign(observation.pvx)
  const ySign = sign(observation.pvy)
  const currentXWalls = nearUniqueWalls(observation.px, bounds.xMin, bounds.xMax, epsilon)
  const currentYWalls = nearUniqueWalls(observation.py, bounds.yMin, bounds.yMax, epsilon)
  const previousPosition = filter.previousPosition
  const previousXWalls = previousPosition
    ? nearUniqueWalls(previousPosition.px, bounds.xMin, bounds.xMax, epsilon)
    : { min: false, max: false }
  const previousYWalls = previousPosition
    ? nearUniqueWalls(previousPosition.py, bounds.yMin, bounds.yMax, epsilon)
    : { min: false, max: false }
  const nearXMin = currentXWalls.min || previousXWalls.min
  const nearXMax = currentXWalls.max || previousXWalls.max
  const nearYMin = currentYWalls.min || previousYWalls.min
  const nearYMax = currentYWalls.max || previousYWalls.max

  return {
    x: (nearXMin && previous.x < 0 && xSign > 0)
      || (nearXMax && previous.x > 0 && xSign < 0),
    y: (nearYMin && previous.y < 0 && ySign > 0)
      || (nearYMax && previous.y > 0 && ySign < 0),
  }
}

/** Create an empty EMA for puck velocity and spin. */
export function createVelocityFilter({ alpha, spinAlpha } = {}) {
  requireUnitInterval(alpha, 'alpha')
  requireUnitInterval(spinAlpha, 'spinAlpha')
  return {
    alpha,
    spinAlpha,
    velocity: { vx: 0, vy: 0 },
    spin: 0,
    previousNormalSigns: { x: 0, y: 0 },
    previousPosition: null,
  }
}

/**
 * Return a new filter state; the input filter, observation, and bounds are not changed.
 * An injected noiseSource(field, value) returns additive observation noise per field.
 */
export function updateVelocityFilter(filter, observation, bounds, options = {}) {
  if (!filter || typeof filter !== 'object') throw new TypeError('filter must be an object')
  validateObservation(observation)
  validateBounds(bounds)
  if (typeof options !== 'object' || options === null) {
    throw new TypeError('options must be an object')
  }

  const epsilon = options.bounceEpsilon ?? 0
  if (typeof epsilon !== 'number' || !Number.isFinite(epsilon) || epsilon < 0) {
    throw new RangeError('bounceEpsilon must be finite and nonnegative')
  }
  const smallestBoundsSpan = Math.min(bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin)
  if (epsilon >= smallestBoundsSpan / 2) {
    throw new RangeError('bounceEpsilon must be less than half of each bounds span')
  }
  if (options.noisy === true && typeof options.noiseSource !== 'function') {
    throw new TypeError('noisy mode requires an injected noiseSource function')
  }

  const noiseSource = options.noisy === false ? undefined : options.noiseSource
  const observed = applyObservationNoise(observation, noiseSource)
  const previousNormalSigns = filter.previousNormalSigns ?? { x: 0, y: 0 }
  const bounce = detectWallReversal(filter, observed, bounds, epsilon)
  const velocity = {
    vx: bounce.x
      ? observed.pvx
      : filter.velocity.vx + filter.alpha * (observed.pvx - filter.velocity.vx),
    vy: bounce.y
      ? observed.pvy
      : filter.velocity.vy + filter.alpha * (observed.pvy - filter.velocity.vy),
  }
  const spin = filter.spin + filter.spinAlpha * (observed.spin - filter.spin)
  const nextFilter = {
    ...filter,
    velocity,
    spin,
    previousNormalSigns: {
      x: sign(observed.pvx) || previousNormalSigns.x || 0,
      y: sign(observed.pvy) || previousNormalSigns.y || 0,
    },
    previousPosition: { px: observed.px, py: observed.py },
  }
  return { filter: nextFilter, velocity, spin, bounce }
}
