// Shared lifecycle for three-stage timed puzzle routes. Each game owns its board rules.
export function stagedRunRules({ puzzles, initialBoard, move, prefix, eventData }) {
  const puzzle = (id) => {
    const found = puzzles.find((p) => p.id === id)
    if (!found) throw Error('Unknown route puzzle.')
    return found
  }
  function hash(text) {
    let value = 2166136261
    for (const c of text) value = Math.imul(value ^ c.charCodeAt(0), 16777619) >>> 0
    return value
  }
  function createRun(seed, now = Date.now()) {
    if (typeof seed !== 'string' || !seed.length || seed.length > 64) throw Error('Invalid route seed.')
    const ids = [0, 1, 2].map((level) => {
      const pool = puzzles.filter((p) => p.level === level)
      return pool[hash(seed + ':' + level) % pool.length].id
    })
    return { version: 1, seed, puzzleIds: ids, stage: 0, board: initialBoard(puzzle(ids[0])), revision: 0, startedAt: now, finishedAt: null, splits: [], moves: 0, stageMoves: 0, log: [] }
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
      if (run.stage === 2) next.finishedAt = now
      else { next.stage++; next.stageMoves = 0; next.board = initialBoard(puzzle(next.puzzleIds[next.stage])) }
    }
    return next
  }
  function restoreRun(saved, now = Date.now()) {
    try {
      if (saved?.version !== 1 || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Array.isArray(saved.log) || saved.log.length > 6000) return null
      let run = createRun(saved.seed, saved.startedAt), previous = run.startedAt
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
