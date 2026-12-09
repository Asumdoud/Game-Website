export const BANDLE_ROLES = ['drums', 'bass', 'guitar', 'piano', 'other', 'vocals']
export const BANDLE_MODES = ['layered', 'one-at-a-time']
export const BANDLE_GROUP_MODES = ['competitive', 'cooperative']
export const BANDLE_EXCERPT_SECONDS = 12
export const BANDLE_ROUND_SECONDS = 45
export const BANDLE_BASE_POINTS = 1000
export const BANDLE_REVEAL_PENALTY = 150
export const BANDLE_WRONG_PENALTY = 100
export const DEFAULT_BANDLE_FILTERS = { artists: [], genres: [] }

export function normalizeBandleFilters(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Choose valid Bandle music filters.')
  const filters = { ...DEFAULT_BANDLE_FILTERS, ...value }
  if (
    !Array.isArray(filters.artists) ||
    !Array.isArray(filters.genres) ||
    filters.artists.length > 60 ||
    filters.genres.length > 30 ||
    [...filters.artists, ...filters.genres].some((item) => typeof item !== 'string' || item.length > 80)
  )
    throw Error('Choose valid Bandle music filters.')
  return {
    artists: [...new Set(filters.artists)].sort(),
    genres: [...new Set(filters.genres)].sort(),
  }
}

export function filterBandleTracks(tracks, filters = {}) {
  const selected = normalizeBandleFilters(filters)
  return tracks.filter((track) =>
    (!selected.artists.length || selected.artists.includes(track.artist)) &&
    (!selected.genres.length || (Array.isArray(track.genres) && track.genres.some((genre) => selected.genres.includes(genre)))),
  )
}

export function normalizeBandleMode(value) {
  if (!BANDLE_MODES.includes(value)) throw Error('Choose a Bandle audio mode.')
  return value
}

export function normalizeBandleGroupMode(value) {
  if (!BANDLE_GROUP_MODES.includes(value)) throw Error('Choose competitive or cooperative play.')
  return value
}

export function rolesAtStage(mode, stage, maxStage = stage) {
  normalizeBandleMode(mode)
  const current = Math.max(0, Math.min(BANDLE_ROLES.length - 1, Math.floor(stage)))
  const max = Math.max(current, Math.min(BANDLE_ROLES.length - 1, Math.floor(maxStage)))
  return mode === 'layered'
    ? BANDLE_ROLES.slice(0, current + 1)
    : BANDLE_ROLES.slice(0, max + 1)
}

export function roleAtStage(stage) {
  const index = Math.max(0, Math.min(BANDLE_ROLES.length - 1, Math.floor(stage)))
  return BANDLE_ROLES[index]
}

export function advanceStage({ stage, maxStage }) {
  if (stage >= BANDLE_ROLES.length - 1) return { stage, maxStage, ended: true }
  const next = stage + 1
  return { stage: next, maxStage: Math.max(maxStage, next), ended: false }
}

export function previousStage({ stage, maxStage }) {
  return { stage: Math.max(0, stage - 1), maxStage, ended: false }
}

export function scoreBreakdown({ solved, maxStage, wrongCount }) {
  const stage = Math.max(0, Math.min(BANDLE_ROLES.length - 1, Math.floor(maxStage)))
  const wrong = Math.max(0, Math.floor(wrongCount))
  const base = solved ? BANDLE_BASE_POINTS : 0
  const revealPenalty = stage * BANDLE_REVEAL_PENALTY
  const wrongPenalty = wrong * BANDLE_WRONG_PENALTY
  return {
    base,
    revealPenalty,
    wrongPenalty,
    total: solved ? Math.max(0, base - revealPenalty - wrongPenalty) : 0,
  }
}
