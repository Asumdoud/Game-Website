import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import {
  createFermiSequence,
  evaluateFermiGuess,
  parseFermiExpression,
} from '../../../shared/fermi-rules.mjs'

function timestamp(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw Error(`${label} must be a non-negative safe integer.`)
  }
  return value
}

function assertActiveRun(run) {
  if (
    !run ||
    run.version !== 1 ||
    typeof run.seed !== 'string' ||
    !Number.isSafeInteger(run.startedAt) ||
    !Number.isSafeInteger(run.questionNumber) ||
    run.questionNumber < 1 ||
    !Array.isArray(run.usedIds) ||
    run.usedIds.length !== run.questionNumber ||
    !Array.isArray(run.history) ||
    run.history.length !== run.questionNumber - (run.currentResult === null ? 1 : 0) ||
    run.usedIds.at(-1) !== run.currentQuestionId ||
    run.finishedAt !== undefined
  ) {
    throw Error('Fermi run is not active.')
  }
}

export function createFermiRun(seed, { startedAt = Date.now(), questions = FERMI_QUESTIONS } = {}) {
  timestamp(startedAt, 'Run start time')
  const [currentQuestionId] = createFermiSequence(seed, 1, questions)
  return {
    version: 1,
    seed,
    startedAt,
    questionNumber: 1,
    currentQuestionId,
    usedIds: [currentQuestionId],
    streak: 0,
    currentResult: null,
    history: [],
  }
}

export function submitFermiGuess(
  run,
  rawGuess,
  { now = Date.now(), questions = FERMI_QUESTIONS } = {},
) {
  assertActiveRun(run)
  if (run.currentResult !== null) throw Error('This Fermi question has already been answered.')

  const question = questions.find((item) => item.id === run.currentQuestionId)
  if (!question) throw Error('The current Fermi question is unavailable.')

  const guess = parseFermiExpression(rawGuess)
  const evaluation = evaluateFermiGuess(guess, question.answer)
  timestamp(now, 'Answer time')
  if (now < run.startedAt) throw Error('Answer time cannot be before the run started.')

  const currentResult = {
    questionId: question.id,
    guess,
    answer: question.answer,
    errorLog10: evaluation.errorLog10,
    verdict: evaluation.verdict,
    survives: evaluation.survives,
    direction: evaluation.direction,
  }
  const next = {
    ...run,
    streak: evaluation.survives ? run.streak + 1 : run.streak,
    currentResult,
    history: [...run.history, currentResult],
  }
  if (!evaluation.survives) next.finishedAt = now
  return next
}

export function advanceFermiRun(run, { questions = FERMI_QUESTIONS } = {}) {
  assertActiveRun(run)
  if (run.currentResult?.survives !== true) {
    throw Error('Only a surviving Fermi run can advance.')
  }

  const questionNumber = run.questionNumber + 1
  const sequence = createFermiSequence(run.seed, questionNumber, questions)
  const currentQuestionId = sequence.at(-1)
  return {
    ...run,
    questionNumber,
    currentQuestionId,
    usedIds: [...sequence],
    currentResult: null,
  }
}
