import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import {
  advanceFermiRun,
  createFermiRun,
  submitFermiGuess,
} from './fermi-run.mjs'

test('a seeded solo run starts on one easy question with no streak', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  const first = FERMI_QUESTIONS.find((question) => question.id === run.currentQuestionId)

  assert.equal(run.version, 1)
  assert.equal(run.questionNumber, 1)
  assert.equal(first.tier, 'easy')
  assert.equal(run.streak, 0)
  assert.deepEqual(run.usedIds, [first.id])
  assert.equal(run.currentResult, null)
  assert.deepEqual(run.history, [])
})

test('a valid answer is accepted once and advances only after survival', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  const first = FERMI_QUESTIONS.find((question) => question.id === run.currentQuestionId)
  const answered = submitFermiGuess(run, String(first.answer), { now: run.startedAt + 1 })

  assert.equal(answered.streak, 1)
  assert.equal(answered.history.length, 1)
  assert.equal(answered.currentResult.questionId, first.id)
  assert.equal(run.currentResult, null)
  assert.equal(run.history.length, 0)
  assert.throws(() => submitFermiGuess(answered, String(first.answer)))

  const next = advanceFermiRun(answered)
  assert.equal(next.questionNumber, 2)
  assert.notEqual(next.currentQuestionId, run.currentQuestionId)
  assert.equal(answered.currentQuestionId, first.id)
  assert.equal(answered.currentResult.questionId, first.id)
})

test('invalid arithmetic does not mutate or consume the current question', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  const before = structuredClone(run)

  assert.throws(() => submitFermiGuess(run, '1/0'))
  assert.deepEqual(run, before)
})

test('a factor-over-10 miss ends the run without increasing streak', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  const question = FERMI_QUESTIONS.find((item) => item.id === run.currentQuestionId)
  const failed = submitFermiGuess(run, String(question.answer * 100), {
    now: run.startedAt + 1,
  })

  assert.equal(failed.streak, 0)
  assert.ok(failed.finishedAt)
  assert.equal(failed.currentResult.survives, false)
  assert.equal(failed.history.length, 1)
  assert.throws(() => submitFermiGuess(failed, String(question.answer)))
  assert.throws(() => advanceFermiRun(failed))
  assert.equal(run.currentResult, null)
  assert.equal(run.history.length, 0)
})

test('a survivor follows the seeded tier progression through medium and hard', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  let active = run

  for (let questionNumber = 1; questionNumber <= 9; questionNumber++) {
    const question = FERMI_QUESTIONS.find((item) => item.id === active.currentQuestionId)
    if (questionNumber <= 3) assert.equal(question.tier, 'easy')
    if (questionNumber === 4) assert.equal(question.tier, 'medium')
    if (questionNumber === 9) assert.equal(question.tier, 'hard')

    const answered = submitFermiGuess(active, String(question.answer), {
      now: run.startedAt + questionNumber,
    })
    assert.equal(answered.streak, questionNumber)
    if (questionNumber < 9) active = advanceFermiRun(answered)
  }
})

test('an unanswered or finished run cannot advance and an answered question cannot submit twice', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  const question = FERMI_QUESTIONS.find((item) => item.id === run.currentQuestionId)
  assert.throws(() => advanceFermiRun(run))
  const answered = submitFermiGuess(run, String(question.answer), { now: run.startedAt + 1 })
  const advanced = advanceFermiRun(answered)
  const nextQuestion = FERMI_QUESTIONS.find((item) => item.id === advanced.currentQuestionId)
  const failed = submitFermiGuess(advanced, String(nextQuestion.answer * 100), {
    now: run.startedAt + 2,
  })

  assert.throws(() => submitFermiGuess(answered, String(question.answer)))
  assert.throws(() => advanceFermiRun(advanced))
  assert.throws(() => submitFermiGuess(failed, String(nextQuestion.answer)))
  assert.throws(() => advanceFermiRun(failed))
})
