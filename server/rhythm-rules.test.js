import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  validateChart,
  createRun,
  pressLane,
  releaseLane,
  advanceRun,
  rhythmSummary,
  practiceChart,
  chartKey,
} from '../shared/rhythm-rules.mjs'
const chart = (notes) => validateChart({ version: 1, title: 'Test', notes })
test('rhythm taps grade early/late boundaries, wrong lanes and mash penalties', () => {
  const c = chart([
    { lane: 0, time: 1 },
    { lane: 1, time: 2 },
    { lane: 2, time: 3 },
  ])
  let run = createRun(c)
  run = pressLane(run, 0, 0.955)
  run = pressLane(run, 1, 2.09)
  run = pressLane(run, 2, 3.135)
  assert.deepEqual(run.counts, { perfect: 1, great: 1, good: 1, miss: 0 })
  assert.equal(run.score, 2100)
  assert.equal(run.bestCombo, 3)
  run = pressLane(run, 3, 3.2)
  assert.equal(run.ghosts, 1)
  assert.equal(run.combo, 0)
  assert.equal(rhythmSummary(run).accuracy, 52.5)
})
test('holds score the head and release separately; early release and indefinite holding miss', () => {
  const c = chart([{ lane: 0, time: 1, duration: 2 }])
  let run = pressLane(createRun(c), 0, 1)
  assert.equal(run.held[0], 0)
  assert.equal(pressLane(run, 0, 2), run)
  run = releaseLane(run, 0, 3)
  assert.equal(run.score, 2000)
  assert.equal(run.held[0], null)
  assert.ok(rhythmSummary(run).complete)
  let early = pressLane(createRun(c), 0, 1)
  early = releaseLane(early, 0, 2)
  assert.equal(early.counts.miss, 1)
  let late = pressLane(createRun(c), 0, 1)
  late = advanceRun(late, 3.2)
  assert.equal(late.counts.miss, 1)
  assert.equal(late.held[0], null)
})
test('missed holds do not leave pending tails, and replay state does not mutate charts', () => {
  const c = chart([
      { lane: 0, time: 1, duration: 2 },
      { lane: 1, time: 1 },
    ]),
    initial = createRun(c),
    missed = advanceRun(initial, 5)
  assert.equal(missed.counts.miss, 3)
  assert.ok(rhythmSummary(missed).complete)
  assert.equal(initial.states[0].head, 'pending')
  assert.equal(advanceRun(missed, 6), missed)
  assert.equal(c.notes[0].duration, 2)
})
test('chart validation rejects malformed/overlapping notes and preserves simultaneous chords', () => {
  for (const value of [
    {},
    { version: 1, notes: [{ lane: 4, time: 1 }] },
    { version: 1, notes: [{ lane: 0, time: NaN }] },
    {
      version: 1,
      notes: [
        { lane: 0, time: 1, duration: 2 },
        { lane: 0, time: 2 },
      ],
    },
  ])
    assert.throws(() => validateChart(value))
  const c = chart([
    { lane: 0, time: 1 },
    { lane: 1, time: 1 },
    { lane: 0, time: 2 },
  ])
  assert.equal(c.notes.length, 3)
  assert.equal(chartKey(c), chartKey(c))
  assert.notEqual(chartKey(c), chartKey(practiceChart))
  assert.ok(practiceChart.notes.length > 20)
})
