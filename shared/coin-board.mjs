export const coinDirections = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
export const coinTiming = { slide: 250, catch: 180, spawn: [3000, 2500, 2000], chase: [500, 450, 400] }
export function coinNeighbor(puzzle, cell, direction) {
  const vector = coinDirections[direction]
  if (!vector) return null
  const x = cell % puzzle.size + vector[0], y = Math.floor(cell / puzzle.size) + vector[1]
  const next = y * puzzle.size + x
  return x < 0 || x >= puzzle.size || y < 0 || y >= puzzle.size || puzzle.walls.includes(next) ? null : next
}
export function coinSlidePath(puzzle, position, direction) {
  if (!Object.hasOwn(coinDirections, direction)) throw Error('Choose a cardinal direction.')
  const path = []
  for (let i = 0; i < puzzle.size; i++) {
    const next = coinNeighbor(puzzle, position, direction)
    if (next === null) break
    path.push(next); position = next
  }
  return path
}
export function nextCoinChaser(puzzle, from, target) {
  if (from === target) return from
  const queue = [from], first = new Map([[from, from]])
  for (let i = 0; i < queue.length; i++) {
    for (const direction of Object.keys(coinDirections)) {
      const next = coinNeighbor(puzzle, queue[i], direction)
      if (next === null || first.has(next)) continue
      first.set(next, queue[i] === from ? next : first.get(queue[i]))
      if (next === target) return first.get(next)
      queue.push(next)
    }
  }
  return from
}
export function initialCoinBoard(puzzle) {
  return { position: puzzle.start, remaining: [...puzzle.coins], chaser: null, spawnAt: null, nextChaseAt: null, resetAt: null, winAt: null, lastMoveAt: null }
}
export function applyCoinSlide(puzzle, board, direction, now, level) {
  if (board.resetAt !== null || board.winAt !== null) throw Error('Wait for this stage to reset or advance.')
  if (board.lastMoveAt !== null && now - board.lastMoveAt < coinTiming.slide) throw Error('Let this slide finish first.')
  const path = coinSlidePath(puzzle, board.position, direction)
  if (!path.length) throw Error('There is a wall in that direction.')
  let collision = board.chaser !== null ? path.indexOf(board.chaser) : -1
  if (board.chaser === board.position) collision = 0
  const traversed = collision < 0 ? path : path.slice(0, collision + 1)
  const collected = new Set(traversed)
  const next = { ...board, position: traversed.at(-1), remaining: board.remaining.filter((c) => !collected.has(c)), lastMoveAt: now }
  if (next.spawnAt === null && next.chaser === null) next.spawnAt = now + coinTiming.spawn[level]
  if (!next.remaining.length) next.winAt = now + Math.max(300, traversed.length * 20 + 280)
  else if (collision >= 0) next.resetAt = now + Math.max(180, Math.round(coinTiming.slide * (collision + 1) / path.length) + coinTiming.catch)
  return next
}
