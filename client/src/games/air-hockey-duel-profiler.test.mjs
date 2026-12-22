import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDuelProfiler } from './air-hockey-duel-profiler.mjs'

const sample = {
  frameIntervalMs: 16.6, workMs: 5, controllerMs: 1, renderMs: 2,
  fixedSteps: 2, catchUpCapped: false,
}

test('summarizes the latest three frames after wraparound', () => {
  const profiler = createDuelProfiler({ capacity: 3, budgetMs: 16.7 })
  profiler.recordFrame(sample)
  profiler.recordFrame({ frameIntervalMs: 16.7, workMs: 20, controllerMs: 8, renderMs: 2, fixedSteps: 8, catchUpCapped: true })
  profiler.recordFrame({ frameIntervalMs: 16.5, workMs: 10, controllerMs: 3, renderMs: 2, fixedSteps: 4, catchUpCapped: false })
  assert.equal(profiler.snapshot().sampleCount, 3)
  profiler.recordFrame({ frameIntervalMs: 20, workMs: 12, controllerMs: 4, renderMs: 2, fixedSteps: 3, catchUpCapped: false })
  assert.deepEqual(profiler.snapshot(), {
    sampleCount: 3,
    frameIntervalP50Ms: 16.7,
    frameIntervalP95Ms: 20,
    workP50Ms: 12,
    workP95Ms: 20,
    controllerP50Ms: 4,
    controllerP95Ms: 8,
    renderP95Ms: 2,
    overBudgetFrames: 1,
    controllerShareOfOverBudgetWork: 0.4,
    catchUpCappedFrames: 1,
    maxFixedSteps: 8,
  })
})

test('uses nearest rank and averages per-frame controller shares strictly over budget', () => {
  const profiler = createDuelProfiler({ capacity: 3, budgetMs: 10 })
  assert.deepEqual(profiler.snapshot(), {
    sampleCount: 0,
    frameIntervalP50Ms: null,
    frameIntervalP95Ms: null,
    workP50Ms: null,
    workP95Ms: null,
    controllerP50Ms: null,
    controllerP95Ms: null,
    renderP95Ms: null,
    overBudgetFrames: 0,
    controllerShareOfOverBudgetWork: null,
    catchUpCappedFrames: 0,
    maxFixedSteps: 0,
  })
  profiler.recordFrame({ ...sample, workMs: 10 })
  assert.equal(profiler.snapshot().controllerShareOfOverBudgetWork, null)
  profiler.recordFrame({ ...sample, workMs: 20, controllerMs: 5, renderMs: 3 })
  assert.equal(profiler.snapshot().workP50Ms, 10)
  profiler.recordFrame({ ...sample, workMs: 100, controllerMs: 75, renderMs: 7 })
  assert.equal(profiler.snapshot().overBudgetFrames, 2)
  assert.equal(profiler.snapshot().controllerShareOfOverBudgetWork, 0.5)
  assert.equal(profiler.snapshot().renderP95Ms, 7)
})

test('rejects invalid options and samples without writing a frame', () => {
  for (const capacity of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => createDuelProfiler({ capacity }), RangeError)
  }
  for (const budgetMs of [0, -1, NaN, Infinity, '16.7']) {
    assert.throws(() => createDuelProfiler({ budgetMs }), RangeError)
  }
  const profiler = createDuelProfiler({ capacity: 1 })
  profiler.recordFrame(sample)
  for (const field of ['frameIntervalMs', 'workMs', 'controllerMs', 'renderMs', 'fixedSteps']) {
    for (const invalid of [-1, NaN, Infinity, '2']) {
      assert.throws(() => profiler.recordFrame({ ...sample, [field]: invalid }), RangeError)
    }
  }
  assert.throws(() => profiler.recordFrame({ ...sample, catchUpCapped: 1 }), TypeError)
  assert.equal(profiler.snapshot().sampleCount, 1)
  assert.equal(profiler.snapshot().maxFixedSteps, 2)
})
