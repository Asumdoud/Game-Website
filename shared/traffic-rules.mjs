import puzzles from './traffic-puzzles.json' with { type: 'json' }
export const trafficPuzzles = puzzles
export function trafficPuzzle(id) {
  const puzzle = puzzles.find((p) => p.id === id)
  if (!puzzle) throw Error('Unknown traffic puzzle.')
  return puzzle
}
export function initialTrafficBoard(puzzle) {
  return puzzle.cars.map((c) => c.pos)
}
const cell = (c, pos, offset) => c.axis === 'h'
  ? c.lane * 6 + pos + offset : (pos + offset) * 6 + c.lane
export function validateTrafficBoard(puzzle, board) {
  if (!Array.isArray(board) || board.length !== puzzle.cars.length) throw Error('Invalid board.')
  const occupied = new Set(puzzle.blocks)
  puzzle.cars.forEach((c, i) => {
    const pos = board[i]
    if (!Number.isInteger(pos) || pos < 0 || pos + c.length > 6) throw Error('Invalid vehicle position.')
    for (let k = 0; k < c.length; k++) {
      const square = cell(c, pos, k)
      if (occupied.has(square)) throw Error('Vehicles cannot overlap another vehicle or blocker.')
      occupied.add(square)
    }
  })
  return occupied
}
export function moveTraffic(puzzle, board, id, to) {
  validateTrafficBoard(puzzle, board)
  const index = puzzle.cars.findIndex((c) => c.id === id), c = puzzle.cars[index]
  if (!c || !Number.isInteger(to) || to === board[index]) throw Error('Choose a different grid position.')
  const escaping = c.id === 'R' && to === 6
  if (to < 0 || (!escaping && to + c.length > 6)) throw Error('Keep the vehicle on the board.')
  const occupied = new Set(puzzle.blocks)
  puzzle.cars.forEach((car, i) => {
    if (i !== index) for (let k = 0; k < car.length; k++) occupied.add(cell(car, board[i], k))
  })
  const direction = Math.sign(to - board[index])
  // Check every traversed square, not just the destination: cars cannot jump obstacles.
  for (let p = board[index] + direction; direction > 0 ? p <= to : p >= to; p += direction) {
    for (let k = 0; k < c.length; k++) {
      if (p + k >= 6 && escaping) continue
      if (occupied.has(cell(c, p, k))) throw Error('The lane is blocked.')
    }
  }
  const next = [...board]
  next[index] = to
  return { board: next, escaped: escaping }
}
export function trafficMoves(puzzle, board, id) {
  const c = puzzle.cars.find((car) => car.id === id)
  if (!c) return []
  const legal = []
  for (let to = 0; to <= (id === 'R' ? 6 : 6 - c.length); to++) {
    try { moveTraffic(puzzle, board, id, to); legal.push(to) } catch { /* Blocked. */ }
  }
  return legal
}
function hash(text) {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  return h
}
export function createTrafficRun(seed, now = Date.now()) {
  if (typeof seed !== 'string' || !seed.length || seed.length > 64) throw Error('Invalid route seed.')
  const ids = [0, 1, 2].map((level) => {
    const pool = puzzles.filter((p) => p.level === level)
    return pool[hash(seed + ':' + level) % pool.length].id
  })
  return {
    version: 1, seed, puzzleIds: ids, stage: 0,
    board: initialTrafficBoard(trafficPuzzle(ids[0])), revision: 0,
    startedAt: now, finishedAt: null, splits: [], moves: 0, stageMoves: 0, log: [],
  }
}
export function advanceTraffic(run, action, now = Date.now()) {
  if (run.finishedAt !== null) throw Error('This route is complete.')
  if (run.log.length >= 6000) throw Error('Route move limit reached. Start a new route.')
  const puzzle = trafficPuzzle(run.puzzleIds[run.stage])
  let board, escaped = false
  if (action.type === 'traffic-reset') board = initialTrafficBoard(puzzle)
  else if (action.type === 'traffic-move') ({ board, escaped } = moveTraffic(puzzle, run.board, action.carId, action.to))
  else throw Error('Unknown traffic action.')
  const next = {
    ...run, board, revision: run.revision + 1,
    moves: run.moves + (action.type === 'traffic-move' ? 1 : 0),
    stageMoves: action.type === 'traffic-reset' ? 0 : run.stageMoves + 1,
    log: [...run.log, { type: action.type, ...(action.type === 'traffic-move' ? { carId: action.carId, to: action.to } : {}), at: now }],
  }
  if (escaped) {
    next.splits = [...run.splits, { elapsed: Math.max(0, now - run.startedAt), moves: next.stageMoves }]
    if (run.stage === 2) next.finishedAt = now
    else {
      next.stage++
      next.stageMoves = 0
      next.board = initialTrafficBoard(trafficPuzzle(next.puzzleIds[next.stage]))
    }
  }
  return next
}
export function publicTrafficRun(run) {
  const { log: _log, ...visible } = run
  return visible
}
export function restoreTrafficRun(saved, now = Date.now()) {
  try {
    if (saved?.version !== 1 || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Array.isArray(saved.log) || saved.log.length > 6000) return null
    let run = createTrafficRun(saved.seed, saved.startedAt), previous = run.startedAt
    for (const event of saved.log) {
      if (!Number.isFinite(event.at) || event.at < previous || event.at > now) return null
      run = advanceTraffic(run, event, event.at)
      previous = event.at
    }
    return run
  } catch { return null }
}
export function trafficTime(ms) {
  const centis = Math.floor(Math.max(0, ms) / 10)
  return `${Math.floor(centis / 6000)}:${String(Math.floor(centis / 100) % 60).padStart(2, '0')}.${String(centis % 100).padStart(2, '0')}`
}
