import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import dictionary from '../shared/data/enable2k.json' with { type: 'json' }
import { createHuntRun, huntBoards, huntPathWord, huntPoints, huntSolutions, isHuntWord, advanceHunt, finishHunt, restoreHuntRun, WORD_HUNT_MS } from '../shared/word-hunt-rules.mjs'
import { startWordHunt, wordHuntAction, wordHuntTick, wordHuntView, wordHuntLeave } from './games/word-hunt.js'
const now = 1794400000000
const room = (mode = 'competitive') => ({ phase: 'lobby', huntMode: mode, players: [{ id: 'a', name: 'Alice', score: 0 }, { id: 'b', name: 'Bob', score: 0 }] })
test('public-domain lexicon is pinned, broad and limited only by playable tile length', () => {
  assert.equal(createHash('sha256').update(readFileSync(new URL('../shared/data/enable2k.json', import.meta.url))).digest('hex'), 'e3657067aa33174f65967d1ed7c26fca2f61a971d5ddbc4812cf4e9b6b1a3be7')
  assert.equal(dictionary.length, 171108)
  assert.ok(dictionary.every((w) => /^[A-Z]{3,16}$/.test(w)))
  for (const word of ['CAT', 'DOG', 'RIDE', 'WORDS', 'FRIEND', 'QUARTER']) assert.ok(isHuntWord(word))
  assert.equal(isHuntWord('XYZZYYQ'), false)
})
test('generated boards are reproducible, varied and each shuffle preserves all sixteen letters', () => {
  const layouts = new Set()
  for (let n = 0; n < 30; n++) {
    const boards = huntBoards(`generation-${n}`)
    assert.deepEqual(boards, huntBoards(`generation-${n}`))
    assert.equal(boards.length, 4)
    const letters = [...boards[0]].sort().join('')
    boards.forEach((b, i) => {
      assert.equal(b.length, 16); assert.equal([...b].sort().join(''), letters)
      if (i) assert.notDeepEqual(b, boards[i - 1])
      assert.ok(huntSolutions(b).size >= 14)
    })
    layouts.add(boards[0].join(''))
    boards[0][0] = '?'; assert.notEqual(huntBoards(`generation-${n}`)[0][0], '?')
  }
  assert.equal(layouts.size, 30)
})
test('path rules allow diagonals, reject gaps/wrap/reuse/forged coordinates, and count Q as one tile', () => {
  const board = 'CATSAREWORDTHEQU'.split('')
  assert.equal(huntPathWord(board, [0, 1, 2]), 'CAT')
  assert.equal(huntPathWord(board, [0, 5, 10]), 'CRD')
  assert.equal(huntPathWord(board, [14, 15, 11]), 'QUT')
  for (const path of [[0, 1], [0, 1, 0], [2, 3, 4], [0, 2, 3], [-1, 0, 1], [0, 1, 1.5], [0, 1, '2'], Array(17).fill(0), null]) assert.throws(() => huntPathWord(board, path))
  assert.deepEqual([2, 3, 4, 5, 6, 16, 17].map(huntPoints), [0, 100, 400, 800, 2000, 2000, 0])
})
test('words score exactly once across three shuffles; server time and dictionary validation are authoritative', () => {
  let run = createHuntRun('scoring', now)
  const answers = huntSolutions(run.boards[0]), selected = [...answers].find(([w]) => w.length >= 6)
  const [word, path] = selected
  run = advanceHunt(run, { type: 'hunt-word', path, score: 999999 }, now + 1)
  assert.equal(run.score, 2000); assert.deepEqual(run.found, [word])
  assert.throws(() => advanceHunt(run, { type: 'hunt-word', path }, now + 2), /Already/)
  for (let i = 0; i < 3; i++) run = advanceHunt(run, { type: 'hunt-shuffle' }, now + 3 + i)
  assert.equal(run.layout, 3); assert.deepEqual(run.found, [word]); assert.equal(run.score, 2000)
  assert.throws(() => advanceHunt(run, { type: 'hunt-shuffle' }, now + 6), /No shuffles/)
  assert.throws(() => advanceHunt(run, { type: 'hunt-word', path }, now + WORD_HUNT_MS), /ended/)
  const ended = finishHunt(run, now + WORD_HUNT_MS + 9000)
  assert.equal(ended.endedAt, now + WORD_HUNT_MS); assert.equal(finishHunt(ended, now + WORD_HUNT_MS + 9999), ended)
  const invalid = createHuntRun('invalid', now); invalid.boards[0] = Array(16).fill('Q')
  assert.throws(() => advanceHunt(invalid, { type: 'hunt-word', path: [0, 1, 2] }, now + 1), /word list/)
})
test('solo recovery replays moves, ignores forged state and expires across reloads without extending the clock', () => {
  let run = createHuntRun('recovery', now)
  const [, path] = huntSolutions(run.boards[0]).entries().next().value
  run = advanceHunt(run, { type: 'hunt-word', path }, now + 10)
  run = advanceHunt(run, { type: 'hunt-shuffle' }, now + 20)
  assert.deepEqual(restoreHuntRun({ ...run, score: 99999, found: ['CHEAT'], deadline: now + 999999 }, now + 30), run)
  assert.equal(restoreHuntRun(run, now + WORD_HUNT_MS).endedAt, now + WORD_HUNT_MS)
  for (const saved of [{ ...run, version: 9 }, { ...run, startedAt: now + 50 }, { ...run, history: [{ type: 'hunt-word', path: [0, 0, 0], at: now + 1 }] }, { ...run, history: [{ type: 'hunt-shuffle', at: now + WORD_HUNT_MS }] }, { ...run, history: [...run.history].reverse() }]) assert.equal(restoreHuntRun(saved, now + 30), null)
})
test('races hide other words/boards until finish and reject stale match/layout or fabricated scores', () => {
  const r = room(); startWordHunt(r, now)
  const [a, b] = r.players, g = wordHuntView(r, a, now), [, path] = huntSolutions(g.run.board).entries().next().value
  const send = { type: 'hunt-word', path, layout: 0, matchId: g.matchId, playerId: b.id, score: 99999 }
  wordHuntAction(r, a, send, now + 1)
  assert.ok(a.score > 0); assert.equal(b.score, 0)
  const view = wordHuntView(r, b, now + 2)
  assert.equal(view.run.found.length, 0); assert.equal(view.run.boards, undefined); assert.equal(view.run.seed, undefined); assert.equal(view.run.history, undefined)
  assert.ok(view.standings.every((s) => s.found === undefined))
  wordHuntAction(r, a, { type: 'hunt-shuffle', layout: 0, matchId: g.matchId }, now + 2)
  assert.throws(() => wordHuntAction(r, a, send, now + 3), /shuffled/)
  assert.throws(() => wordHuntAction(r, b, { ...send, matchId: 'old' }, now + 3), /active/)
  assert.equal(wordHuntTick(r, now + 999), false)
  assert.equal(wordHuntTick(r, now + 1000), true)
  assert.equal(r.phase, 'playing'); assert.equal(r.game.shared.deadline, now + WORD_HUNT_MS)
  wordHuntTick(r, now + WORD_HUNT_MS - 1)
  assert.equal(wordHuntTick(r, now + WORD_HUNT_MS), true); assert.equal(r.phase, 'finished')
  assert.ok(wordHuntView(r, b).standings.find((s) => s.playerId === a.id).found.length)
  assert.throws(() => wordHuntAction(r, b, send, now + WORD_HUNT_MS), /active/)
})
test('co-op accepts simultaneous distinct words, counts duplicates once and retains departed contributions', () => {
  const r = room('cooperative'); startWordHunt(r, now)
  const [a, b] = r.players, view = wordHuntView(r, a, now), solutions = [...huntSolutions(view.run.board)]
  const send = (path) => ({ type: 'hunt-word', path, layout: 0, matchId: view.matchId })
  wordHuntAction(r, a, send(solutions[0][1]), now + 1)
  wordHuntAction(r, b, send(solutions[1][1]), now + 1)
  assert.equal(r.game.shared.score, a.score + b.score)
  assert.deepEqual(wordHuntView(r, a).run, wordHuntView(r, b).run)
  assert.throws(() => wordHuntAction(r, b, send(solutions[0][1]), now + 2), /Already/)
  wordHuntLeave(r, a); r.players = [b]
  assert.equal(wordHuntView(r, b).standings.find((s) => s.playerId === a.id).left, true)
  assert.equal(r.game.shared.found.length, 2)
  wordHuntAction(r, b, { type: 'hunt-shuffle', layout: 0, matchId: view.matchId }, now + 3)
  assert.throws(() => wordHuntAction(r, b, send(solutions[2][1]), now + 4), /shuffled/)
  assert.equal(wordHuntTick(r, now + WORD_HUNT_MS), true)
  assert.equal(r.game.shared.endedAt, now + WORD_HUNT_MS)
  assert.equal(r.game.shared.score, r.game.entries.reduce((n, e) => n + e.score, 0))
})
