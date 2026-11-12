import dictionary from './data/enable2k.json' with { type: 'json' }

export const WORD_HUNT_MS = 120_000
const lexicon = new Set(dictionary), prefixes = new Set()
for (const word of dictionary) for (let i = 1; i <= word.length; i++) prefixes.add(word.slice(0, i))
export const isHuntWord = (word) => typeof word === 'string' && lexicon.has(word.toUpperCase())
export const huntPoints = (length) => length === 3 ? 100 : length === 4 ? 400 : length === 5 ? 800 : length >= 6 && length <= 16 ? 2000 : 0
export const huntAdjacent = (a, b) => a !== b && Math.abs(a % 4 - b % 4) <= 1 && Math.abs(Math.floor(a / 4) - Math.floor(b / 4)) <= 1
const neighbors = Array.from({ length: 16 }, (_, i) => Array.from({ length: 16 }, (_, j) => j).filter((j) => huntAdjacent(i, j)))
export function huntPathWord(board, path) {
  if (!Array.isArray(board) || board.length !== 16 || !Array.isArray(path) || path.length < 3 || path.length > 16 || path.some((i) => !Number.isInteger(i) || i < 0 || i > 15) || new Set(path).size !== path.length || path.some((i, n) => n && !huntAdjacent(path[n - 1], i))) throw Error('Trace at least three adjacent tiles without using a tile twice.')
  return path.map((i) => board[i]).join('')
}
export function huntSolutions(board, limit = Infinity) {
  const found = new Map()
  function visit(i, mask, word, path) {
    if (found.size >= limit) return
    const next = word + board[i]
    if (!prefixes.has(next)) return
    const route = [...path, i], used = mask | (1 << i)
    if (lexicon.has(next) && !found.has(next)) found.set(next, route)
    for (const j of neighbors[i]) if (!(used & (1 << j))) visit(j, used, next, route)
  }
  for (let i = 0; i < 16; i++) visit(i, 0, '', [])
  return found
}
function random(seed) {
  let n = 2166136261
  for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0
  return () => { n += 0x6d2b79f5; let x = n; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }
}
function permute(board, roll) {
  const out = [...board]
  for (let i = 15; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  if (out.join('') === board.join('')) { const j = out.findIndex((c) => c !== out[0]); if (j > 0) [out[0], out[j]] = [out[j], out[0]] }
  return out
}
const boardCache = new Map()
export function huntBoards(seed) {
  if (typeof seed !== 'string' || !seed.length || seed.length > 64) throw Error('Invalid Word Hunt seed.')
  if (boardCache.has(seed)) return boardCache.get(seed).map((b) => [...b])
  const roll = random(seed), bag = 'AAAAAAAABBCDDDEEEEEEEEEEEEFFGGHHIIIIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSSSTTTTTTTTTUUUVWWXYZ'
  const quality = (b) => { const words = huntSolutions(b, 300); return words.size + [...words.keys()].filter((w) => w.length >= 5).length * 2 }
  let board, best = -1
  for (let n = 0; n < 24; n++) {
    const candidate = Array.from({ length: 16 }, () => bag[Math.floor(roll() * bag.length)])
    const count = candidate.filter((c) => 'AEIOU'.includes(c)).length
    if (count < 4 || count > 8) continue
    const score = quality(candidate)
    if (score > best) { best = score; board = candidate }
  }
  board ||= 'LETTERSANDWORDSA'.split('')
  const boards = [board]
  for (let shuffle = 0; shuffle < 3; shuffle++) {
    let candidate = permute(board, roll), highest = quality(candidate)
    for (let n = 0; n < 7; n++) { const next = permute(board, roll), score = quality(next); if (score > highest) { candidate = next; highest = score } }
    boards.push(candidate); board = candidate
  }
  if (boardCache.size >= 64) boardCache.delete(boardCache.keys().next().value)
  boardCache.set(seed, boards)
  return boards.map((b) => [...b])
}
export function createHuntRun(seed, now = Date.now()) {
  return { version: 1, seed, boards: huntBoards(seed), layout: 0, revision: 0, startedAt: now, deadline: now + WORD_HUNT_MS, endedAt: null, found: [], score: 0, history: [] }
}
export function advanceHunt(run, action, now = Date.now()) {
  if (run.endedAt !== null || now >= run.deadline || now < run.startedAt) throw Error('This round has ended.')
  if (run.history.length >= 1500) throw Error('Round action limit reached.')
  if (action.type === 'hunt-shuffle') {
    if (run.layout >= 3) throw Error('No shuffles left.')
    return { ...run, layout: run.layout + 1, revision: run.revision + 1, history: [...run.history, { type: action.type, at: now }] }
  }
  if (action.type !== 'hunt-word') throw Error('Unknown Word Hunt action.')
  const word = huntPathWord(run.boards[run.layout], action.path)
  if (!isHuntWord(word)) throw Error('Not in the word list.')
  if (run.found.includes(word)) throw Error('Already found!')
  return { ...run, revision: run.revision + 1, found: [...run.found, word], score: run.score + huntPoints(word.length), history: [...run.history, { type: action.type, path: [...action.path], at: now }] }
}
export function finishHunt(run, now = Date.now()) {
  return run.endedAt === null && now >= run.deadline ? { ...run, endedAt: run.deadline, revision: run.revision + 1 } : run
}
export function restoreHuntRun(saved, now = Date.now()) {
  try {
    if (saved?.version !== 1 || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Array.isArray(saved.history) || saved.history.length > 1500) return null
    let run = createHuntRun(saved.seed, saved.startedAt), previous = run.startedAt
    for (const event of saved.history) {
      if (!Number.isFinite(event.at) || event.at < previous || event.at > now) return null
      run = advanceHunt(run, event, event.at); previous = event.at
    }
    return finishHunt(run, now)
  } catch { return null }
}
export function publicHuntRun(run) {
  const { seed: _seed, history: _history, boards, ...visible } = run
  return { ...visible, board: [...boards[run.layout]] }
}
