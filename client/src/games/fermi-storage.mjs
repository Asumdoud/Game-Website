import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import { createFermiSequence, evaluateFermiGuess } from '../../../shared/fermi-rules.mjs'

const MAX_RUN_AGE_MS = 12 * 60 * 60 * 1000
const questionById = new Map(FERMI_QUESTIONS.map((question) => [question.id, question]))
const resultFields = [
  'questionId',
  'guess',
  'answer',
  'errorLog10',
  'verdict',
  'survives',
  'direction',
]

function isPlainRecord(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key)
}

function isTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function restoreResult(saved, expectedQuestionId) {
  if (!isPlainRecord(saved)) return null
  const question = questionById.get(expectedQuestionId)
  if (!question || saved.questionId !== expectedQuestionId) return null
  if (!(Number.isFinite(saved.guess) && saved.guess > 0)) return null
  if (saved.answer !== question.answer) return null

  let evaluated
  try {
    evaluated = evaluateFermiGuess(saved.guess, question.answer)
  } catch {
    return null
  }
  if (
    saved.errorLog10 !== evaluated.errorLog10 ||
    saved.verdict !== evaluated.verdict ||
    saved.survives !== evaluated.survives ||
    saved.direction !== evaluated.direction
  ) {
    return null
  }

  return {
    questionId: expectedQuestionId,
    guess: saved.guess,
    answer: question.answer,
    errorLog10: evaluated.errorLog10,
    verdict: evaluated.verdict,
    survives: evaluated.survives,
    direction: evaluated.direction,
  }
}

function sameResult(left, right) {
  return resultFields.every((field) => left[field] === right[field])
}

function restoreRun(saved, now) {
  if (!isPlainRecord(saved) || !isTimestamp(now)) return null
  if (saved.version !== 1) return null
  if (typeof saved.seed !== 'string' || saved.seed.trim().length === 0 || saved.seed.length > 64) return null
  if (!isTimestamp(saved.startedAt) || saved.startedAt > now) return null
  if (now - saved.startedAt > MAX_RUN_AGE_MS) return null
  if (!Number.isSafeInteger(saved.questionNumber) || saved.questionNumber < 1) return null
  if (!Number.isSafeInteger(saved.streak) || saved.streak < 0) return null
  if (typeof saved.currentQuestionId !== 'string' || !questionById.has(saved.currentQuestionId)) return null
  if (!Array.isArray(saved.usedIds) || saved.usedIds.length !== saved.questionNumber) return null
  if (!Array.isArray(saved.history)) return null
  if (!hasOwn(saved, 'currentResult')) return null

  for (let index = 0; index < saved.usedIds.length; index++) {
    if (typeof saved.usedIds[index] !== 'string' || !questionById.has(saved.usedIds[index])) return null
  }

  const sequence = createFermiSequence(saved.seed, saved.questionNumber, FERMI_QUESTIONS)
  if (sequence.some((questionId, index) => questionId !== saved.usedIds[index])) return null
  if (sequence.at(-1) !== saved.currentQuestionId) return null

  const currentResult = saved.currentResult === null
    ? null
    : restoreResult(saved.currentResult, saved.currentQuestionId)
  if (saved.currentResult !== null && currentResult === null) return null

  const expectedHistoryLength = currentResult === null
    ? saved.questionNumber - 1
    : saved.questionNumber
  if (saved.history.length !== expectedHistoryLength) return null

  const history = []
  for (let index = 0; index < saved.history.length; index++) {
    const restored = restoreResult(saved.history[index], sequence[index])
    if (!restored) return null
    const isCurrentResult = currentResult !== null && index === saved.history.length - 1
    if (!isCurrentResult && !restored.survives) return null
    history.push(restored)
  }
  if (currentResult && !sameResult(currentResult, history.at(-1))) return null

  const hasFinishedAt = hasOwn(saved, 'finishedAt')
  if (currentResult === null || currentResult.survives) {
    if (hasFinishedAt || saved.streak !== expectedHistoryLength) return null
  } else {
    if (!hasFinishedAt || !isTimestamp(saved.finishedAt)) return null
    if (saved.finishedAt < saved.startedAt || saved.finishedAt > now) return null
    if (saved.streak !== saved.questionNumber - 1) return null
  }

  const restored = {
    version: 1,
    seed: saved.seed,
    startedAt: saved.startedAt,
    questionNumber: saved.questionNumber,
    currentQuestionId: saved.currentQuestionId,
    usedIds: [...sequence],
    streak: saved.streak,
    currentResult,
    history,
  }
  if (hasFinishedAt) restored.finishedAt = saved.finishedAt
  return restored
}

export function restoreFermiRun(saved, now = Date.now()) {
  try {
    return restoreRun(saved, now)
  } catch {
    return null
  }
}

function validScore(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

export function shouldMarkFermiRunNewBest(alreadyMarked, previousBest, runScore) {
  const score = validScore(runScore)
  return alreadyMarked === true || (score !== null && score > (validScore(previousBest) ?? 0))
}

export function updateFermiBest(previousBest, runScore) {
  const previous = validScore(previousBest)
  const score = typeof runScore === 'number' && Number.isSafeInteger(runScore) && runScore >= 0
    ? runScore
    : null
  return Math.max(previous ?? 0, score ?? 0)
}
