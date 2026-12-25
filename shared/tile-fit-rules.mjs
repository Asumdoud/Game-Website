// Independently implemented placement/clearing rules and seeded piece generation.
const shapes = (text) => text.split(' ').map((shape) => shape.split('/').flatMap((row, r) => [...row].flatMap((cell, c) => cell === '#' ? [[r, c]] : [])))
export const BOARD_SIZE = 8
export const OVERSIZED_INTERVAL = 20
export const TILE_SHAPES = [
  shapes('# ## #/# #./## .#/## ##/.# ##/#.'),
  shapes('### #/#/# ##/## #### #/#/#/# #./#./## .#/.#/## ###/.#. ##./.## .##/##.'),
  shapes('##### #/#/#/#/# #../#../### ..#/..#/### .#./###/.#. ###/###/### ###/#../#.. ###/..#/..#'),
]
function hash(seed) { let n = 2166136261; for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return n >>> 0 }
function roll(cursor) { cursor.value = (cursor.value + 0x6d2b79f5) >>> 0; let x = cursor.value; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }
export function tileBounds(cells) { return { height: 1 + Math.max(...cells.map(([r]) => r)), width: 1 + Math.max(...cells.map(([, c]) => c)) } }
export function createOversizedFallbackShape(cursor, requestedSize) {
  if (!Number.isInteger(requestedSize) || requestedSize < 6 || requestedSize > 10) throw Error('Invalid oversized fallback size.')
  const target = Math.max(7, requestedSize), occupied = new Set([0, 4, 8, 12, 13, 14, 15])
  if (requestedSize > 6) roll(cursor) // Preserve deterministic v2 RNG consumption while using a connected seven-cell base.
  while (occupied.size < target) {
    const edge = new Set()
    for (const id of occupied) for (const d of [-4, 4, -1, 1]) { const n = id + d; if (n >= 0 && n < 16 && (Math.abs(d) === 4 || Math.floor(id / 4) === Math.floor(n / 4)) && !occupied.has(n)) edge.add(n) }
    occupied.add([...edge][Math.floor(roll(cursor) * edge.size)])
  }
  return [...occupied].sort((a, b) => a - b).map((n) => [Math.floor(n / 4), n % 4])
}
function boardSize(board) {
  const size = Math.sqrt(board.length)
  if (!Number.isInteger(size)) throw Error('Invalid tile board.')
  return size
}
function oversized(cursor, version) {
  const min = version === 1 ? 10 : 6, max = version === 1 ? 16 : 10
  for (let attempt = 0; attempt < 80; attempt++) {
    const target = min + Math.floor(roll(cursor) * (max - min + 1)), occupied = new Set([Math.floor(roll(cursor) * 16)])
    while (occupied.size < target) {
      const edge = new Set()
      for (const id of occupied) for (const d of [-4, 4, -1, 1]) { const n = id + d; if (n >= 0 && n < 16 && (Math.abs(d) === 4 || Math.floor(id / 4) === Math.floor(n / 4)) && !occupied.has(n)) edge.add(n) }
      occupied.add([...edge][Math.floor(roll(cursor) * edge.size)])
    }
    const cells = [...occupied].sort((a, b) => a - b).map((n) => [Math.floor(n / 4), n % 4])
    if (cells.some(([r]) => r === 0) && cells.some(([r]) => r === 3) && cells.some(([, c]) => c === 0) && cells.some(([, c]) => c === 3)) return cells
  }
  if (version === 1) return Array.from({ length: 16 }, (_, i) => [Math.floor(i / 4), i % 4])
  const target = min + Math.floor(roll(cursor) * (max - min + 1))
  return createOversizedFallbackShape(cursor, target)
}
function nextPiece(state, big = false) {
  const normal = { value: state.normalRng }, huge = { value: state.bigRng }
  let cells
  if (big) { cells = state.preview; state.preview = oversized(huge, state.version) }
  else { const choice = roll(normal), pool = TILE_SHAPES[choice < .12 ? 0 : choice < .60 ? 1 : 2]; cells = pool[Math.floor(roll(normal) * pool.length)] }
  const id = state.nextId++
  state.normalRng = normal.value; state.bigRng = huge.value
  return { id, cells: cells.map((c) => [...c]), oversized: big, shade: id % 5 + 1 }
}
export function tileFits(board, cells, row, col) {
  const size = boardSize(board)
  return Number.isInteger(row) && Number.isInteger(col) && cells.every(([dr, dc]) => row + dr >= 0 && row + dr < size && col + dc >= 0 && col + dc < size && board[(row + dr) * size + col + dc] === 0)
}
export function retainValidTileAnchor(previous, candidate, board, cells) {
  return candidate && tileFits(board, cells, candidate.row, candidate.col) ? candidate : previous
}
export function tileAnchorAfterClick(previous, candidate, board, cells) {
  const isValid = !!candidate && tileFits(board, cells, candidate.row, candidate.col)
  return { anchor: candidate, lastValidAnchor: isValid ? candidate : previous, status: isValid ? 'ready' : 'invalid' }
}
export function tilePlacements(board, cells) {
  const size = boardSize(board), out = []
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (tileFits(board, cells, r, c)) out.push([r, c])
  return out
}
export function tileClears(board, includeBoxes = board.length === 81) {
  const size = boardSize(board), groups = []
  for (let r = 0; r < size; r++) { const ids = Array.from({ length: size }, (_, c) => r * size + c); if (ids.every((i) => board[i] !== 0)) groups.push({ type: 'row', index: r, cells: ids }) }
  for (let c = 0; c < size; c++) { const ids = Array.from({ length: size }, (_, r) => r * size + c); if (ids.every((i) => board[i] !== 0)) groups.push({ type: 'column', index: c, cells: ids }) }
  if (includeBoxes && size === 9) for (let box = 0; box < 9; box++) { const ids = Array.from({ length: 9 }, (_, i) => (Math.floor(box / 3) * 3 + Math.floor(i / 3)) * 9 + box % 3 * 3 + i % 3); if (ids.every((i) => board[i] !== 0)) groups.push({ type: 'box', index: box, cells: ids }) }
  return { groups, cells: [...new Set(groups.flatMap((g) => g.cells))].sort((a, b) => a - b) }
}
export function tileAnchorFromPointer({ clientX, clientY, rect, pieceWidth, pieceHeight, boardSize: size = BOARD_SIZE }) {
  const cell = rect.width / size
  return { row: Math.round((clientY - rect.top) / cell - pieceHeight / 2), col: Math.round((clientX - rect.left) / cell - pieceWidth / 2) }
}
export function tileAnchorForClick({ pointerClick, currentAnchor, clientX, clientY, rect, pieceWidth, pieceHeight, boardSize = BOARD_SIZE }) {
  return pointerClick ? tileAnchorFromPointer({ clientX, clientY, rect, pieceWidth, pieceHeight, boardSize }) : currentAnchor
}
export function tilePreviewGeometry({ anchor, firstCellRect, pieceWidth, pieceHeight }) {
  const cellWidth = firstCellRect.width, cellHeight = firstCellRect.height
  return {
    left: firstCellRect.left + anchor.col * cellWidth,
    top: firstCellRect.top + anchor.row * cellHeight,
    width: pieceWidth * cellWidth,
    height: pieceHeight * cellHeight,
    cellWidth,
    cellHeight,
  }
}
export function tileAnchorForHover({ currentAnchor, lastValidAnchor = currentAnchor, clientX, clientY, rect, pieceWidth, pieceHeight, boardSize = BOARD_SIZE }) {
  const inside = clientX >= rect.left && clientX <= rect.left + rect.width && clientY >= rect.top && clientY <= rect.top + rect.height
  return inside ? tileAnchorFromPointer({ clientX, clientY, rect, pieceWidth, pieceHeight, boardSize }) : lastValidAnchor ?? currentAnchor
}
export function moveTileAnchor(anchor, key, size = BOARD_SIZE, cells = null) {
  const delta = { ArrowUp: [ -1, 0 ], ArrowDown: [ 1, 0 ], ArrowLeft: [ 0, -1 ], ArrowRight: [ 0, 1 ] }[key]
  if (!delta) return anchor
  const { height, width } = cells?.length ? tileBounds(cells) : { height: 1, width: 1 }
  return { row: Math.max(0, Math.min(size - height, anchor.row + delta[0])), col: Math.max(0, Math.min(size - width, anchor.col + delta[1])) }
}
export function createTileRun(seed, now = Date.now(), version = 2) {
  if (typeof seed !== 'string' || !seed.length || seed.length > 64) throw Error('Invalid Tile Fit seed.')
  if (![1, 2].includes(version)) throw Error('Invalid Tile Fit rules version.')
  const big = { value: hash(seed + ':oversized') }, size = version === 1 ? 9 : BOARD_SIZE
  const state = { version, seed, board: Array(size * size).fill(0), tray: [], normalRng: hash(seed), bigRng: 0, preview: oversized(big, version), nextId: 0, moves: 0, sinceBig: 0, combo: 0, misses: 0, score: 0, revision: 0, startedAt: now, endedAt: null, reason: null, last: null, history: [] }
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
  const size = boardSize(run.board), interval = run.version === 1 ? 10 : OVERSIZED_INTERVAL
  const placed = piece.cells.map(([r, c]) => (action.row + r) * size + action.col + c), board = [...run.board]
  placed.forEach((i) => { board[i] = piece.shade })
  const cleared = tileClears(board, run.version === 1), units = cleared.groups.length, combo = units ? run.combo + 1 : run.misses + 1 >= 3 ? 0 : run.combo
  const perfect = units > 0 && board.every((v, i) => v === 0 || cleared.cells.includes(i))
  const bonus = units ? Math.round(units * units * 100 * (1 + (combo - 1) * .5)) + (perfect ? 1000 : 0) : 0
  const colors = cleared.cells.map((i) => board[i])
  cleared.cells.forEach((i) => { board[i] = 0 })
  const moves = run.moves + 1, sinceBig = moves % interval
  const next = { ...run, board, tray: run.tray.filter((p) => p.id !== piece.id), moves, sinceBig, revision: run.revision + 1,
    combo, misses: units || run.misses + 1 >= 3 ? 0 : run.misses + 1, score: run.score + placed.length * 10 + bonus,
    history: [...run.history, { type: 'tile-place', pieceId: piece.id, row: action.row, col: action.col, at: now }],
    last: { placed, cleared: cleared.cells, colors, units, combo, bonus, perfect, points: placed.length * 10 + bonus, at: now } }
  next.tray.push(nextPiece(next, sinceBig === 0))
  if (!next.tray.some((p) => tilePlacements(board, p.cells).length)) { next.endedAt = now; next.reason = 'locked' }
  return next
}
export function restoreTileRun(saved, now = Date.now()) {
  try {
    if (![1, 2].includes(saved?.version) || !Number.isFinite(saved.startedAt) || saved.startedAt < 1262304000000 || saved.startedAt > now || !Array.isArray(saved.history) || saved.history.length > 50000) return null
    let run = createTileRun(saved.seed, saved.startedAt, saved.version)
    for (const event of saved.history) { if (!Number.isFinite(event.at) || event.at > now) return null; run = advanceTile(run, event, event.at) }
    return run
  } catch { return null }
}
export function publicTileRun(run) {
  const { seed: _seed, normalRng: _normal, bigRng: _big, nextId: _nextId, history: _history, ...visible } = run
  return visible
}
