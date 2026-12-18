import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import { createFermiSequence, evaluateFermiGuess } from '../../../shared/fermi-rules.mjs'
import * as fermiStorage from './fermi-storage.mjs'

const { restoreFermiRun, updateFermiBest } = fermiStorage

const startedAt = 1_765_000_000_000
const now = startedAt + 1000

function resultFor(questionId, guess) {
  const question = FERMI_QUESTIONS.find((item) => item.id === questionId)
  return {
    questionId,
    guess,
    answer: question.answer,
    ...evaluateFermiGuess(guess, question.answer),
  }
}

function activeRun(questionNumber = 2) {
  const seed = 'seed'
  const usedIds = createFermiSequence(seed, questionNumber, FERMI_QUESTIONS)
  const history = usedIds.slice(0, questionNumber - 1).map((id) => {
    const question = FERMI_QUESTIONS.find((item) => item.id === id)
    return resultFor(id, question.answer)
  })
  return {
    version: 1,
    seed,
    startedAt,
    questionNumber,
    currentQuestionId: usedIds.at(-1),
    usedIds,
    streak: history.length,
    currentResult: null,
    history,
  }
}

test('restores valid active runs and rejects malformed or expired state', () => {
  const saved = activeRun()
  assert.equal(restoreFermiRun(saved, now).currentQuestionId, saved.currentQuestionId)
  assert.equal(restoreFermiRun({ ...saved, version: 99 }, now), null)
  assert.equal(restoreFermiRun({ ...saved, currentQuestionId: 'unknown' }, now), null)
  assert.equal(restoreFermiRun({ ...saved, history: [] }, now), null)
  assert.equal(restoreFermiRun({ ...saved, usedIds: [saved.usedIds[0], saved.usedIds[0]] }, now), null)
  assert.equal(restoreFermiRun({ ...saved, usedIds: [...saved.usedIds].reverse() }, now), null)
  assert.equal(restoreFermiRun({ ...saved, startedAt: startedAt + 60_000 }, startedAt), null)
  assert.ok(restoreFermiRun(saved, startedAt + 12 * 60 * 60 * 1000))
  assert.equal(restoreFermiRun(saved, startedAt + 12 * 60 * 60 * 1000 + 1), null)
})

test('restores a revealed result as fresh allowlisted data', () => {
  const usedIds = createFermiSequence('seed', 1, FERMI_QUESTIONS)
  const question = FERMI_QUESTIONS.find((item) => item.id === usedIds[0])
  const result = resultFor(question.id, question.answer)
  result.untrusted = 'drop this'
  const saved = {
    ...activeRun(1),
    currentResult: result,
    history: [result],
    streak: 1,
    unknownField: { retainedByInputOnly: true },
  }

  const restored = restoreFermiRun(saved, now)
  assert.deepEqual(restored.currentResult, {
    questionId: question.id,
    guess: question.answer,
    answer: question.answer,
    errorLog10: 0,
    verdict: 'bullseye',
    survives: true,
    direction: 'exact',
  })
  assert.equal(Object.hasOwn(restored, 'unknownField'), false)
  assert.equal(Object.hasOwn(restored.history[0], 'untrusted'), false)
  restored.usedIds.push('changed')
  restored.history[0].guess = 1
  assert.equal(saved.usedIds.length, 1)
  assert.equal(saved.history[0].guess, question.answer)
})

test('rejects results that disagree with their question answer or shared evaluation', () => {
  const saved = {
    ...activeRun(1),
    currentResult: resultFor(activeRun(1).currentQuestionId, 1),
    history: [resultFor(activeRun(1).currentQuestionId, 1)],
    streak: 1,
  }
  const mutations = [
    (result) => ({ ...result, answer: result.answer + 1 }),
    (result) => ({ ...result, errorLog10: 0.5 }),
    (result) => ({ ...result, verdict: 'out' }),
    (result) => ({ ...result, survives: false }),
    (result) => ({ ...result, direction: 'low' }),
    (result) => ({ ...result, guess: 0 }),
    (result) => ({ ...result, questionId: 'unknown' }),
  ]

  for (const mutate of mutations) {
    const result = saved.currentResult
    const invalid = { ...saved, currentResult: mutate(result), history: [mutate(result)] }
    assert.equal(restoreFermiRun(invalid, now), null)
  }
})

