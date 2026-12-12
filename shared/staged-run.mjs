// Shared lifecycle for timed puzzle routes. Each game owns its board rules.
export function normalizeRouteOptions({ startStage = 0, routeLength } = {}, stageCount = 3) {
  if (!Number.isInteger(startStage) || startStage < 0 || startStage >= stageCount)
    throw Error('Choose a valid starting stage.')
  const length = routeLength ?? stageCount - startStage
  if (!Number.isInteger(length) || length < 1 || length > stageCount - startStage)
    throw Error('Choose a route length that fits the remaining stages.')
  return { startStage, routeLength: length }
}

export function stagedRunRules({ puzzles, initialBoard, move, prefix, eventData }) {
  const puzzle = (id) => {
    const found = puzzles.find((p) => p.id === id)
    if (!found) throw Error('Unknown route puzzle.')
    return found
  }
  function createRunForVersion(seed, now, version, options = {}) {
    const route = normalizeRouteOptions(options)
    const puzzleIds = routePuzzleIds(puzzles, seed, version >= 2).slice(route.startStage, route.startStage + route.routeLength)
    return {
      version,
      seed,
      puzzleIds,
      ...(version >= 3 ? route : {}),
      stage: 0,
      board: initialBoard(puzzle(puzzleIds[0])),
      revision: 0,
      startedAt: now,
      finishedAt: null,
      splits: [],
      moves: 0,
      stageMoves: 0,
      log: [],
    }
  }
  function createRun(seed, now = Date.now(), options = {}) {
    return createRunForVersion(seed, now, 3, options)
  }
  function advanceRun(run, action, now = Date.now()) {
    if (run.finishedAt !== null) throw Error('This route is complete.')
    if (run.log.length >= 6000) throw Error('Route move limit reached. Start a new route.')
    const current = puzzle(run.puzzleIds[run.stage]), reset = action.type === prefix + '-reset'
    if (!reset && action.type !== prefix + '-move') throw Error('Unknown route action.')
    const result = reset ? { board: initialBoard(current), escaped: false } : move(current, run.board, action)
    const { type } = action
    const next = { ...run, board: result.board, revision: run.revision + 1, moves: run.moves + (reset ? 0 : 1), stageMoves: reset ? 0 : run.stageMoves + 1,
      log: [...run.log, { type, ...(!reset ? eventData(action) : {}), at: now }] }
    if (result.escaped) {
      next.splits = [...run.splits, { elapsed: Math.max(0, now - run.startedAt), moves: next.stageMoves }]
      if (run.stage === (run.routeLength ?? run.puzzleIds.length) - 1) next.finishedAt = now
      else { next.stage++; next.stageMoves = 0; next.board = initialBoard(puzzle(next.puzzleIds[next.stage])) }
    }
    return next
  }
  function restoreRun(saved, now = Date.now()) {
    try {
      if (![1, 2, 3].includes(saved?.version) || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Array.isArray(saved.log) || saved.log.length > 6000) return null
      if (saved.version === 3 && (!Number.isInteger(saved.startStage) || !Number.isInteger(saved.routeLength))) return null
      const options = saved.version >= 3 ? { startStage: saved.startStage, routeLength: saved.routeLength } : {}
      let run = createRunForVersion(saved.seed, saved.startedAt, saved.version, options), previous = run.startedAt
      for (const event of saved.log) {
        if (!Number.isFinite(event.at) || event.at < previous || event.at > now) return null
        run = advanceRun(run, event, event.at); previous = event.at
      }
      return run
    } catch { return null }
  }
  return { createRun, advanceRun, restoreRun }
}
export function publicRouteRun(run) { const { log: _log, ...visible } = run; return visible }
export function routeTime(ms) {
  const centis = Math.floor(Math.max(0, ms) / 10)
  return `${Math.floor(centis / 6000)}:${String(Math.floor(centis / 100) % 60).padStart(2, '0')}.${String(centis % 100).padStart(2, '0')}`
}

export function routePuzzleIds(puzzles, seed, mix = false) {
  if (typeof seed !== 'string' || !seed.length || seed.length > 64) throw Error('Invalid route seed.')
  const hash = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; if (mix) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16 } return h >>> 0 }
  return [0, 1, 2].map((level) => { const pool = puzzles.filter((p) => p.level === level); return pool[hash(seed + ':' + level) % pool.length].id })
}
