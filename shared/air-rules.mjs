import puzzles from './air-puzzles.json' with { type: 'json' }
import { stagedRunRules } from './staged-run.mjs'
export const airPuzzles = puzzles
export const airDirections = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }
export function airPuzzle(id) {
  const puzzle = puzzles.find((p) => p.id === id)
  if (!puzzle) throw Error('Unknown ice puzzle.')
  return puzzle
}
export function initialAirBoard(puzzle) { return { position: puzzle.start, collected: 0 } }
export function slideAir(puzzle, board, direction) {
  if (!Object.hasOwn(airDirections, direction)) throw Error('Choose up, right, down or left.')
  const { size } = puzzle
  if (!Number.isInteger(board.position) || board.position < 0 || board.position >= size * size || puzzle.walls.includes(board.position) || !Number.isInteger(board.collected) || board.collected < 0 || board.collected > puzzle.keys.length) throw Error('Invalid puck state.')
  const [dx, dy] = airDirections[direction], walls = new Set(puzzle.walls)
  let position = board.position, collected = board.collected
  const path = []
  for (let step = 0; step < size; step++) {
    const x = position % size + dx, y = Math.floor(position / size) + dy
    if (x < 0 || x >= size || y < 0 || y >= size) break
    const next = y * size + x
    if (walls.has(next) || (next === puzzle.exit && collected < puzzle.keys.length)) break
    position = next; path.push(position)
    // Future keys are passable, but are collected only when active and crossed again.
    if (position === puzzle.keys[collected]) collected++
    if (position === puzzle.exit) return { board: { position, collected }, escaped: true, path }
  }
  if (!path.length) throw Error('There is a wall in that direction.')
  return { board: { position, collected }, escaped: false, path }
}
export function legalAirDirections(puzzle, board) {
  return Object.keys(airDirections).filter((direction) => { try { slideAir(puzzle, board, direction); return true } catch { return false } })
}
const rules = stagedRunRules({ puzzles, initialBoard: initialAirBoard, move: (p, board, action) => slideAir(p, board, action.direction), prefix: 'air', eventData: ({ direction }) => ({ direction }) })
export const createAirRun = rules.createRun
export const advanceAir = rules.advanceRun
export const restoreAirRun = rules.restoreRun
