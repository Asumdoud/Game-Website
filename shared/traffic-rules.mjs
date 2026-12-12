import { stagedRunRules } from './staged-run.mjs'
import puzzles from './traffic-puzzles.json' with { type: 'json' }

export const trafficPuzzles = puzzles
export const trafficBoardSizes = [6, 7, 8]

function boardSize(value = 6) {
  if (!trafficBoardSizes.includes(value)) throw Error('Choose a 6×6, 7×7, or 8×8 board.')
  return value
}

function expandedPuzzle(puzzle, size) {
  if (size === 6) return { ...puzzle, size }

  const cars = puzzle.cars.map((car) => ({ ...car }))
  const rowIds = ['L', 'M']
  const columnIds = ['N', 'O']
  for (let row = 6; row < size; row++) {
    const length = Math.min(3, size - 1)
    cars.push({ id: rowIds[row - 6], axis: 'h', lane: row, length, pos: Math.floor((size - length) / 2) })
  }
  for (let column = 6; column < size; column++) {
    const pos = column === 7 ? size - 2 : 0
    cars.push({ id: columnIds[column - 6], axis: 'v', lane: column, length: 2, pos })
  }

  const solution = puzzle.solution.map(([id, to]) => [id, id === 'R' && to === 6 ? size : to])
  return {
    ...puzzle,
    id: `${puzzle.id}-${size}x${size}`,
    size,
    blocks: puzzle.blocks.map((square) => Math.floor(square / 6) * size + square % 6),
    cars,
    solution,
  }
}

const puzzleSets = new Map(trafficBoardSizes.map((size) => [size, puzzles.map((puzzle) => expandedPuzzle(puzzle, size))]))
const puzzleIndexes = new Map([...puzzleSets].map(([size, list]) => [size, new Map(list.map((puzzle) => [puzzle.id, puzzle]))]))
const engines = new Map()

export function trafficPuzzlesForSize(size = 6) {
  return puzzleSets.get(boardSize(size))
}

export function trafficPuzzle(id, size = 6) {
  const found = puzzleIndexes.get(boardSize(size)).get(id)
  if (!found) throw Error('Unknown traffic puzzle.')
  return found
}

export function initialTrafficBoard(puzzle) {
  return puzzle.cars.map((car) => car.pos)
}

const cell = (vehicle, pos, offset, size) => vehicle.axis === 'h'
  ? vehicle.lane * size + pos + offset
  : (pos + offset) * size + vehicle.lane

export function validateTrafficBoard(puzzle, board) {
  const size = boardSize(puzzle.size ?? 6)
  if (!Array.isArray(board) || board.length !== puzzle.cars.length) throw Error('Invalid board.')
  const occupied = new Set(puzzle.blocks)
  puzzle.cars.forEach((car, i) => {
    const pos = board[i]
    const lane = car.lane
    if (!Number.isInteger(lane) || lane < 0 || lane >= size || !Number.isInteger(pos) || pos < 0 || pos + car.length > size) {
      throw Error('Invalid vehicle position.')
    }
    for (let k = 0; k < car.length; k++) {
      const square = cell(car, pos, k, size)
      if (occupied.has(square)) throw Error('Vehicles cannot overlap another vehicle or blocker.')
      occupied.add(square)
    }
  })
  return occupied
}

export function moveTraffic(puzzle, board, id, to) {
  const size = boardSize(puzzle.size ?? 6)
  validateTrafficBoard(puzzle, board)
  const index = puzzle.cars.findIndex((car) => car.id === id), car = puzzle.cars[index]
  if (!car || !Number.isInteger(to) || to === board[index]) throw Error('Choose a different grid position.')
  const escaping = car.id === 'R' && to === size
  if (to < 0 || (!escaping && to + car.length > size)) throw Error('Keep the vehicle on the board.')

  const occupied = new Set(puzzle.blocks)
  puzzle.cars.forEach((other, i) => {
    if (i !== index) for (let k = 0; k < other.length; k++) occupied.add(cell(other, board[i], k, size))
  })
  const direction = Math.sign(to - board[index])
  // Check every traversed square, not just the destination: vehicles cannot jump obstacles.
  for (let pos = board[index] + direction; direction > 0 ? pos <= to : pos >= to; pos += direction) {
    for (let k = 0; k < car.length; k++) {
      if (pos + k >= size && escaping) continue
      if (occupied.has(cell(car, pos, k, size))) throw Error('The lane is blocked.')
    }
  }
  const next = [...board]
  next[index] = to
  return { board: next, escaped: escaping }
}

export function trafficMoves(puzzle, board, id) {
  const size = boardSize(puzzle.size ?? 6)
  const car = puzzle.cars.find((vehicle) => vehicle.id === id)
  if (!car) return []
  const legal = []
  for (let to = 0; to <= (id === 'R' ? size : size - car.length); to++) {
    try { moveTraffic(puzzle, board, id, to); legal.push(to) } catch { /* Blocked. */ }
  }
  return legal
}

function engineForSize(size) {
  const dimension = boardSize(size)
  if (!engines.has(dimension)) {
    const engine = stagedRunRules({
      puzzles: trafficPuzzlesForSize(dimension),
      initialBoard: initialTrafficBoard,
      move: (puzzle, board, action) => moveTraffic(puzzle, board, action.carId, action.to),
      prefix: 'traffic',
      eventData: ({ carId, to }) => ({ carId, to }),
    })
    engines.set(dimension, engine)
  }
  return engines.get(dimension)
}

export function createTrafficRun(seed, now = Date.now(), options = {}) {
  const { boardSize: size = 6, startStage, routeLength } = typeof options === 'number' ? { boardSize: options } : options
  const dimension = boardSize(size)
  return { ...engineForSize(dimension).createRun(seed, now, { startStage, routeLength }), boardSize: dimension }
}

export function advanceTraffic(run, action, now = Date.now()) {
  const dimension = boardSize(run?.boardSize ?? 6)
  return engineForSize(dimension).advanceRun({ ...run, boardSize: dimension }, action, now)
}

export function restoreTrafficRun(saved, now = Date.now()) {
  try {
    const dimension = boardSize(saved?.boardSize ?? 6)
    const restored = engineForSize(dimension).restoreRun(saved, now)
    return restored ? { ...restored, boardSize: dimension } : null
  } catch {
    return null
  }
}

export { publicRouteRun as publicTrafficRun, routeTime as trafficTime } from './staged-run.mjs'
