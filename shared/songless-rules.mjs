export const CLIP_ANCHORS = [
  [0.1, 10000],
  [0.5, 7388],
  [1, 6417],
  [3, 5093],
  [10, 4006],
  [30, 3500],
]
export const STAGES = ['Easy', 'Medium', 'Hard', 'Expert', 'Brutal']
export const DEFAULT_SONG_OPTIONS = {
  genres: [],
  artists: [],
  yearFrom: 1980,
  yearTo: 2026,
  cleanOnly: false,
  hitsOnly: true,
  hardMode: false,
  includeUnknownYear: true,
  includeUnknownGenres: true,
}
export function clipLength(value) {
  if (!Number.isFinite(value) || value < 0.1 || value > 30)
    throw Error('Choose between 0.1 and 30 seconds.')
  return Math.round(value * 1000) / 1000
}
// Published reference anchors; log interpolation between them, not a claim about its hidden curve.
export function clipPoints(seconds) {
  const n = clipLength(seconds)
  for (let i = 1; i < CLIP_ANCHORS.length; i++) {
    const [a, x] = CLIP_ANCHORS[i - 1],
      [b, y] = CLIP_ANCHORS[i]
    if (n <= b) return Math.round(x + ((y - x) * Math.log(n / a)) / Math.log(b / a))
  }
  return 3500
}
export function speedBonus(elapsedSeconds) {
  return Math.round(2500 * Math.max(0, Math.min(1, (20 - elapsedSeconds) / 19)))
}
export function normalizeSongOptions(value = {}, maxArtists = 60) {
  if (!value || typeof value !== 'object') throw Error('Invalid song options.')
  const o = { ...DEFAULT_SONG_OPTIONS, ...value }
  if (
    !Array.isArray(o.genres) ||
    !Array.isArray(o.artists) ||
    o.genres.length > 30 ||
    o.artists.length > maxArtists ||
    [...o.genres, ...o.artists].some((v) => typeof v !== 'string' || v.length > 80) ||
    !Number.isInteger(o.yearFrom) ||
    !Number.isInteger(o.yearTo) ||
    o.yearFrom < 1900 ||
    o.yearTo > 2100 ||
    o.yearFrom > o.yearTo ||
    typeof o.cleanOnly !== 'boolean' ||
    typeof o.hitsOnly !== 'boolean' ||
    typeof o.hardMode !== 'boolean' ||
    (o.hardMode && (o.artists.length > 0 || o.hitsOnly)) ||
    typeof o.includeUnknownYear !== 'boolean' ||
    typeof o.includeUnknownGenres !== 'boolean'
  )
    throw Error('Invalid song options.')
  return {
    genres: [...new Set(o.genres)].sort(),
    artists: [...new Set(o.artists)].sort(),
    yearFrom: o.yearFrom,
    yearTo: o.yearTo,
    cleanOnly: o.cleanOnly,
    hitsOnly: o.hitsOnly,
    hardMode: o.hardMode,
    includeUnknownYear: o.includeUnknownYear,
    includeUnknownGenres: o.includeUnknownGenres,
  }
}
export function filterSongs(tracks, options = {}) {
  const o = normalizeSongOptions(options)
  return tracks.filter(
    (t) =>
      (!o.genres.length || (t.genres.length
        ? t.genres.some((g) => o.genres.includes(g))
        : o.includeUnknownGenres)) &&
      (!o.artists.length || o.artists.includes(t.artist)) &&
      (t.year == null
        ? o.includeUnknownYear
        : t.year >= o.yearFrom && t.year <= o.yearTo) &&
      (!o.cleanOnly || t.cleanVerified === true) &&
      (!o.hitsOnly || t.hit === true) &&
      (o.hardMode ? t.hardModeEligible === true : t.hardModeOnly !== true),
  )
}
export function shuffled(items, random = Math.random) {
  const pool = [...items]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool
}
export function createSoloRun(tracks, options = {}, random = Math.random) {
  const settings = normalizeSongOptions(options),
    pool = shuffled(filterSongs(tracks, settings), random).sort(
      (a, b) => a.difficulty - b.difficulty,
    )
  if (!pool.length)
    throw Error(
      'No recordings match these options. Broaden the filters. Clean-only recordings have not yet been verified.',
    )
  const plan = Array.from({ length: 5 }, (_, i) => {
    const begin = Math.floor((i * pool.length) / 5),
      end = Math.max(begin + 1, Math.floor(((i + 1) * pool.length) / 5))
    return pool[begin + Math.floor(random() * (end - begin))].id
  })
  return {
    version: 1,
    settings,
    plan,
    index: 0,
    phase: 'playing',
    unlocked: 0.1,
    wrong: [],
    results: [],
  }
}
export function soloScore(run) {
  return run.results.reduce((n, r) => n + r.points, 0)
}
export function soloAction(run, data, tracks) {
  if (data.type === 'next' && run.phase === 'reveal')
    return run.index === 4
      ? { ...run, phase: 'finished' }
      : {
          ...run,
          index: run.index + 1,
          phase: 'playing',
          unlocked: 0.1,
          wrong: [],
        }
  if (run.phase !== 'playing') throw Error('Continue to the next song first.')
  if (data.type === 'unlock')
    return {
      ...run,
      unlocked: Math.max(run.unlocked, clipLength(data.seconds)),
    }
  if (data.type === 'guess') {
    if (!tracks.some((t) => t.id === data.trackId))
      throw Error('Select a song from the search results.')
    if (run.wrong.includes(data.trackId)) throw Error('You already tried that song.')
    if (data.trackId !== run.plan[run.index])
      return { ...run, wrong: [...run.wrong, data.trackId] }
  } else if (data.type !== 'skip') throw Error('That action is not available.')
  const result = {
    trackId: run.plan[run.index],
    unlocked: run.unlocked,
    wrong: run.wrong.length,
    skipped: data.type === 'skip',
    points:
      data.type === 'skip' ? 0 : Math.max(0, clipPoints(run.unlocked) - 500 * run.wrong.length),
  }
  return { ...run, phase: 'reveal', results: [...run.results, result] }
}
export function restoreSoloRun(value, tracks) {
  try {
    if (
      value?.version !== 1 ||
      !Array.isArray(value.plan) ||
      value.plan.length !== 5 ||
      value.plan.some((id) => !tracks.some((t) => t.id === id)) ||
      !Number.isInteger(value.index) ||
      value.index < 0 ||
      value.index > 4 ||
      !['playing', 'reveal', 'finished'].includes(value.phase) ||
      !Array.isArray(value.wrong) ||
      value.wrong.length > tracks.length ||
      value.wrong.some((id) => !tracks.some((t) => t.id === id)) ||
      new Set(value.wrong).size !== value.wrong.length ||
      !Array.isArray(value.results) ||
      value.results.length !== (value.phase === 'playing' ? value.index : value.index + 1) ||
      (value.phase === 'finished' && value.index !== 4)
    )
      return null
    const results = value.results.map((r, i) => {
      if (
        r.trackId !== value.plan[i] ||
        !Number.isInteger(r.wrong) ||
        r.wrong < 0 ||
        r.wrong > tracks.length ||
        typeof r.skipped !== 'boolean'
      )
        throw Error()
      const unlocked = clipLength(r.unlocked)
      return {
        ...r,
        unlocked,
        points: r.skipped ? 0 : Math.max(0, clipPoints(unlocked) - 500 * r.wrong),
      }
    })
    return {
      ...value,
      settings: normalizeSongOptions(value.settings),
      unlocked: clipLength(value.unlocked),
      results,
    }
  } catch {
    return null
  }
}

const plain = (text) =>
  String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
// Artist matches outrank title matches, so "Guns" lists Guns N' Roses before 21 Guns.
export function rankSongMatches(catalog, query, limit = 30, titleOnly = false) {
  const q = plain(query)
  if (!q) return []
  const ranked = []
  for (const t of catalog) {
    const artist = plain(t.artist),
      name = plain(t.name)
    let tier = 9
    if (!titleOnly && artist.startsWith(q)) tier = 0
    else if (!titleOnly && (' ' + artist).includes(' ' + q)) tier = 1
    else if (!titleOnly && artist.includes(q)) tier = 2
    else if (name.startsWith(q)) tier = 3
    else if ((' ' + name).includes(' ' + q)) tier = 4
    else if (q.split(' ').every((w) => (titleOnly ? name : artist + ' ' + name).includes(w))) tier = 5
    if (tier < 9) ranked.push([tier, t])
  }
  return ranked
    .sort((a, b) => a[0] - b[0] || a[1].artist.localeCompare(b[1].artist) || a[1].name.localeCompare(b[1].name))
    .slice(0, limit)
    .map(([, t]) => t)
}
