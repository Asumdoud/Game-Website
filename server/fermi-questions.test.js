import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FERMI_QUESTIONS } from '../shared/fermi-questions.mjs'
import { createFermiSequence, fermiTierForRound, parseFermiExpression } from '../shared/fermi-rules.mjs'

test('contains 30 unique sourced questions with ten in every tier', () => {
  assert.equal(FERMI_QUESTIONS.length, 30)
  assert.equal(new Set(FERMI_QUESTIONS.map((q) => q.id)).size, 30)
  for (const tier of ['easy', 'medium', 'hard']) {
    assert.equal(FERMI_QUESTIONS.filter((q) => q.tier === tier).length, 10)
  }
  for (const q of FERMI_QUESTIONS) {
    assert.ok(q.prompt && q.unit && q.category && q.derivation.length)
    assert.ok(q.sources.length)
    assert.ok(q.sources.every((s) =>
      ['https:', 'http:'].includes(new URL(s.url).protocol) &&
      s.title && s.publisher && (s.publishedAt || s.edition) &&
      s.inputs.length > 0 &&
      s.inputs.every((input) => input.label && Number.isFinite(input.value) && input.unit),
    ))
    assert.ok(Math.abs(parseFermiExpression(q.answerExpression) - q.answer) <= Math.max(1, q.answer) * 1e-10)
  }
})

test('compares Saturn ring-system reach with the planet diameter without adding an unsupported span', () => {
  const saturnReach = FERMI_QUESTIONS.find((question) => question.id === 'saturn-ring-span-planet-diameters')
  assert.equal(saturnReach.answerExpression, '282000 / 120500')
  assert.equal(saturnReach.answer, 282000 / 120500)
})

test('applies the one-based difficulty schedule and deterministic ordering', () => {
  assert.equal(fermiTierForRound(3), 'easy')
  assert.equal(fermiTierForRound(4), 'medium')
  assert.equal(fermiTierForRound(8), 'medium')
  assert.equal(fermiTierForRound(9), 'hard')
  assert.throws(() => fermiTierForRound(0))
  assert.throws(() => createFermiSequence('', 12, FERMI_QUESTIONS))
  assert.throws(() => createFermiSequence('room-seed', 0, FERMI_QUESTIONS))
  const sequence = createFermiSequence('room-seed', 12, FERMI_QUESTIONS)
  assert.deepEqual(sequence, createFermiSequence('room-seed', 12, FERMI_QUESTIONS))
  assert.deepEqual(sequence.slice(0, 3).map((id) => FERMI_QUESTIONS.find((q) => q.id === id).tier), ['easy', 'easy', 'easy'])
  assert.deepEqual(sequence.slice(3, 8).map((id) => FERMI_QUESTIONS.find((q) => q.id === id).tier), Array(5).fill('medium'))
  assert.deepEqual(sequence.slice(8).map((id) => FERMI_QUESTIONS.find((q) => q.id === id).tier), Array(4).fill('hard'))
  assert.equal(new Set(sequence).size, 12)
  const extended = createFermiSequence('room-seed', 28, FERMI_QUESTIONS)
  assert.equal(new Set(extended.slice(8, 18)).size, 10)
  const secondHardCycle = extended.slice(18, 28)
  assert.equal(new Set(secondHardCycle).size, 10)
  assert.deepEqual(secondHardCycle, [
    'jupiter-earth-volume-ratio',
    'sun-galactic-orbit-distance',
    'earth-ocean-volume',
    'moon-light-travel-time',
    'mars-earth-volume-ratio',
    'sun-earth-volume-ratio',
    'earth-solar-orbit-circumference',
    'earth-spherical-volume',
    'valles-marineris-bounding-volume',
    'earth-ocean-surface-area',
  ])
  assert.deepEqual(
    extended,
    createFermiSequence('room-seed', 28, FERMI_QUESTIONS),
  )
})

test('rejects invalid sequence parameters, question banks, and missing tiers', () => {
  for (const seed of ['', '   ', 123, null]) {
    assert.throws(() => createFermiSequence(seed, 1, FERMI_QUESTIONS))
  }
  for (const count of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => createFermiSequence('room-seed', count, FERMI_QUESTIONS))
  }
  for (const questions of [null, {}, [], [{ id: '', tier: 'easy' }], [{ id: 'duplicate', tier: 'easy' }, { id: 'duplicate', tier: 'easy' }], [{ id: 'unknown-tier', tier: 'expert' }]]) {
    assert.throws(() => createFermiSequence('room-seed', 1, questions))
  }
  assert.throws(() => createFermiSequence('room-seed', 1, FERMI_QUESTIONS.filter((q) => q.tier !== 'easy')))
  assert.throws(() => createFermiSequence('room-seed', 4, FERMI_QUESTIONS.filter((q) => q.tier !== 'medium')))
  assert.throws(() => createFermiSequence('room-seed', 9, FERMI_QUESTIONS.filter((q) => q.tier !== 'hard')))
})

test('rejects non-string and whitespace-only parser inputs', () => {
  for (const input of [null, 123, '', '   ']) {
    assert.throws(() => parseFermiExpression(input))
  }
})
