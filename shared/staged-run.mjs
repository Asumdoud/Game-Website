// Shared lifecycle for three-stage timed puzzle routes. Each game owns its board rules.
export function stagedRunRules({ puzzles, initialBoard, move, prefix, eventData, pausable = false }) {
  const puzzle = (id) => {
    const found = puzzles.find((p) => p.id === id)
    if (!found) throw Error('Unknown route puzzle.')
    return found
  }
  function createRun(seed, now = Date.now(), version = 2) {
    const ids = routePuzzleIds(puzzles, seed, version >= 2)
    return { version, seed, puzzleIds: ids, stage: 0, board: initialBoard(puzzle(ids[0])), revision: 0, startedAt: now, finishedAt: null, ...(pausable ? { pausedAt: null, pausedMs: 0 } : {}), splits: [], moves: 0, stageMoves: 0, log: [] }
  }
  function advanceRun(run, action, now = Date.now()) {
    if (run.finishedAt !== null) throw Error('This route is complete.')
    if (run.log.length >= 6000) throw Error('Route move limit reached. Start a new route.')
    const pause = pausable && action.type === `${prefix}-pause`
    const resume = pausable && action.type === `${prefix}-resume`
    const isPaused = Number.isFinite(run.pausedAt)
    if (pausable && isPaused && !resume) throw Error('This route is paused.')
    if (pause && isPaused) throw Error('This route is already paused.')
    if (resume && !isPaused) throw Error('This route is not paused.')
    if ((pause || resume) && (!Number.isFinite(now) || now < run.startedAt || (resume && now < run.pausedAt))) throw Error('Invalid route time.')
    const current = puzzle(run.puzzleIds[run.stage]), reset = action.type === prefix + '-reset'
    if (!pause && !resume && !reset && action.type !== prefix + '-move') throw Error('Unknown route action.')
    const countsMove = !reset && !pause && !resume
    const result = pause || resume ? null : reset ? { board: initialBoard(current), escaped: false } : move(current, run.board, action)
    const { type } = action
    const next = {
      ...run,
      board: result?.board ?? run.board,
      revision: run.revision + 1,
      moves: run.moves + (countsMove ? 1 : 0),
      stageMoves: reset ? 0 : run.stageMoves + (countsMove ? 1 : 0),
      log: [...run.log, { type, ...(countsMove ? eventData(action) : {}), at: now }],
    }
    if (pause) { next.pausedAt = now; return next }
    if (resume) { next.pausedAt = null; next.pausedMs = (run.pausedMs ?? 0) + Math.max(0, now - run.pausedAt); return next }
    if (result.escaped) {
      next.splits = [...run.splits, { elapsed: routeElapsed({ ...run, pausedAt: null, finishedAt: now }, now), moves: next.stageMoves }]
      if (run.stage === 2) next.finishedAt = now
      else { next.stage++; next.stageMoves = 0; next.board = initialBoard(puzzle(next.puzzleIds[next.stage])) }
    }
    return next
  }
  function restoreRun(saved, now = Date.now()) {
    try {
      if (![1, 2].includes(saved?.version) || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Array.isArray(saved.log) || saved.log.length > 6000) return null
      let run = createRun(saved.seed, saved.startedAt, saved.version), previous = run.startedAt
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
export function routePaused(run) { return Number.isFinite(run?.pausedAt) }
export function routeElapsed(run, now = Date.now()) {
  const end = run.finishedAt ?? run.pausedAt ?? now
  return Math.max(0, end - run.startedAt - (run.pausedMs ?? 0))
}
export function routeTime(ms) {
  const centis = Math.floor(Math.max(0, ms) / 10)
  return `${Math.floor(centis / 6000)}:${String(Math.floor(centis / 100) % 60).padStart(2, '0')}.${String(centis % 100).padStart(2, '0')}`
}

export function routePuzzleIds(puzzles, seed, mix = false) {
  if (typeof seed !== 'string' || !seed.length || seed.length > 64) throw Error('Invalid route seed.')
  const hash = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; if (mix) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16 } return h >>> 0 }
  return [0, 1, 2].map((level) => { const pool = puzzles.filter((p) => p.level === level); return pool[hash(seed + ':' + level) % pool.length].id })
}
