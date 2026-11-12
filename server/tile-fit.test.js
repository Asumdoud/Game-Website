import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TILE_SHAPES, createTileRun, advanceTile, tileBounds, tileFits, tilePlacements, tileClears, restoreTileRun } from '../shared/tile-fit-rules.mjs'
import { startTileFit, tileFitAction, tileFitView, tileFitLeave, tileFitTick } from './games/tile-fit.js'
const now = 1794500000000
const room = (mode = 'competitive') => ({ phase: 'lobby', tileMode: mode, players: [{ id: 'a', name: 'Alice', score: 0 }, { id: 'b', name: 'Bob', score: 0 }] })
function firstMove(run) { const p = run.tray.find((p) => tilePlacements(run.board, p.cells).length); const [row, col] = tilePlacements(run.board, p.cells)[0]; return { type: 'tile-place', pieceId: p.id, row, col } }
function single(run) { return { ...run, tray: [{ id: 9000, cells: [[0, 0]], shade: 1, oversized: false }, ...run.tray.slice(1)] } }
test('piece pools contain the observed fixed orientations and seeded runs reproduce independently', () => {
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
  const next = advanceTile(run, { ...action, score: 999999, board: Array(81).fill(0) }, now + 100)
  assert.deepEqual(run, before); assert.equal(next.tray.length, 3); assert.equal(next.score, p.cells.length * 10 + next.last.bonus)
  assert.deepEqual(next.tray.slice(0, 2).map((p) => p.id), run.tray.filter((p) => p.id !== action.pieceId).map((p) => p.id))
  assert.equal(next.tray[2].id, 3); assert.equal(next.revision, 1)
  assert.throws(() => advanceTile(next, action, now + 101), /current tray/)
  for (const bad of [{ ...action, row: -1 }, { ...action, col: 9 }, { ...action, row: .5 }, { ...action, pieceId: '0' }, { ...action, pieceId: 999 }, { type: 'rotate' }]) assert.throws(() => advanceTile(run, bad, now + 100))
  assert.equal(tileFits(Array(81).fill(1), [[0, 0]], 0, 0), false)
})
test('row, column and box intersections clear simultaneously, count three groups, remove each cell once and award perfect clear', () => {
  let run = single(createTileRun('overlap', now))
  const union = new Set([...Array.from({ length: 9 }, (_, i) => i), ...Array.from({ length: 9 }, (_, i) => i * 9), 0, 1, 2, 9, 10, 11, 18, 19, 20])
  run.board = Array.from({ length: 81 }, (_, i) => i && union.has(i) ? 1 : 0)
  const next = advanceTile(run, { type: 'tile-place', pieceId: 9000, row: 0, col: 0 }, now + 1)
  assert.equal(next.last.units, 3); assert.equal(next.last.cleared.length, union.size)
  assert.equal(next.last.perfect, true); assert.equal(next.last.bonus, 1900); assert.equal(next.score, 1910)
  assert.ok(next.board.every((v) => v === 0)); assert.equal(next.combo, 1)
  assert.equal(tileClears(Array(81).fill(1)).groups.length, 27)
})
test('combo multiplier grows by half, survives two non-clears and resets only on the third', () => {
  let run = single(createTileRun('combo', now)); run.combo = 1
  run.board = Array(81).fill(0); for (let i = 1; i < 9; i++) run.board[i] = 1
  run.board[80] = 1
  run = advanceTile(run, { type: 'tile-place', pieceId: 9000, row: 0, col: 0 }, now + 1)
  assert.equal(run.combo, 2); assert.equal(run.last.bonus, 150); assert.equal(run.last.perfect, false)
  for (let n = 1; n <= 3; n++) {
    run = single(run); run.board = Array(81).fill(0)
    run = advanceTile(run, { type: 'tile-place', pieceId: 9000, row: 4, col: 4 }, now + n + 1)
    assert.equal(run.combo, n < 3 ? 2 : 0)
    assert.equal(run.misses, n < 3 ? n : 0)
  }
})
test('every tenth placement appends the exact previewed connected oversized piece without disturbing normal draw order', () => {
  let run = createTileRun('a', now), bigCount = 0
  while (run.endedAt === null && run.moves < 30) {
    const oldPreview = structuredClone(run.preview), before = run.moves
    run = advanceTile(run, firstMove(run), now + before + 1)
    const newPiece = run.tray.at(-1)
    assert.equal(newPiece.oversized, run.moves % 10 === 0)
    assert.equal(run.sinceBig, run.moves % 10)
    if (newPiece.oversized) { assert.deepEqual(newPiece.cells, oldPreview); bigCount++ }
    const shape = run.preview, seen = new Set([shape[0].join(',')])
    for (let n = 0; n < 16; n++) for (const [r, c] of shape) if (shape.some(([y, x]) => seen.has(`${y},${x}`) && Math.abs(y - r) + Math.abs(x - c) === 1)) seen.add(`${r},${c}`)
    assert.equal(seen.size, shape.length); assert.ok(shape.length >= 10 && shape.length <= 16)
    assert.deepEqual(tileBounds(shape), { height: 4, width: 4 })
  }
  assert.ok(bigCount >= 1)
})
test('locked runs end automatically and validated solo replay restores scores/queue/clock while rejecting corrupt histories', () => {
  let run = createTileRun('a', now)
  while (run.endedAt === null && run.moves < 200) run = advanceTile(run, firstMove(run), now + run.moves + 1)
  assert.equal(run.reason, 'locked'); assert.ok(run.tray.every((p) => tilePlacements(run.board, p.cells).length === 0))
  assert.throws(() => advanceTile(run, { type: 'tile-place' }, now + 999), /ended/)
  assert.deepEqual(restoreTileRun({ ...run, score: 99999, board: Array(81).fill(0), combo: 900 }, now + 999), run)
  for (const saved of [{ ...run, version: 2 }, { ...run, startedAt: now + 2000 }, { ...run, history: [...run.history].reverse() }, { ...run, history: [{ type: 'tile-place', pieceId: 0, row: 99, col: 99, at: now }] }]) assert.equal(restoreTileRun(saved, now + 999), null)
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
