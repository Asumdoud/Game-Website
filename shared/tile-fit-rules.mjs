// Independently implemented placement/clearing rules and seeded piece generation.
const shapes = (text) => text.split(' ').map((shape) => shape.split('/').flatMap((row, r) => [...row].flatMap((cell, c) => cell === '#' ? [[r, c]] : [])))
export const TILE_SHAPES = [
  shapes('# ## #/# #./## .#/## ##/.# ##/#.'),
  shapes('### #/#/# ##/## #### #/#/#/# #./#./## .#/.#/## ###/.#. ##./.## .##/##.'),
  shapes('##### #/#/#/#/# #../#../### ..#/..#/### .#./###/.#. ###/###/### ###/#../#.. ###/..#/..#'),
]
function hash(seed) { let n = 2166136261; for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return n >>> 0 }
function roll(cursor) { cursor.value = (cursor.value + 0x6d2b79f5) >>> 0; let x = cursor.value; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }
export function tileBounds(cells) { return { height: 1 + Math.max(...cells.map(([r]) => r)), width: 1 + Math.max(...cells.map(([, c]) => c)) } }
function oversized(cursor) {
  // Grow a connected polyomino rather than using any reference piece-generation code.
  for (let attempt = 0; attempt < 80; attempt++) {
    const target = 10 + Math.floor(roll(cursor) * 7), occupied = new Set([Math.floor(roll(cursor) * 16)])
    while (occupied.size < target) {
      const edge = new Set()
      for (const id of occupied) for (const d of [-4, 4, -1, 1]) { const n = id + d; if (n >= 0 && n < 16 && (Math.abs(d) === 4 || Math.floor(id / 4) === Math.floor(n / 4)) && !occupied.has(n)) edge.add(n) }
      occupied.add([...edge][Math.floor(roll(cursor) * edge.size)])
    }
    const cells = [...occupied].sort((a, b) => a - b).map((n) => [Math.floor(n / 4), n % 4])
    if (cells.some(([r]) => r === 0) && cells.some(([r]) => r === 3) && cells.some(([, c]) => c === 0) && cells.some(([, c]) => c === 3)) return cells
  }
  return Array.from({ length: 16 }, (_, i) => [Math.floor(i / 4), i % 4])
}
function nextPiece(state, big = false) {
  const normal = { value: state.normalRng }, huge = { value: state.bigRng }
  let cells
  if (big) { cells = state.preview; state.preview = oversized(huge) }
  else { const choice = roll(normal), pool = TILE_SHAPES[choice < .12 ? 0 : choice < .60 ? 1 : 2]; cells = pool[Math.floor(roll(normal) * pool.length)] }
  const id = state.nextId++
  state.normalRng = normal.value; state.bigRng = huge.value
  return { id, cells: cells.map((c) => [...c]), oversized: big, shade: id % 5 + 1 }
}
export function tileFits(board, cells, row, col) {
  return Number.isInteger(row) && Number.isInteger(col) && cells.every(([dr, dc]) => row + dr >= 0 && row + dr < 9 && col + dc >= 0 && col + dc < 9 && board[(row + dr) * 9 + col + dc] === 0)
}
export function tilePlacements(board, cells) {
  const out = []
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (tileFits(board, cells, r, c)) out.push([r, c])
  return out
}
export function tileClears(board) {
  const groups = []
  for (let r = 0; r < 9; r++) { const ids = Array.from({ length: 9 }, (_, c) => r * 9 + c); if (ids.every((i) => board[i] !== 0)) groups.push({ type: 'row', index: r, cells: ids }) }
  for (let c = 0; c < 9; c++) { const ids = Array.from({ length: 9 }, (_, r) => r * 9 + c); if (ids.every((i) => board[i] !== 0)) groups.push({ type: 'column', index: c, cells: ids }) }
  for (let box = 0; box < 9; box++) { const ids = Array.from({ length: 9 }, (_, i) => (Math.floor(box / 3) * 3 + Math.floor(i / 3)) * 9 + box % 3 * 3 + i % 3); if (ids.every((i) => board[i] !== 0)) groups.push({ type: 'box', index: box, cells: ids }) }
  return { groups, cells: [...new Set(groups.flatMap((g) => g.cells))].sort((a, b) => a - b) }
}
export function createTileRun(seed, now = Date.now()) {
  if (typeof seed !== 'string' || !seed.length || seed.length > 64) throw Error('Invalid Tile Fit seed.')
  const big = { value: hash(seed + ':oversized') }
  const state = { version: 1, seed, board: Array(81).fill(0), tray: [], normalRng: hash(seed), bigRng: 0, preview: oversized(big), nextId: 0, moves: 0, sinceBig: 0, combo: 0, misses: 0, score: 0, revision: 0, startedAt: now, endedAt: null, reason: null, last: null, history: [] }
  state.bigRng = big.value
  state.tray = Array.from({ length: 3 }, () => nextPiece(state))
  return state
}
export function advanceTile(run, action, now = Date.now()) {
  if (run.endedAt !== null) throw Error('This run has ended.')
  if (action.type !== 'tile-place') throw Error('Unknown Tile Fit action.')
  const piece = run.tray.find((p) => p.id === action.pieceId)
  if (!piece || !tileFits(run.board, piece.cells, action.row, action.col)) throw Error('Choose a current tray piece and an empty space where it fits.')
  if (!Number.isFinite(now) || now < run.startedAt || (run.history.length && now < run.history.at(-1).at)) throw Error('Invalid move time.')
  const placed = piece.cells.map(([r, c]) => (action.row + r) * 9 + action.col + c), board = [...run.board]
  placed.forEach((i) => { board[i] = piece.shade })
  const cleared = tileClears(board), units = cleared.groups.length, combo = units ? run.combo + 1 : run.misses + 1 >= 3 ? 0 : run.combo
  const perfect = units > 0 && board.every((v, i) => v === 0 || cleared.cells.includes(i))
  const bonus = units ? Math.round(units * units * 100 * (1 + (combo - 1) * .5)) + (perfect ? 1000 : 0) : 0
  const colors = cleared.cells.map((i) => board[i])
  cleared.cells.forEach((i) => { board[i] = 0 })
  const next = { ...run, board, tray: run.tray.filter((p) => p.id !== piece.id), moves: run.moves + 1, sinceBig: (run.sinceBig + 1) % 10, revision: run.revision + 1,
    combo, misses: units || run.misses + 1 >= 3 ? 0 : run.misses + 1, score: run.score + placed.length * 10 + bonus,
    history: [...run.history, { type: 'tile-place', pieceId: piece.id, row: action.row, col: action.col, at: now }],
    last: { placed, cleared: cleared.cells, colors, units, combo, bonus, perfect, points: placed.length * 10 + bonus, at: now } }
  next.tray.push(nextPiece(next, next.sinceBig === 0))
  if (!next.tray.some((p) => tilePlacements(board, p.cells).length)) { next.endedAt = now; next.reason = 'locked' }
  return next
}
export function restoreTileRun(saved, now = Date.now()) {
  try {
    if (saved?.version !== 1 || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Array.isArray(saved.history) || saved.history.length > 50000) return null
    let run = createTileRun(saved.seed, saved.startedAt)
    for (const event of saved.history) { if (!Number.isFinite(event.at) || event.at > now) return null; run = advanceTile(run, event, event.at) }
    return run
  } catch { return null }
}
export function publicTileRun(run) {
  const { seed: _seed, normalRng: _normal, bigRng: _big, nextId: _nextId, history: _history, ...visible } = run
  return visible
}
