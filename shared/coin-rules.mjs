import puzzles from './coin-puzzles.json' with { type: 'json' }
import { routePuzzleIds } from './staged-run.mjs'
import { initialCoinBoard, applyCoinSlide, nextCoinChaser, coinTiming } from './coin-board.mjs'
export const coinPuzzles = puzzles
export function coinPuzzle(id) { const p = puzzles.find((p) => p.id === id); if (!p) throw Error('Unknown coin maze.'); return p }
export function createCoinRun(seed, now = Date.now()) {
  const puzzleIds = routePuzzleIds(puzzles, seed, true)
  return { version: 2, seed, puzzleIds, stage: 0, board: initialCoinBoard(coinPuzzle(puzzleIds[0])), revision: 0, createdAt: now, startedAt: null, finishedAt: null, splits: [], moves: 0, stageMoves: 0, log: [], deaths: 0, simulatedAt: now }
}
export function tickCoin(run, now = Date.now()) {
  if (run.finishedAt !== null || now < run.simulatedAt || (run.version === 2 && run.startedAt === null)) return { run, changed: false }
  let next = { ...run, board: { ...run.board }, simulatedAt: now }, changed = false
  // Only scheduled chaser/catch/stage events run here; clients cannot submit world positions.
  for (let n = 0; n < 1000; n++) {
    const b = next.board, p = coinPuzzle(next.puzzleIds[next.stage])
    if (b.winAt !== null) {
      if (b.winAt > now) break
      const at = b.winAt
      next.splits = [...next.splits, { elapsed: at - run.startedAt, moves: next.stageMoves }]
      next.revision++; changed = true
      if (next.stage === 2) { next.finishedAt = at; break }
      next.stage++; next.stageMoves = 0; next.board = initialCoinBoard(coinPuzzle(next.puzzleIds[next.stage])); continue
    }
    if (b.resetAt !== null) {
      if (b.resetAt > now) break
      next.board = initialCoinBoard(p); next.stageMoves = 0; next.deaths++; next.revision++; changed = true; continue
    }
    const at = b.chaser === null ? b.spawnAt : b.nextChaseAt
    if (at === null || at > now) break
    changed = true
    if (b.chaser === null) { b.chaser = p.start; b.spawnAt = null; b.nextChaseAt = at + coinTiming.chase[next.stage] }
    else {
      b.chaser = nextCoinChaser(p, b.chaser, b.position)
      b.nextChaseAt = at + coinTiming.chase[next.stage]
      if (b.chaser === b.position) b.resetAt = at + coinTiming.catch
    }
  }
  return { run: next, changed }
}
export function advanceCoin(run, action, now = Date.now()) {
  if (now < run.simulatedAt) throw Error('Game time cannot move backwards.')
  let next = tickCoin(run, now).run
  if (next.finishedAt !== null) throw Error('This route is complete.')
  if (next.log.length >= 6000) throw Error('Route action limit reached. Start a new route.')
  const p = coinPuzzle(next.puzzleIds[next.stage])
  if (action.type === 'coin-reset') { next = { ...next, board: initialCoinBoard(p), stageMoves: 0 } }
  else if (action.type === 'coin-move') {
    next = { ...next, board: applyCoinSlide(p, next.board, action.direction, now, next.stage, { legacyTiming: next.version === 1 }), startedAt: next.version === 2 && next.startedAt === null ? now : next.startedAt, moves: next.moves + 1, stageMoves: next.stageMoves + 1 }
  } else throw Error('Unknown coin-maze action.')
  return { ...next, simulatedAt: now, revision: next.revision + 1, log: [...next.log, { type: action.type, ...(action.type === 'coin-move' ? { direction: action.direction } : {}), at: now }] }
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
    if (![1, 2].includes(saved?.version) || !Number.isFinite(saved.simulatedAt) || saved.simulatedAt > now || !Array.isArray(saved.log) || saved.log.length > 6000) return null
    const createdAt = saved.version === 1 ? saved.startedAt : saved.createdAt
    if (!Number.isFinite(createdAt) || createdAt < 1262304000000 || createdAt > now) return null
    if (saved.version === 1 && saved.startedAt !== createdAt) return null
    if (saved.version === 2 && saved.startedAt !== null && (!Number.isFinite(saved.startedAt) || saved.startedAt < createdAt || saved.startedAt > now)) return null
    let run = createCoinRun(saved.seed, createdAt)
    if (saved.version === 1) run = { ...run, version: 1, startedAt: createdAt }
    let last = createdAt
    for (const event of saved.log) {
      if (!Number.isFinite(event.at) || event.at < last || event.at > now) return null
      if (event.type === 'coin-pause') {
        if (!Number.isFinite(event.duration) || event.duration < 0 || event.at - event.duration < last) return null
        run = tickCoin(run, event.at - event.duration).run; run = resumeCoin(run, event.at)
      } else run = advanceCoin(run, event, event.at)
      last = event.at
    }
    if (saved.simulatedAt < last) return null
    const replayed = tickCoin(run, saved.simulatedAt).run
    if (saved.version === 2 && replayed.startedAt !== saved.startedAt) return null
    return resumeCoin(replayed, now)
  } catch { return null }
}
