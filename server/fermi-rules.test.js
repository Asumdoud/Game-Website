import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createFermiSequence,
  evaluateFermiGuess,
  fermiGeometricMean,
  fermiTierForRound,
  formatFermiFactor,
  parseFermiExpression,
} from '../shared/fermi-rules.mjs'

test('parses safe numeric formats and arithmetic', () => {
  for (const [input, expected] of [
    ['1,200', 1200],
    ['12k', 12000],
    ['3.5 million', 3500000],
    ['6e9', 6e9],
    ['6e-3', 0.006],
    ['8 billion × 0.3', 2.4e9],
    ['(1,200 + 800) ÷ 2', 1000],
    ['-(2 - 5)', 3],
    ['(-2 + 5) * +2', 6],
    ['2 + 3 * 4', 14],
  ]) assert.equal(parseFermiExpression(input), expected)
})

test('rejects malformed, non-positive, non-finite, and executable input', () => {
  for (const input of [
    null, 123, '', '   ',
    '1,2,00', '1,00', '1,0000', '1,,000', '1 / 0', '1e999', '1e-9999',
    '0', '-1', '2 ** 3', 'globalThis.process', '1'.repeat(300),
    Array(70).fill('1').join('+'),
  ]) {
    assert.throws(() => parseFermiExpression(input))
  }
})

test('classifies inclusive multiplicative boundaries symmetrically', () => {
  assert.equal(evaluateFermiGuess(110, 100).verdict, 'bullseye')
  assert.equal(evaluateFermiGuess(100 / 1.1, 100).verdict, 'bullseye')
  assert.equal(evaluateFermiGuess(200, 100).verdict, 'close')
  assert.equal(evaluateFermiGuess(50, 100).verdict, 'close')
  assert.equal(evaluateFermiGuess(1000, 100).survives, true)
  assert.equal(evaluateFermiGuess(10, 100).survives, true)
  assert.equal(evaluateFermiGuess(1000.01, 100).survives, false)
  assert.ok(Math.abs(evaluateFermiGuess(50, 100).errorLog10 - evaluateFermiGuess(200, 100).errorLog10) < 1e-12)
  assert.deepEqual(evaluateFermiGuess(100, 100), {
    errorLog10: 0,
    verdict: 'bullseye',
    survives: true,
    direction: 'exact',
  })
  assert.equal(evaluateFermiGuess(50, 100).direction, 'low')
  assert.equal(evaluateFermiGuess(200, 100).direction, 'high')
  assert.equal(evaluateFermiGuess(Number.MIN_VALUE, Number.MAX_VALUE).survives, false)
  assert.match(formatFermiFactor(evaluateFermiGuess(Number.MIN_VALUE, Number.MAX_VALUE).errorLog10), /^10\^/)
  for (const [guess, answer] of [[0, 1], [-1, 1], [Infinity, 1], [1, NaN]]) {
    assert.throws(() => evaluateFermiGuess(guess, answer))
  }
  assert.throws(() => formatFermiFactor(-1))
  assert.equal(formatFermiFactor(Math.log10(2)), '2×')
})

test('uses a stable geometric mean for multiplicative estimates', () => {
  assert.ok(Math.abs(fermiGeometricMean([1, 100]) - 10) < 1e-12)
  assert.ok(Number.isFinite(fermiGeometricMean([Number.MIN_VALUE, Number.MAX_VALUE])))
  assert.throws(() => fermiGeometricMean([]))
  assert.throws(() => fermiGeometricMean([1, 0]))
  assert.throws(() => fermiGeometricMean([1, Infinity]))
})

test('selects the easy, medium, and hard round tiers on one-based boundaries', () => {
  assert.deepEqual([1, 2, 3, 4, 8, 9].map(fermiTierForRound), [
    'easy', 'easy', 'easy', 'medium', 'medium', 'hard',
  ])
  for (const round of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => fermiTierForRound(round))
  }
})

test('creates a deterministic 3/5/hard sequence without repeating before a tier is exhausted', () => {
  const questions = [
    { id: 'easy-a', tier: 'easy' },
    { id: 'easy-b', tier: 'easy' },
    { id: 'easy-c', tier: 'easy' },
    { id: 'medium-a', tier: 'medium' },
    { id: 'medium-b', tier: 'medium' },
    { id: 'medium-c', tier: 'medium' },
    { id: 'hard-a', tier: 'hard' },
    { id: 'hard-b', tier: 'hard' },
  ]
  const sequence = createFermiSequence('fermi-seed', 12, questions)
  assert.deepEqual(createFermiSequence('fermi-seed', 12, questions), sequence)
  assert.equal(sequence.length, 12)

  const tierById = new Map(questions.map(({ id, tier }) => [id, tier]))
  const tiers = sequence.map((id) => tierById.get(id))
  assert.deepEqual(tiers, [
    'easy', 'easy', 'easy',
    'medium', 'medium', 'medium', 'medium', 'medium',
    'hard', 'hard', 'hard', 'hard',
  ])

  for (const tier of ['easy', 'medium', 'hard']) {
    const ids = questions.filter((question) => question.tier === tier).map(({ id }) => id)
    const selected = sequence.filter((id) => tierById.get(id) === tier)
    for (let offset = 0; offset < selected.length; offset += ids.length) {
      const cycle = selected.slice(offset, offset + ids.length)
      assert.equal(new Set(cycle).size, cycle.length)
    }
  }
})
