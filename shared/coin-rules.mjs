import puzzles from './coin-puzzles.json' with { type: 'json' }
import { normalizeRouteOptions, routePuzzleIds } from './staged-run.mjs'
import { initialCoinBoard, applyCoinSlide, nextCoinChaser, coinTiming } from './coin-board.mjs'
export const coinPuzzles = puzzles
export function coinPuzzle(id) { const p = puzzles.find((p) => p.id === id); if (!p) throw Error('Unknown coin maze.'); return p }
function createCoinRunForVersion(seed, now, version, options = {}) {
  const route = normalizeRouteOptions(options)
  const puzzleIds = routePuzzleIds(puzzles, seed, true).slice(route.startStage, route.startStage + route.routeLength)
  return { version, seed, puzzleIds, ...(version >= 2 ? route : {}), stage: 0, board: initialCoinBoard(coinPuzzle(puzzleIds[0])), revision: 0, startedAt: now, finishedAt: null, splits: [], moves: 0, stageMoves: 0, log: [], deaths: 0, simulatedAt: now }
}
export function createCoinRun(seed, now = Date.now(), options = {}) {
  return createCoinRunForVersion(seed, now, 2, options)
}
export function tickCoin(run, now = Date.now()) {
  if (run.finishedAt !== null || now < run.simulatedAt) return { run, changed: false }
  let next = { ...run, board: { ...run.board }, simulatedAt: now }, changed = false
  // Only scheduled chaser/catch/stage events run here; clients cannot submit world positions.
  for (let n = 0; n < 1000; n++) {
    const b = next.board, p = coinPuzzle(next.puzzleIds[next.stage])
    if (b.winAt !== null) {
      if (b.winAt > now) break
      const at = b.winAt
      next.splits = [...next.splits, { elapsed: at - run.startedAt, moves: next.stageMoves }]
      next.revision++; changed = true
      if (next.stage === (next.routeLength ?? next.puzzleIds.length) - 1) { next.finishedAt = at; break }
      next.stage++; next.stageMoves = 0; next.board = initialCoinBoard(coinPuzzle(next.puzzleIds[next.stage])); continue
    }
    if (b.resetAt !== null) {
      if (b.resetAt > now) break
      next.board = initialCoinBoard(p); next.stageMoves = 0; next.deaths++; next.revision++; changed = true; continue
    }
    const at = b.chaser === null ? b.spawnAt : b.nextChaseAt
    if (at === null || at > now) break
    changed = true
    if (b.chaser === null) { b.chaser = p.start; b.spawnAt = null; b.nextChaseAt = at + coinTiming.chase[(next.startStage ?? 0) + next.stage] }
    else {
      b.chaser = nextCoinChaser(p, b.chaser, b.position)
      b.nextChaseAt = at + coinTiming.chase[(next.startStage ?? 0) + next.stage]
      if (b.chaser === b.position) b.resetAt = at + coinTiming.catch
    }
  }
  return { run: next, changed }
}
export function advanceCoin(run, action, now = Date.now()) {
  let next = tickCoin(run, now).run
  if (next.finishedAt !== null) throw Error('This route is complete.')
  if (next.log.length >= 6000) throw Error('Route action limit reached. Start a new route.')
  const p = coinPuzzle(next.puzzleIds[next.stage])
  if (action.type === 'coin-reset') { next = { ...next, board: initialCoinBoard(p), stageMoves: 0 } }
  else if (action.type === 'coin-move') {
    next = { ...next, board: applyCoinSlide(p, next.board, action.direction, now, (next.startStage ?? 0) + next.stage), moves: next.moves + 1, stageMoves: next.stageMoves + 1 }
  } else throw Error('Unknown coin-maze action.')
  return { ...next, revision: next.revision + 1, log: [...next.log, { type: action.type, ...(action.type === 'coin-move' ? { direction: action.direction } : {}), at: now }] }
}
// Solo pause/reload freezes pursuit only. The run's elapsed wall clock continues.
export function resumeCoin(run, now = Date.now()) {
  if (run.finishedAt !== null || now <= run.simulatedAt) return run
  if (run.log.length >= 6000) return run
  const duration = now - run.simulatedAt, board = { ...run.board }
  for (const key of ['spawnAt', 'nextChaseAt', 'resetAt', 'winAt', 'lastMoveAt']) if (board[key] !== null) board[key] += duration
  return { ...run, board, simulatedAt: now, log: [...run.log, { type: 'coin-pause', duration, at: now }] }
}
export function restoreCoinRun(saved, now = Date.now()) {
  try {
    if (![1, 2].includes(saved?.version) || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Number.isFinite(saved.simulatedAt) || saved.simulatedAt > now || !Array.isArray(saved.log) || saved.log.length > 6000) return null
    if (saved.version === 2 && (!Number.isInteger(saved.startStage) || !Number.isInteger(saved.routeLength))) return null
    const options = saved.version === 2 ? { startStage: saved.startStage, routeLength: saved.routeLength } : {}
    let run = createCoinRunForVersion(saved.seed, saved.startedAt, saved.version, options), last = saved.startedAt
    for (const event of saved.log) {
      if (!Number.isFinite(event.at) || event.at < last || event.at > now) return null
      if (event.type === 'coin-pause') {
        if (!Number.isFinite(event.duration) || event.duration < 0 || event.at - event.duration < last) return null
        run = tickCoin(run, event.at - event.duration).run; run = resumeCoin(run, event.at)
      } else run = advanceCoin(run, event, event.at)
      last = event.at
    }
    if (saved.simulatedAt < last) return null
    return resumeCoin(tickCoin(run, saved.simulatedAt).run, now)
  } catch { return null }
}
