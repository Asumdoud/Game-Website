function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function seededDirection(seed) {
  const numericSeed = Number.isFinite(seed) ? Math.trunc(seed) : 1
  return Math.abs(numericSeed % 2) === 0 ? -1 : 1
}

function startingMalletY(table, radius, side) {
  const half = side === 'bot' ? table.botHalf : table.playerHalf
  const desired = side === 'bot'
    ? half.yMax - radius * 2
    : half.yMin + radius * 2
  return clamp(desired, half.yMin + radius, half.yMax - radius)
}

function makeReadyState(config, serveDirection) {
  const { table } = config
  const malletRadius = config.mallet.radius
  return {
    tick: 0,
    phase: 'ready',
    score: { player: 0, bot: 0 },
    puck: {
      px: table.centerX,
      py: table.centerY,
      pvx: 0,
      pvy: 0,
      radius: config.puck.radius,
      spin: 0,
    },
    bot: {
      mx: table.centerX,
      my: startingMalletY(table, malletRadius, 'bot'),
      mvx: 0,
      mvy: 0,
      radius: malletRadius,
    },
    player: {
      hx: table.centerX,
      hy: startingMalletY(table, malletRadius, 'player'),
      hvx: 0,
      hvy: 0,
      radius: malletRadius,
    },
    serveDirection,
  }
}

export function createInitialState(config, seed = 1) {
  return makeReadyState(config, seededDirection(seed))
}

function requireFiniteFields(value, label, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`)
  }
  for (const field of fields) {
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field])) {
      throw new RangeError(`${label}.${field} must be finite`)
    }
  }
}

export function validateDuelState(state, config) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new TypeError('duel state must be an object')
  }
  if (!['ready', 'playing', 'paused', 'finished'].includes(state.phase)) {
    throw new RangeError('duel state phase is invalid')
  }
  if (!Number.isInteger(state.tick) || state.tick < 0) {
    throw new RangeError('duel state tick must be a nonnegative integer')
  }
  if (!state.score || typeof state.score !== 'object' || Array.isArray(state.score)) {
    throw new TypeError('duel state score must be an object')
  }
  for (const side of ['player', 'bot']) {
    if (!Number.isInteger(state.score[side]) || state.score[side] < 0) {
      throw new RangeError(`duel state score.${side} must be a nonnegative integer`)
    }
  }
  requireFiniteFields(state.puck, 'puck', ['px', 'py', 'pvx', 'pvy', 'radius', 'spin'])
  requireFiniteFields(state.bot, 'bot', ['mx', 'my', 'mvx', 'mvy', 'radius'])
  requireFiniteFields(state.player, 'player', ['hx', 'hy', 'hvx', 'hvy', 'radius'])
  if (state.puck.radius <= 0 || state.puck.radius !== config.puck.radius) {
    throw new RangeError('puck radius must be positive and match config')
  }
  if (state.bot.radius <= 0 || state.bot.radius !== config.mallet.radius
    || state.player.radius <= 0 || state.player.radius !== config.mallet.radius) {
    throw new RangeError('mallet radii must be positive and match config')
  }
  if (state.serveDirection !== -1 && state.serveDirection !== 1) {
    throw new RangeError('duel state serveDirection must be -1 or 1')
  }
  return state
}

export function startMatch(state) {
  if (state.phase !== 'ready') return state
  const speed = 420
  return {
    ...state,
    phase: 'playing',
    puck: {
      ...state.puck,
      pvx: -state.serveDirection * Math.min(120, speed * 0.3),
      pvy: state.serveDirection * speed,
    },
  }
}

export function pauseMatch(state) {
  return state.phase === 'playing' ? { ...state, phase: 'paused' } : state
}

export function resumeMatch(state) {
  return state.phase === 'paused' ? { ...state, phase: 'playing' } : state
}

export function restartMatch(config, seed = 1) {
  return createInitialState(config, seed)
}
