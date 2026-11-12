import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  startDrawing,
  drawingView,
  drawingAction,
  drawingTick,
  drawingLeave,
  validateStroke,
} from './drawing.js'
const room = (type) => ({
  type,
  players: ['a', 'b', 'c'].map((id) => ({ id, name: id, score: 0, socketId: id })),
  settings: { rounds: 1, seconds: 30 },
})
const stroke = {
  color: '#123456',
  width: 3,
  points: [
    [0.1, 0.1],
    [0.9, 0.9],
  ],
}
test('sketch hides words, authorizes strokes, awards scores once and rotates to a finish', () => {
  const r = room('sketch')
  startDrawing(r)
  assert.equal(drawingView(r, r.players[1]).choices.length, 0)
  const word = r.game.choices[0]
  assert.throws(() => drawingAction(r, r.players[1], { type: 'word', word }))
  drawingAction(r, r.players[0], { type: 'word', word })
  assert.equal(drawingView(r, r.players[1]).word, null)
  assert.throws(() => drawingAction(r, r.players[1], { type: 'stroke', stroke }))
  drawingAction(r, r.players[0], { type: 'stroke', stroke })
  assert.deepEqual(drawingView(r, r.players[2]).strokes, [stroke])
  drawingAction(r, r.players[1], { type: 'guess', text: word.toUpperCase() })
  assert.ok(r.players[1].score >= 100)
  assert.equal(drawingView(r, r.players[1]).word, word)
  assert.equal(drawingView(r, r.players[2]).word, null)
  assert.throws(() => drawingAction(r, r.players[1], { type: 'guess', text: word }))
  drawingAction(r, r.players[2], { type: 'guess', text: word })
  assert.equal(r.phase, 'reveal')
  for (let i = 0; i < 7; i++) drawingTick(r, r.game.deadline + 1)
  assert.equal(r.phase, 'finished')
})
test('telephone assigns previous content only, builds complete chains, handles missing entries', () => {
  const r = room('telephone')
  startDrawing(r)
  for (const p of r.players) drawingAction(r, p, { type: 'entry', text: 'Story ' + p.id })
  assert.equal(r.phase, 'draw')
  const bView = drawingView(r, r.players[1])
  assert.equal(bView.previous.value, 'Story a')
  assert.equal(bView.chains, undefined)
  for (const p of r.players) drawingAction(r, p, { type: 'entry', strokes: [stroke] })
  assert.equal(r.phase, 'describe')
  drawingAction(r, r.players[0], { type: 'entry', text: 'a new interpretation' })
  drawingTick(r, r.game.deadline + 1)
  assert.equal(r.phase, 'reveal')
  assert.ok(r.game.chains.every((c) => c.entries.length === 3))
  assert.equal(drawingView(r, r.players[0]).chains.length, 3)
  assert.ok(r.game.chains.some((c) => c.entries[2].value === '(No response)'))
})
test('malformed strokes fail, departed artist skips, too few players return to lobby', () => {
  for (const bad of [
    { ...stroke, color: 'url(x)' },
    { ...stroke, width: Infinity },
    { ...stroke, points: [[2, 0]] },
    { ...stroke, points: [] },
    null,
  ])
    assert.throws(() => validateStroke(bad))
  const r = room('sketch')
  startDrawing(r)
  const p = r.players.shift()
  drawingLeave(r, p)
  assert.equal(r.game.drawerId, 'b')
  const q = r.players.pop()
  drawingLeave(r, q)
  assert.equal(r.phase, 'lobby')
  assert.equal(r.game, null)
})
