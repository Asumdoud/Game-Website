import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TILE_SHAPES, createTileRun, advanceTile, tileBounds, tileFits, tilePlacements, tileClears, restoreTileRun } from '../shared/tile-fit-rules.mjs'
import * as tileFitRules from '../shared/tile-fit-rules.mjs'
import { startTileFit, tileFitAction, tileFitView, tileFitLeave, tileFitTick } from './games/tile-fit.js'
const now = 1794500000000
const room = (mode = 'competitive') => ({ phase: 'lobby', tileMode: mode, players: [{ id: 'a', name: 'Alice', score: 0 }, { id: 'b', name: 'Bob', score: 0 }] })
function firstMove(run) { const p = run.tray.find((p) => tilePlacements(run.board, p.cells).length); const [row, col] = tilePlacements(run.board, p.cells)[0]; return { type: 'tile-place', pieceId: p.id, row, col } }
function single(run) { return { ...run, tray: [{ id: 9000, cells: [[0, 0]], shade: 1, oversized: false }, ...run.tray.slice(1)] } }
test('piece pools contain the observed fixed orientations and seeded runs reproduce independently', () => {
  assert.equal(tileFitRules.BOARD_SIZE, 8)
  assert.equal(createTileRun('fixed', now).board.length, 64)
  assert.deepEqual(TILE_SHAPES.map((p) => p.length), [7, 10, 8])
  for (const shape of TILE_SHAPES.flat()) {
    assert.equal(new Set(shape.map((c) => c.join(','))).size, shape.length)
    assert.equal(Math.min(...shape.map(([r]) => r)), 0); assert.equal(Math.min(...shape.map(([, c]) => c)), 0)
    assert.ok(shape.length >= 1 && shape.length <= 9)
  }
  assert.deepEqual(createTileRun('fixed', now), createTileRun('fixed', now))
  assert.notDeepEqual(createTileRun('fixed', now).tray, createTileRun('different', now).tray)
})
test('each valid placement scores blocks, immediately refills one piece and rejects collisions, invalid slots and forged coordinates', () => {
  const run = createTileRun('place', now), before = structuredClone(run), action = firstMove(run), p = run.tray.find((p) => p.id === action.pieceId)
  const next = advanceTile(run, { ...action, score: 999999, board: Array(64).fill(0) }, now + 100)
  assert.deepEqual(run, before); assert.equal(next.tray.length, 3); assert.equal(next.score, p.cells.length * 10 + next.last.bonus)
  assert.deepEqual(next.tray.slice(0, 2).map((p) => p.id), run.tray.filter((p) => p.id !== action.pieceId).map((p) => p.id))
  assert.equal(next.tray[2].id, 3); assert.equal(next.revision, 1)
  assert.throws(() => advanceTile(next, action, now + 101), /current tray/)
  for (const bad of [{ ...action, row: -1 }, { ...action, col: 9 }, { ...action, row: .5 }, { ...action, pieceId: '0' }, { ...action, pieceId: 999 }, { type: 'rotate' }]) assert.throws(() => advanceTile(run, bad, now + 100))
  assert.equal(tileFits(Array(64).fill(1), [[0, 0]], 0, 0), false)
})
test('row and column intersections clear simultaneously without box clears', () => {
  let run = single(createTileRun('overlap', now))
  const union = new Set([...Array.from({ length: 8 }, (_, i) => i), ...Array.from({ length: 8 }, (_, i) => i * 8)])
  run.board = Array.from({ length: 64 }, (_, i) => i && union.has(i) ? 1 : 0)
  const next = advanceTile(run, { type: 'tile-place', pieceId: 9000, row: 0, col: 0 }, now + 1)
  assert.equal(next.last.units, 2); assert.equal(next.last.cleared.length, union.size)
  assert.equal(next.last.perfect, true); assert.equal(next.last.bonus, 1400); assert.equal(next.score, 1410)
  assert.ok(next.board.every((v) => v === 0)); assert.equal(next.combo, 1)
  assert.equal(tileClears(Array(64).fill(1)).groups.length, 16)
})
test('combo multiplier grows by half, survives two non-clears and resets only on the third', () => {
  let run = single(createTileRun('combo', now)); run.combo = 1
  run.board = Array(64).fill(0); for (let i = 1; i < 8; i++) run.board[i] = 1
  run.board[63] = 1
  run = advanceTile(run, { type: 'tile-place', pieceId: 9000, row: 0, col: 0 }, now + 1)
  assert.equal(run.combo, 2); assert.equal(run.last.bonus, 150); assert.equal(run.last.perfect, false)
  for (let n = 1; n <= 3; n++) {
    run = single(run); run.board = Array(64).fill(0)
    run = advanceTile(run, { type: 'tile-place', pieceId: 9000, row: 4, col: 4 }, now + n + 1)
    assert.equal(run.combo, n < 3 ? 2 : 0)
    assert.equal(run.misses, n < 3 ? n : 0)
  }
})
test('oversized pieces are smaller and appended only once every twenty placements', () => {
  let run = createTileRun('a', now), bigCount = 0
  for (let move = 0; move < 40; move++) {
    run = { ...run, board: Array(64).fill(0) }
    const oldPreview = structuredClone(run.preview)
    run = advanceTile(run, firstMove(run), now + move + 1)
    const newPiece = run.tray.at(-1)
    assert.equal(newPiece.oversized, run.moves % 20 === 0)
    assert.equal(run.sinceBig, run.moves % 20)
    if (newPiece.oversized) { assert.deepEqual(newPiece.cells, oldPreview); bigCount++ }
    const shape = run.preview, seen = new Set([shape[0].join(',')])
    for (let n = 0; n < 16; n++) for (const [r, c] of shape) if (shape.some(([y, x]) => seen.has(`${y},${x}`) && Math.abs(y - r) + Math.abs(x - c) === 1)) seen.add(`${r},${c}`)
    assert.equal(seen.size, shape.length); assert.ok(shape.length >= 6 && shape.length <= 10)
    assert.deepEqual(tileBounds(shape), { height: 4, width: 4 })
  }
  assert.equal(bigCount, 2)
})
test('oversized fallback shapes stay connected and span four rows and columns', () => {
  for (let target = 6; target <= 10; target++) {
    const shape = tileFitRules.createOversizedFallbackShape({ value: target * 101 }, target)
    const seen = new Set([shape[0].join(',')])
    for (let n = 0; n < shape.length; n++) for (const [row, col] of shape) if (shape.some(([y, x]) => seen.has(`${y},${x}`) && Math.abs(y - row) + Math.abs(x - col) === 1)) seen.add(`${row},${col}`)
    assert.equal(seen.size, shape.length)
    assert.ok(shape.length >= 6 && shape.length <= 10)
    assert.deepEqual(tileBounds(shape), { height: 4, width: 4 })
  }
})
test('locked runs end automatically and validated solo replay restores scores/queue/clock while rejecting corrupt histories', () => {
  let run = createTileRun('a', now)
  while (run.endedAt === null && run.moves < 200) run = advanceTile(run, firstMove(run), now + run.moves + 1)
  assert.equal(run.reason, 'locked'); assert.ok(run.tray.every((p) => tilePlacements(run.board, p.cells).length === 0))
  assert.throws(() => advanceTile(run, { type: 'tile-place' }, now + 999), /ended/)
  assert.deepEqual(restoreTileRun({ ...run, score: 99999, board: Array(64).fill(0), combo: 900 }, now + 999), run)
  for (const saved of [{ ...run, version: 3 }, { ...run, startedAt: now + 2000 }, { ...run, history: [...run.history].reverse() }, { ...run, history: [{ type: 'tile-place', pieceId: 0, row: 99, col: 99, at: now }] }]) assert.equal(restoreTileRun(saved, now + 999), null)
})
test('legacy Tile Fit saves still restore with their original nine-by-nine board', () => {
  const legacy = restoreTileRun({ version: 1, seed: 'legacy', startedAt: now, history: [{ type: 'tile-place', pieceId: 0, row: 0, col: 0, at: now + 1 }] }, now + 100)
  assert.ok(legacy)
  assert.equal(legacy.version, 1)
  assert.equal(legacy.board.length, 81)
  assert.equal(legacy.history.length, 1)
})
test('mouse targeting centers a piece on the pointer without a mobile lift offset', () => {
  assert.equal(typeof tileFitRules.tileAnchorFromPointer, 'function')
  assert.deepEqual(tileFitRules.tileAnchorFromPointer({
    clientX: 450, clientY: 550, rect: { left: 100, top: 200, width: 800, height: 800 }, pieceWidth: 2, pieceHeight: 3, boardSize: 8,
  }), { row: 2, col: 3 })
})
test('pointer board clicks use their click point while keyboard activation keeps the selected anchor', () => {
  assert.equal(typeof tileFitRules.tileAnchorForClick, 'function')
  const click = {
    pointerClick: true,
    currentAnchor: { row: 0, col: 0 },
    clientX: 450,
    clientY: 550,
    rect: { left: 100, top: 200, width: 800, height: 800 },
    pieceWidth: 2,
    pieceHeight: 3,
    boardSize: 8,
  }
  assert.deepEqual(tileFitRules.tileAnchorForClick(click), { row: 2, col: 3 })
  assert.deepEqual(tileFitRules.tileAnchorForClick({ ...click, pointerClick: false }), click.currentAnchor)
  const edge = tileFitRules.tileAnchorForClick({ ...click, clientX: 900 })
  assert.deepEqual(edge, { row: 2, col: 7 })
  assert.equal(tileFits(Array(64).fill(0), [[0, 0], [0, 1]], edge.row, edge.col), false)
})
test('piece preview geometry follows the mapped board cells across viewport offsets, borders, scrolling, resizing and CSS scaling', () => {
  assert.equal(typeof tileFitRules.tilePreviewGeometry, 'function')
  const anchor = { row: 2, col: 3 }, pieceWidth = 2, pieceHeight = 3, boardSize = 8
  const layouts = [
    { name: 'panel offset and board border', rect: { left: 190, top: 310, width: 450, height: 450 }, firstCell: { left: 192, top: 312, width: 55.75, height: 55.75 } },
    { name: 'scrolled viewport', rect: { left: 12, top: 36, width: 382, height: 382 }, firstCell: { left: 13, top: 37, width: 47.5, height: 47.5 } },
    { name: 'uniform CSS scale', rect: { left: 110, top: 78, width: 562.5, height: 562.5 }, firstCell: { left: 111.25, top: 79.25, width: 70, height: 70 } },
    { name: 'responsive resize', rect: { left: 250, top: 440, width: 330, height: 330 }, firstCell: { left: 251, top: 441, width: 41, height: 41 } },
  ]

  for (const { name, rect, firstCell } of layouts) {
    const cell = rect.width / boardSize
    const clientX = rect.left + (anchor.col + pieceWidth / 2 + 0.35) * cell
    const clientY = rect.top + (anchor.row + pieceHeight / 2 - 0.25) * cell
    const mapped = tileFitRules.tileAnchorFromPointer({ clientX, clientY, rect, pieceWidth, pieceHeight, boardSize })
    assert.deepEqual(mapped, anchor, `${name}: preserve the existing pointer-to-placement mapping`)

    const preview = tileFitRules.tilePreviewGeometry({ anchor: mapped, firstCellRect: firstCell, pieceWidth, pieceHeight })
    assert.deepEqual(preview, {
      left: firstCell.left + anchor.col * firstCell.width,
      top: firstCell.top + anchor.row * firstCell.height,
      width: pieceWidth * firstCell.width,
      height: pieceHeight * firstCell.height,
      cellWidth: firstCell.width,
      cellHeight: firstCell.height,
    }, `${name}: align the ghost to the exact rendered cells used by placement`)
    assert.notEqual(preview.left, clientX - preview.width / 2, `${name}: snap the ghost to the placement cell, not the unsnapped cursor`)
  }
  const offBoard = tileFitRules.tilePreviewGeometry({
    anchor: { row: -1, col: 7 },
    firstCellRect: layouts[0].firstCell,
    pieceWidth,
    pieceHeight,
  })
  assert.equal(offBoard.left, layouts[0].firstCell.left + 7 * layouts[0].firstCell.width)
  assert.equal(offBoard.top, layouts[0].firstCell.top - layouts[0].firstCell.height)
})
test('only fit-valid hover targets replace the remembered mouse target', () => {
  const board = Array(64).fill(0), cells = [[0, 0], [0, 1], [1, 0]]
  const previous = { row: 2, col: 3 }, next = { row: 3, col: 3 }, invalid = { row: 7, col: 7 }
  assert.deepEqual(tileFitRules.retainValidTileAnchor(previous, next, board, cells), next)
  assert.deepEqual(tileFitRules.retainValidTileAnchor(next, invalid, board, cells), next)
})
test('a valid clicked board cell remains the target when the pointer leaves', () => {
  const board = Array(64).fill(0), cells = [[0, 0], [0, 1], [1, 0]]
  const previous = { row: 2, col: 3 }, clicked = { row: 4, col: 4 }
  const selection = tileFitRules.tileAnchorAfterClick(previous, clicked, board, cells)
  assert.deepEqual(selection, { anchor: clicked, lastValidAnchor: clicked, status: 'ready' })
  const afterExit = tileFitRules.tileAnchorForHover({
    currentAnchor: selection.anchor,
    lastValidAnchor: selection.lastValidAnchor,
    clientX: 950,
    clientY: 550,
    rect: { left: 100, top: 200, width: 800, height: 800 },
    pieceWidth: 2,
    pieceHeight: 2,
    boardSize: 8,
  })
  assert.deepEqual(afterExit, clicked)
  const invalid = tileFitRules.tileAnchorAfterClick(clicked, { row: 7, col: 7 }, board, cells)
  assert.deepEqual(invalid, { anchor: { row: 7, col: 7 }, lastValidAnchor: clicked, status: 'invalid' })
})
test('mouse preview returns its last fit-valid target when the pointer leaves after an invalid hover', () => {
  const board = Array(64).fill(0), cells = [[0, 0], [0, 1], [1, 0]]
  const previous = { row: 2, col: 3 }, invalid = { row: 7, col: 7 }
  assert.equal(tileFitRules.tileFits(board, cells, previous.row, previous.col), true)
  assert.equal(tileFitRules.tileFits(board, cells, invalid.row, invalid.col), false)
  const next = tileFitRules.tileAnchorForHover?.({
    currentAnchor: invalid,
    lastValidAnchor: previous,
    clientX: 950,
    clientY: 550,
    rect: { left: 100, top: 200, width: 800, height: 800 },
    pieceWidth: 2,
    pieceHeight: 3,
    boardSize: 8,
  }) ?? null
  assert.deepEqual(next, previous)
})
test('arrow navigation clamps at board edges instead of wrapping to adjacent rows', () => {
  assert.equal(typeof tileFitRules.moveTileAnchor, 'function')
  assert.deepEqual(tileFitRules.moveTileAnchor({ row: 0, col: 0 }, 'ArrowLeft'), { row: 0, col: 0 })
  assert.deepEqual(tileFitRules.moveTileAnchor({ row: 0, col: 7 }, 'ArrowRight'), { row: 0, col: 7 })
  assert.deepEqual(tileFitRules.moveTileAnchor({ row: 7, col: 0 }, 'ArrowDown'), { row: 7, col: 0 })
  assert.deepEqual(tileFitRules.moveTileAnchor({ row: 0, col: 0 }, 'ArrowDown'), { row: 1, col: 0 })
})
test('arrow navigation keeps the full selected shape inside the board', () => {
  const horizontal = [[0, 0], [0, 1]], vertical = [[0, 0], [1, 0]]
  assert.deepEqual(tileFitRules.moveTileAnchor({ row: 3, col: 6 }, 'ArrowRight', 8, horizontal), { row: 3, col: 6 })
  assert.deepEqual(tileFitRules.moveTileAnchor({ row: 6, col: 3 }, 'ArrowDown', 8, vertical), { row: 6, col: 3 })
  assert.deepEqual(tileFitRules.moveTileAnchor({ row: 7, col: 7 }, 'ArrowRight', 8, horizontal), { row: 7, col: 6 })
})
test('legacy Tile Fit keeps its original box clears and ten-placement large-piece cadence', () => {
  let run = single(createTileRun('legacy-box', now, 1))
  run.board = Array(81).fill(0)
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) if (row || col) run.board[row * 9 + col] = 1
  run = advanceTile(run, { type: 'tile-place', pieceId: 9000, row: 0, col: 0 }, now + 1)
  assert.equal(run.last.units, 1)
  assert.equal(run.last.cleared.length, 9)
  assert.ok(run.board.every((cell) => cell === 0))

  run = createTileRun('legacy-cadence', now, 1)
  for (let move = 1; move <= 10; move++) {
    run.board = Array(81).fill(0)
    run = advanceTile(run, firstMove(run), now + move)
    assert.equal(run.tray.at(-1).oversized, move % 10 === 0)
    assert.equal(run.sinceBig, move % 10)
    if (move === 10) assert.ok(run.tray.at(-1).cells.length >= 10 && run.tray.at(-1).cells.length <= 16)
  }
})
test('competitive rooms isolate boards and generated queues, finish naturally and handle retirement/clock/late actions', () => {
  const r = room(); startTileFit(r, now); const [a, b] = r.players
  const v = tileFitView(r, a, now)
  assert.deepEqual(v.run.tray, tileFitView(r, b, now).run.tray)
  assert.equal(v.run.seed, undefined); assert.equal(v.run.normalRng, undefined); assert.equal(v.run.history, undefined); assert.equal(v.runs, undefined)
  tileFitAction(r, a, { ...firstMove(r.game.runs.a), matchId: v.matchId, revision: 0, score: 999999 }, now + 1)
  assert.equal(r.game.runs.b.moves, 0); assert.ok(a.score < 999999)
  assert.throws(() => tileFitAction(r, a, { ...firstMove(r.game.runs.a), matchId: 'old', revision: 1 }, now + 2), /active/)
  assert.throws(() => tileFitAction(r, a, { ...firstMove(r.game.runs.a), matchId: v.matchId, revision: 0 }, now + 2), /changed/)
  assert.equal(tileFitTick(r, now + 999), false); assert.equal(tileFitTick(r, now + 1000), true)
  let time = now + 1001
  for (const p of [a, b]) while (r.game.runs[p.id].endedAt === null) { const run = r.game.runs[p.id]; tileFitAction(r, p, { ...firstMove(run), matchId: v.matchId, revision: run.revision }, time++) }
  assert.equal(r.phase, 'finished'); assert.ok(r.game.entries.every((e) => e.done && !e.forfeit))
  const retired = room(); startTileFit(retired, now)
  tileFitLeave(retired, retired.players[0], now + 1)
  tileFitAction(retired, retired.players[1], { type: 'tile-forfeit', matchId: retired.game.matchId, revision: 0 }, now + 2)
  assert.equal(retired.phase, 'finished'); assert.ok(retired.game.entries.every((e) => e.forfeit))
})
test('shared co-op serializes stale moves, awards placement/clear contributions once and retains the departed crew score', () => {
  const r = room('cooperative'); startTileFit(r, now); const [a, b] = r.players, id = r.game.matchId
  const move = { ...firstMove(r.game.shared), matchId: id, revision: 0 }
  tileFitAction(r, a, move, now + 1)
  assert.throws(() => tileFitAction(r, b, move, now + 1), /changed/)
  assert.deepEqual(tileFitView(r, a, now).run, tileFitView(r, b, now).run)
  tileFitLeave(r, a, now + 2); r.players = [b]
  assert.equal(r.game.entries[0].left, true)
  let time = now + 3
  while (r.game.shared.endedAt === null) { const run = r.game.shared; tileFitAction(r, b, { ...firstMove(run), matchId: id, revision: run.revision }, time++) }
  assert.equal(r.phase, 'finished'); assert.equal(r.game.shared.score, r.game.entries.reduce((n, e) => n + e.score, 0)); assert.equal(r.game.shared.moves, r.game.entries.reduce((n, e) => n + e.moves, 0))
})
