import { stagedRunRules } from './staged-run.mjs'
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
const rules = stagedRunRules({ puzzles, initialBoard: initialTrafficBoard, move: (p, board, action) => moveTraffic(p, board, action.carId, action.to), prefix: 'traffic', eventData: ({ carId, to }) => ({ carId, to }) })
export const createTrafficRun = rules.createRun
export const advanceTraffic = rules.advanceRun
export const restoreTrafficRun = rules.restoreRun
export { publicRouteRun as publicTrafficRun, routeTime as trafficTime } from './staged-run.mjs'
