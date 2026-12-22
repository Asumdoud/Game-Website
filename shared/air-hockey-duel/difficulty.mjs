const PROFILE_SPECS = [
  {
    id: 'casual',
    label: 'Casual',
    reactionDelayTicks: 12,
    observationNoise: 28,
    botSpeedScale: 0.58,
    botAccelerationScale: 0.52,
    shotAggression: 0.2,
  },
  {
    id: 'club',
    label: 'Club',
    reactionDelayTicks: 9,
    observationNoise: 21,
    botSpeedScale: 0.68,
    botAccelerationScale: 0.64,
    shotAggression: 0.38,
  },
  {
    id: 'competitive',
    label: 'Competitive',
    reactionDelayTicks: 6,
    observationNoise: 14,
    botSpeedScale: 0.78,
    botAccelerationScale: 0.76,
    shotAggression: 0.56,
  },
  {
    id: 'expert',
    label: 'Expert',
    reactionDelayTicks: 3,
    observationNoise: 6,
    botSpeedScale: 0.9,
    botAccelerationScale: 0.89,
    shotAggression: 0.8,
  },
  {
    id: 'unbeatable',
    label: 'Unbeatable',
    reactionDelayTicks: 0,
    observationNoise: 0,
    botSpeedScale: 1,
    botAccelerationScale: 1,
    shotAggression: 1,
  },
]

export const DIFFICULTY_PROFILES = Object.freeze(
  PROFILE_SPECS.map((profile) => Object.freeze(profile)),
)

export const DEFAULT_DIFFICULTY_ID = 'competitive'

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value))
}

function positiveFinite(value) {
  return Number.isFinite(value) && value > 0
}

export function resolveDifficultyProfile(difficultyId, config) {
  const profile = DIFFICULTY_PROFILES.find((entry) => entry.id === difficultyId)
  if (!profile) throw new RangeError('difficulty must name a configured Air Hockey Duel profile')
  if (!config?.mallet || !config?.controller || !config?.table) {
    throw new TypeError('a complete Duel config is required to resolve difficulty')
  }
  if (!positiveFinite(config.mallet.maxSpeed) || !positiveFinite(config.mallet.maxAcceleration)) {
    throw new RangeError('config mallet speed and acceleration must be positive finite numbers')
  }

  const botLimits = Object.freeze({
    maxSpeed: clamp(
      config.mallet.maxSpeed * profile.botSpeedScale,
      config.mallet.maxSpeed * 0.25,
      config.mallet.maxSpeed,
    ),
    maxAcceleration: clamp(
      config.mallet.maxAcceleration * profile.botAccelerationScale,
      config.mallet.maxAcceleration * 0.25,
      config.mallet.maxAcceleration,
    ),
  })
  const aggression = profile.shotAggression
  const botHalfHeight = config.table.botHalf.yMax - config.table.botHalf.yMin
  const playerHalfHeight = config.table.playerHalf.yMax - config.table.playerHalf.yMin
  const controller = Object.freeze({
    attackEnterMargin: clamp(
      config.controller.attackEnterMargin * (1.45 - 0.65 * aggression),
      Math.min(1, botHalfHeight * 0.01),
      botHalfHeight * 0.45,
    ),
    attackExitMargin: clamp(
      config.controller.attackExitMargin * (0.8 + 0.6 * aggression),
      Math.min(1, playerHalfHeight * 0.01),
      playerHalfHeight * 0.45,
    ),
  })

  return Object.freeze({
    ...profile,
    botLimits,
    controller,
  })
}

export function deterministicDifficultyNoise(tick, axis, amplitude) {
  if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError('tick must be a nonnegative safe integer')
  if (axis !== 'x' && axis !== 'y') throw new RangeError('noise axis must be x or y')
  if (!Number.isFinite(amplitude) || amplitude < 0) throw new RangeError('noise amplitude must be finite and nonnegative')
  if (amplitude === 0) return 0

  const axisSalt = axis === 'x' ? 0x85ebca6b : 0xc2b2ae35
  let value = (Math.imul(tick + 1, 0x9e3779b1) ^ axisSalt) >>> 0
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d) >>> 0
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b) >>> 0
  value = (value ^ (value >>> 16)) >>> 0
  return ((value / 0xffffffff) * 2 - 1) * amplitude
}
