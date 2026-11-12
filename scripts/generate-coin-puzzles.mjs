// Original maze generation and collection-route verification. No reference layouts are read.
import { writeFileSync } from 'node:fs'
import { coinSlidePath, initialCoinBoard, applyCoinSlide, nextCoinChaser, coinTiming } from '../shared/coin-board.mjs'
let state = 711202611
const random = (n) => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) % n }
const dirs = ['up', 'down', 'left', 'right'], vectors = [-34, 34, -2, 2]
function build() {
  const free = new Set([18]), stack = [18], nodes = 15 + random(49)
  while (free.size < nodes * 2 - 1 && stack.length) {
    const current = stack.at(-1), candidates = []
    for (const d of vectors) {
      const next = current + d, x = next % 17, y = Math.floor(next / 17)
      if (x > 0 && x < 16 && y > 0 && y < 16 && !free.has(next)) candidates.push(next)
    }
    if (!candidates.length) { stack.pop(); continue }
    const next = candidates[random(candidates.length)]
    free.add((current + next) / 2); free.add(next); stack.push(next)
  }
  // A few extra connections create loops and alternative pursuit paths.
  for (let i = 0; i < 6; i++) {
    const c = 18 + random(253)
    if (c % 17 && c % 17 < 16 && c < 272 && ((free.has(c - 1) && free.has(c + 1)) || (free.has(c - 17) && free.has(c + 17)))) free.add(c)
  }
  return { size: 17, start: 18, walls: Array.from({ length: 289 }, (_, i) => i).filter((i) => !free.has(i)) }
}
function reachable(p) {
  const queue = [p.start], seen = new Set(queue), coins = new Set()
  for (let i = 0; i < queue.length; i++) for (const d of dirs) {
    const path = coinSlidePath(p, queue[i], d)
    path.forEach((c) => coins.add(c))
    const end = path.at(-1)
    if (end !== undefined && !seen.has(end)) { seen.add(end); queue.push(end) }
  }
  coins.delete(p.start); return [...coins].sort((a, b) => a - b)
}
function plan(p) {
  const left = new Set(p.coins), result = []; let position = p.start
  for (let n = 0; n < 300 && left.size; n++) {
    const queue = [{ pos: position, directions: [] }], seen = new Set([position]); let found
    for (let i = 0; i < queue.length && !found; i++) for (const d of dirs) {
      const path = coinSlidePath(p, queue[i].pos, d)
      if (!path.length) continue
      const sequence = [...queue[i].directions, d]
      if (path.some((c) => left.has(c))) { found = sequence; break }
      const end = path.at(-1)
      if (!seen.has(end)) { seen.add(end); queue.push({ pos: end, directions: sequence }) }
    }
    if (!found) return null
    for (const d of found) { const path = coinSlidePath(p, position, d); path.forEach((c) => left.delete(c)); position = path.at(-1); result.push(d) }
  }
  return left.size ? null : result
}
function safe(p, solution) {
  let board = initialCoinBoard(p), now = 0
  for (const direction of solution) {
    now += 500
    if (board.spawnAt !== null && board.spawnAt <= now) { board.chaser = p.start; board.nextChaseAt = board.spawnAt + coinTiming.chase[p.level]; board.spawnAt = null }
    while (board.chaser !== null && board.nextChaseAt <= now) {
      board.chaser = nextCoinChaser(p, board.chaser, board.position); board.nextChaseAt += coinTiming.chase[p.level]
      if (board.chaser === board.position) return false
    }
    board = applyCoinSlide(p, board, direction, now, p.level)
    if (board.resetAt !== null) return false
  }
  return board.remaining.length === 0
}
const out = [], counts = [0, 0, 0]
for (let i = 0; i < 12000 && out.length < 12; i++) {
  const p = build(); p.coins = reachable(p)
  const level = p.coins.length >= 20 && p.coins.length <= 45 ? 0 : p.coins.length >= 46 && p.coins.length <= 75 ? 1 : p.coins.length >= 76 && p.coins.length <= 150 ? 2 : -1
  if (level < 0 || counts[level] >= 4) continue
  p.level = level; const solution = plan(p)
  if (!solution || !safe(p, solution)) continue
  p.id = `coin-${level}-${++counts[level]}`; p.solution = solution
  out.push(p); process.stdout.write(`${p.id}: ${p.coins.length} coins, ${solution.length} slides\n`)
}
if (out.length !== 12) throw Error('Insufficient safe mazes: ' + counts)
writeFileSync(new URL('../shared/coin-puzzles.json', import.meta.url), JSON.stringify(out, null, 2) + '\n')