test('requires history to match sequence, progress, survival, and current reveal', () => {
  const saved = activeRun()
  assert.equal(restoreFermiRun({ ...saved, streak: 0 }, now), null)
  assert.equal(restoreFermiRun({ ...saved, seed: 'other' }, now), null)
  assert.equal(restoreFermiRun({ ...saved, questionNumber: 0 }, now), null)
  assert.equal(restoreFermiRun({ ...saved, questionNumber: 2, usedIds: [saved.usedIds[0]] }, now), null)

  const failedPriorResult = resultFor(saved.usedIds[0], FERMI_QUESTIONS.find((item) => item.id === saved.usedIds[0]).answer * 100)
  assert.equal(restoreFermiRun({ ...saved, history: [failedPriorResult] }, now), null)

  const revealed = {
    ...activeRun(1),
    currentResult: resultFor(activeRun(1).currentQuestionId, FERMI_QUESTIONS.find((item) => item.id === activeRun(1).currentQuestionId).answer),
    history: [resultFor(activeRun(1).currentQuestionId, FERMI_QUESTIONS.find((item) => item.id === activeRun(1).currentQuestionId).answer)],
    streak: 1,
  }
  assert.equal(restoreFermiRun({ ...revealed, streak: 0 }, now), null)
  assert.equal(restoreFermiRun({ ...revealed, finishedAt: now }, now), null)
  assert.equal(restoreFermiRun({ ...revealed, currentResult: { ...revealed.currentResult, guess: 0.5 } }, now), null)
})

test('accepts an out-of-range final result only with a consistent finish time and streak', () => {
  const firstRun = activeRun(2)
  const finalQuestionId = firstRun.currentQuestionId
  const finalQuestion = FERMI_QUESTIONS.find((item) => item.id === finalQuestionId)
  const failedResult = resultFor(finalQuestionId, finalQuestion.answer * 100)
  const finished = {
    ...firstRun,
    currentResult: failedResult,
    history: [...firstRun.history, failedResult],
    streak: 1,
    finishedAt: now,
  }

  assert.deepEqual(restoreFermiRun(finished, now).currentResult, failedResult)
  assert.equal(restoreFermiRun({ ...finished, streak: 2 }, now), null)
  assert.equal(restoreFermiRun({ ...finished, finishedAt: startedAt - 1 }, now), null)
  assert.equal(restoreFermiRun({ ...finished, finishedAt: now + 1 }, now), null)
  assert.equal(restoreFermiRun({ ...finished, finishedAt: undefined }, now), null)
})

test('restores valid active runs beyond ten thousand questions', () => {
  const saved = activeRun(10_001)
  const restored = restoreFermiRun(saved, now)

  assert.ok(restored)
  assert.equal(restored.questionNumber, 10_001)
  assert.deepEqual(restored.usedIds, saved.usedIds)
  assert.equal(restored.history.length, 10_000)
  assert.equal(restored.streak, 10_000)
})

test('rejects unsafe, impossible, or throwing persisted values without throwing', () => {
  const saved = activeRun()
  const invalidRuns = [
    null,
    [],
    'not an object',
    { ...saved, seed: '' },
    { ...saved, seed: 'x'.repeat(65) },
    { ...saved, startedAt: Number.MAX_SAFE_INTEGER + 1 },
    { ...saved, streak: -1 },
    { ...saved, questionNumber: Number.MAX_SAFE_INTEGER },
    { ...saved, usedIds: 'not an array' },
    { ...saved, history: [{ ...saved.history[0], guess: Number.POSITIVE_INFINITY }] },
  ]
  for (const invalid of invalidRuns) assert.equal(restoreFermiRun(invalid, now), null)

  const throwing = {}
  Object.defineProperty(throwing, 'version', { get() { throw Error('bad storage object') } })
  assert.equal(restoreFermiRun(throwing, now), null)
  assert.equal(restoreFermiRun(saved, Number.NaN), null)
})

test('best streak never decreases and malformed or unsafe stored scores are ignored', () => {
  assert.equal(updateFermiBest(4, 2), 4)
  assert.equal(updateFermiBest(4, 7), 7)
  assert.equal(updateFermiBest('4', 3), 4)
  assert.equal(updateFermiBest('bad', 3), 3)
  assert.equal(updateFermiBest('04', 3), 4)
  assert.equal(updateFermiBest('1e2', 3), 3)
  assert.equal(updateFermiBest('9007199254740992', 3), 3)
  assert.equal(updateFermiBest(Number.MAX_SAFE_INTEGER + 1, 3), 3)
  assert.equal(updateFermiBest(-1, 0), 0)
  assert.equal(updateFermiBest(5, Number.MAX_SAFE_INTEGER + 1), 5)
  assert.equal(updateFermiBest(5, '100'), 5)
  assert.equal(updateFermiBest(null, -1), 0)
})

test('new-best status distinguishes ties and keeps a new record through the run end', () => {
  const shouldMarkFermiRunNewBest = fermiStorage.shouldMarkFermiRunNewBest

  assert.equal(typeof shouldMarkFermiRunNewBest, 'function')
  if (typeof shouldMarkFermiRunNewBest !== 'function') return

  assert.equal(shouldMarkFermiRunNewBest(false, 0, 0), false)
  assert.equal(shouldMarkFermiRunNewBest(false, 4, 4), false)
  assert.equal(shouldMarkFermiRunNewBest(false, 4, 5), true)
  assert.equal(shouldMarkFermiRunNewBest(true, 5, 5), true)
})
