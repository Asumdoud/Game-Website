# Fermi Estimation Game Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a full original Fermi estimation game with saved solo runs and private, synchronous competitive/cooperative matches.

**Architecture:** Reuse a shared bounded arithmetic parser, ratio scorer, seeded question ordering, and source-backed question bank. Solo state is validated and saved locally; private-room submissions, reveal barriers, scoring, and completion are owned by the server and exposed through the existing Socket.IO room flow.

**Tech Stack:** React 19, Vite, Node.js ESM, Socket.IO, shared `.mjs` rules, Node's built-in `node:test`, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-17-fermi-design.md`

## Global Constraints

- “Do not copy the reference site's code, artwork, or question corpus.”
- “Do not deploy, push, or merge this work.”
- “Preserve unrelated workspace changes.”
- “Before each local commit, inspect the exact paths/hunks and stage only Fermi-owned changes; never use `git add -A`.”
- “Private rooms are casual, not cheat-proof.”
- “Use the reference tier schedule: questions 1–3 easy, 4–8 medium, and 9 onward hard.”
- “Both modes are synchronous and untimed, in private rooms of 2–10 players.”
- “Each match uses a server-seeded 12-question sequence: 3 easy, 5 medium, and 4 hard.”
- “Implement a bounded tokenizer and parser; never use `eval`, `Function`, or equivalent dynamic code execution.”
- “Author a curated v1 bank of 30 original questions, 10 per difficulty tier.”
- “Run applicable rule and integration tests, `npm run lint`, and `npm run build`.”
- “Record any gameplay or physical-device checks that remain untested; a passing build does not prove gameplay.”

---

## File Map

### New shared rules/data

- `shared/fermi-rules.mjs` — bounded expression parser, stable ratio classification and display formatting, tier selection, geometric mean, seeded question ordering.
- `shared/fermi-questions.mjs` — 30 original questions with auditable answers, derivations, and source-linked numeric inputs.

### New client

- `client/src/games/Fermi.jsx` — solo experience and private-room views/lobby.
- `client/src/games/FermiCalculator.jsx` — keypad, expression display, and local scratchpad.
- `client/src/games/fermi.css` — responsive, accessible game styling.
- `client/src/games/fermi-run.mjs` — immutable solo-run start, submit, and advance transitions.
- `client/src/games/fermi-run.test.js` — solo progression, invalid-input, and terminal-run tests.
- `client/src/games/fermi-storage.mjs` — versioned run restoration and best-score helpers.
- `client/src/games/fermi-storage.test.js` — storage validation and expiry tests.

### New server/tests

- `server/games/fermi.js` — pure server-authoritative room state transitions and player-specific views.
- `server/fermi-rules.test.js` — parser, scoring, and seeded ordering tests.
- `server/fermi-questions.test.js` — question count, tier, source, and derivation audits.
- `server/fermi.test.js` — server state-machine, privacy, and lifecycle tests.
- `server/fermi.integration.test.js` — real Socket.IO clients for private races and co-op.

### Existing integration/checkpoint files

- `shared/catalog.mjs` — add the multiplayer `fermi` game and solo `fermi-solo` entry, both with the calculator icon key.
- `client/src/club/ClubIcon.jsx` — map `fermi` and `fermi-solo` to `Calculator`.
- `client/src/App.jsx` — lazy-load solo and room views.
- `server/index.js` — room mode, snapshot, start, action, visibility, and leave handling.
- `IMPLEMENTATION_PROGRESS.md`, `RESUME.md` — update the game matrix and current checkpoint narrowly.
- `docs/STAGE_11.md` — record the completed stage, commands, and any untested gameplay.

## Task 1: Safe arithmetic and scoring rules

**Files:**
- Create: `shared/fermi-rules.mjs`
- Test: `server/fermi-rules.test.js`

**Interfaces:**
- `parseFermiExpression(input: string): number` returns a positive finite value or throws an `Error`.
- `evaluateFermiGuess(guess: number, answer: number): { errorLog10: number, verdict: 'bullseye' | 'close' | 'in-range' | 'out', survives: boolean, direction: 'low' | 'exact' | 'high' }`.
- `formatFermiFactor(errorLog10: number): string` renders a finite factor or a log-space representation without overflowing.
- `fermiTierForRound(roundNumber: number): 'easy' | 'medium' | 'hard'` uses one-based round numbers.
- `fermiGeometricMean(values: number[]): number` rejects an empty list or any non-positive/non-finite item.
- `createFermiSequence(seed: string, count: number, questions: FermiQuestion[]): string[]` returns deterministic IDs in the 3/5/hard schedule and reshuffles a tier only after exhausting its IDs.

- [ ] **Step 1: Write parser and verdict tests**

Create table-driven tests for valid inputs and invalid expressions:

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluateFermiGuess, fermiGeometricMean, formatFermiFactor, parseFermiExpression } from '../shared/fermi-rules.mjs'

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
  assert.equal(evaluateFermiGuess(Number.MIN_VALUE, Number.MAX_VALUE).survives, false)
  assert.match(formatFermiFactor(evaluateFermiGuess(Number.MIN_VALUE, Number.MAX_VALUE).errorLog10), /^10\^/)
  for (const [guess, answer] of [[0, 1], [-1, 1], [Infinity, 1], [1, NaN]]) {
    assert.throws(() => evaluateFermiGuess(guess, answer))
  }
})

test('uses a stable geometric mean for multiplicative estimates', () => {
  assert.ok(Math.abs(fermiGeometricMean([1, 100]) - 10) < 1e-12)
  assert.ok(Number.isFinite(fermiGeometricMean([Number.MIN_VALUE, Number.MAX_VALUE])))
  assert.throws(() => fermiGeometricMean([]))
  assert.throws(() => fermiGeometricMean([1, 0]))
})
```

- [ ] **Step 2: Run the focused test and confirm it fails**

Run: `node --test server/fermi-rules.test.js`

Expected: FAIL because `shared/fermi-rules.mjs` does not exist yet.

- [ ] **Step 3: Implement only the tested parser and scoring API**

Use a tokenizer plus recursive-descent parsing with standard unary, product, and sum precedence. Limit input length and token count; validate comma grouping; recognize numeric literals, scientific notation, `k/m/b/t`, the full suffix words, `+ - * / × ÷`, and parentheses. Reject unknown tokens, zero division, non-finite intermediate results, and non-positive final results. Classify with log-space error so dividing two extreme finite numbers cannot overflow.

```js
export function parseFermiExpression(input) {
  const tokens = tokenizeFermiExpression(input)
  let cursor = 0
  const peek = () => tokens[cursor]
  const take = () => tokens[cursor++]

  function primary() {
    const token = take()
    if (token?.type === 'operator' && (token.value === '+' || token.value === '-')) {
      const value = primary()
      return token.value === '-' ? -value : value
    }
    if (token?.type === 'left-paren') {
      const value = sum()
      if (take()?.type !== 'right-paren') throw Error('Expected closing parenthesis.')
      return value
    }
    if (token?.type !== 'number') throw Error('Expected a number.')
    let value = token.value
    if (peek()?.type === 'suffix') value *= take().value
    return checkedFinite(value)
  }
  function product() {
    let value = primary()
    while (peek()?.type === 'operator' && ['*', '/', '×', '÷'].includes(peek().value)) {
      const operator = take().value
      const right = primary()
      if ((operator === '/' || operator === '÷') && right === 0) throw Error('Cannot divide by zero.')
      value = checkedFinite(operator === '*' || operator === '×' ? value * right : value / right)
    }
    return value
  }
  function sum() {
    let value = product()
    while (peek()?.type === 'operator' && ['+', '-'].includes(peek().value)) {
      const operator = take().value
      const right = product()
      value = checkedFinite(operator === '+' ? value + right : value - right)
    }
    return value
  }

  const value = sum()
  if (cursor !== tokens.length) throw Error('Unexpected input.')
  if (!(value > 0)) throw Error('Estimate must be positive.')
  return value
}

export function evaluateFermiGuess(guess, answer) {
  if (!(Number.isFinite(guess) && guess > 0 && Number.isFinite(answer) && answer > 0))
    throw Error('Guess and answer must be positive and finite.')
  const errorLog10 = Math.abs(Math.log10(guess) - Math.log10(answer))
  const direction = guess === answer ? 'exact' : guess < answer ? 'low' : 'high'
  const bullseye = errorLog10 <= Math.log10(1.1)
  const close = errorLog10 <= Math.log10(2)
  const survives = errorLog10 <= 1
  return {
    errorLog10,
    verdict: bullseye ? 'bullseye' : close ? 'close' : survives ? 'in-range' : 'out',
    survives,
    direction,
  }
}

export function formatFermiFactor(errorLog10) {
  if (!Number.isFinite(errorLog10) || errorLog10 < 0) throw Error('Invalid multiplicative error.')
  if (errorLog10 >= Math.log10(Number.MAX_VALUE)) return `10^${errorLog10.toFixed(2)}×`
  return `${Number((10 ** errorLog10).toPrecision(3))}×`
}

export function fermiTierForRound(roundNumber) {
  if (!Number.isSafeInteger(roundNumber) || roundNumber < 1) throw Error('Round numbers start at 1.')
  return roundNumber <= 3 ? 'easy' : roundNumber <= 8 ? 'medium' : 'hard'
}

export function fermiGeometricMean(values) {
  if (!Array.isArray(values) || values.length === 0) throw Error('At least one estimate is required.')
  const meanLog = values.reduce((sum, value) => {
    if (!(Number.isFinite(value) && value > 0)) throw Error('Estimates must be positive and finite.')
    return sum + Math.log(value)
  }, 0) / values.length
  const result = Math.exp(meanLog)
  if (!(Number.isFinite(result) && result > 0)) throw Error('Geometric mean is outside the finite number range.')
  return result
}
```

`tokenizeFermiExpression` must first enforce a 256-character maximum and a 128-token maximum; its numeric-literal scanner validates thousands groups and complete scientific exponents, then maps suffix words/symbols to multiplier tokens. `checkedFinite` rejects overflow and `NaN` at each arithmetic step. The parser must consume every token and must never evaluate source text.

- [ ] **Step 4: Run the focused test and confirm it passes**

Run: `node --test server/fermi-rules.test.js`

Expected: PASS for supported syntax, malicious/invalid syntax rejection, inclusive boundaries, high/low symmetry, and geometric mean.

- [ ] **Step 5: Commit the rules unit**

```bash
git add shared/fermi-rules.mjs server/fermi-rules.test.js
git commit -m "feat(fermi): add safe estimate rules"
```

## Task 2: Source-backed question bank and deterministic ordering

**Files:**
- Create: `shared/fermi-questions.mjs`
- Modify: `shared/fermi-rules.mjs`
- Test: `server/fermi-questions.test.js`

**Interfaces:**
- `FERMI_QUESTIONS` is an array of 30 records. Each record has `id`, `prompt`, `unit`, `category`, `tier`, `answerExpression`, numeric `answer`, `derivation`, and `sources`.
- Each source has `title`, `publisher`, `url`, `publishedAt` or `edition`, optional `accessedAt`, and `inputs: [{ label, value, unit }]` for the exact numeric data it supports.
- `createFermiSequence(seed: string, count: number, questions: FermiQuestion[]): string[]` returns deterministic question IDs following the 3/5/hard tier schedule without repeats while the requested tier still has unused questions; exhausted tiers get a fresh deterministic shuffle cycle.

- [ ] **Step 1: Add failing bank and sequence tests**

```js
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
  const extended = createFermiSequence('room-seed', 19, FERMI_QUESTIONS)
  const hardIds = FERMI_QUESTIONS.filter((q) => q.tier === 'hard').map((q) => q.id)
  assert.equal(new Set(extended.slice(8, 18)).size, 10)
  assert.ok(hardIds.includes(extended[18]))
})
```

- [ ] **Step 2: Run the focused test and confirm it fails**

Run: `node --test server/fermi-questions.test.js`

Expected: FAIL because the bank and ordering exports are missing.

- [ ] **Step 3: Research and author the 30-question original bank**

Use primary/public sources for numeric inputs, such as government statistics offices, international organizations, official scientific agencies, and institutional reports. Write original prompts rather than copying reference wording. For each record, preserve the source title, publisher, URL, relevant date/edition, the exact numeric inputs, a transparent `answerExpression`, and human-readable calculation steps.

```ts
export type FermiQuestion = {
  id: string
  prompt: string
  unit: string
  category: string
  tier: 'easy' | 'medium' | 'hard'
  answerExpression: string
  answer: number
  derivation: string[]
  sources: Array<{
    title: string
    publisher: string
    url: string
    publishedAt?: string
    edition?: string
    accessedAt?: string
    inputs: Array<{ label: string; value: number; unit: string }>
  }>
}
```

- [ ] **Step 4: Implement deterministic per-tier selection**

Use FNV-1a over `(seed, tier, cycle)` to seed Mulberry32, then Fisher–Yates shuffle only the bank records for the current tier. Generate the first 3 IDs from easy, the next 5 from medium, and all later IDs from hard. Never select the same ID twice in one tier cycle while an unused question in that tier remains; a later cycle can repeat only after exhausting that tier's ten IDs. `createFermiSequence` receives the bank explicitly, avoiding a circular import from rules to data. Reject empty seeds, non-positive/non-integer counts, non-string parser inputs, and a bank missing any needed tier instead of silently returning an incomplete sequence. The tokenizer also rejects empty/whitespace-only strings and non-string values.

- [ ] **Step 5: Run question-data tests**

Run: `node --test server/fermi-questions.test.js`

Expected: PASS with 30 unique records, 10 per tier, valid source URLs, auditable expressions, deterministic sequence, and no within-tier repeats for a 12-question match.

- [ ] **Step 6: Commit the verified data unit**

```bash
git add shared/fermi-rules.mjs shared/fermi-questions.mjs server/fermi-questions.test.js
git commit -m "feat(fermi): add original sourced question bank"
```

## Task 3: Validated local solo-run persistence

**Files:**
- Create: `client/src/games/fermi-storage.mjs`
- Test: `client/src/games/fermi-storage.test.js`

**Interfaces:**
- Consumes: `FERMI_QUESTIONS`, `createFermiSequence`, and `evaluateFermiGuess` from Tasks 1–2.
- `restoreFermiRun(saved, now = Date.now())` returns a validated version-1 run or `null`; runs older than 12 hours are rejected.
- `updateFermiBest(previousBest: number | string | null, runScore: number)` returns the larger valid non-negative safe-integer score; decimal strings from `localStorage` are accepted, malformed values are ignored.
- A run record is `{ version: 1, seed, startedAt, questionNumber, currentQuestionId, usedIds, streak, currentResult, history, finishedAt? }`. `questionNumber` is one-based; `usedIds` includes the current question; `currentResult` is `null` before submission and stores the reveal after submission; `history` includes each accepted result exactly once. The best streak is stored separately.

- [ ] **Step 1: Write failing storage tests**

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import { createFermiSequence } from '../../../shared/fermi-rules.mjs'
import { restoreFermiRun, updateFermiBest } from './fermi-storage.mjs'

test('restores valid active runs and rejects malformed or expired state', () => {
  const ids = createFermiSequence('seed', 2, FERMI_QUESTIONS)
  const first = FERMI_QUESTIONS.find((question) => question.id === ids[0])
  const current = FERMI_QUESTIONS.find((question) => question.id === ids[1])
  const saved = {
    version: 1, seed: 'seed', startedAt: 1_765_000_000_000,
    questionNumber: 2, currentQuestionId: current.id, usedIds: ids, streak: 1,
    currentResult: null,
    history: [{ questionId: first.id, guess: first.answer, answer: first.answer, errorLog10: 0, verdict: 'bullseye', survives: true, direction: 'exact' }],
  }
  assert.equal(restoreFermiRun(saved, saved.startedAt + 1000).currentQuestionId, current.id)
  assert.equal(restoreFermiRun({ ...saved, version: 99 }, saved.startedAt + 1000), null)
  assert.equal(restoreFermiRun({ ...saved, currentQuestionId: 'unknown' }, saved.startedAt + 1000), null)
  assert.equal(restoreFermiRun({ ...saved, history: [] }, saved.startedAt + 1000), null)
  assert.equal(restoreFermiRun({ ...saved, usedIds: [ids[0], ids[0]] }, saved.startedAt + 1000), null)
  assert.equal(restoreFermiRun({ ...saved, usedIds: [ids[1], ids[0]] }, saved.startedAt + 1000), null)
  assert.equal(restoreFermiRun({ ...saved, startedAt: saved.startedAt + 60_000 }, saved.startedAt), null)
  assert.equal(restoreFermiRun(saved, saved.startedAt + 12 * 60 * 60 * 1000 + 1), null)
})

test('preserves an accepted reveal so reload cannot submit the same question twice', () => {
  const [questionId] = createFermiSequence('seed', 1, FERMI_QUESTIONS)
  const question = FERMI_QUESTIONS.find((item) => item.id === questionId)
  const result = { questionId: question.id, guess: question.answer, answer: question.answer, errorLog10: 0, verdict: 'bullseye', survives: true, direction: 'exact' }
  const saved = {
    version: 1, seed: 'seed', startedAt: 1_765_000_000_000, questionNumber: 1,
    currentQuestionId: question.id, usedIds: [question.id], streak: 1,
    currentResult: result, history: [result],
  }
  assert.deepEqual(restoreFermiRun(saved, saved.startedAt + 1000).currentResult, result)
  assert.equal(restoreFermiRun({ ...saved, currentResult: { ...result, guess: question.answer * 100 } }, saved.startedAt + 1000), null)
})

test('best streak never decreases and malformed stored scores are ignored', () => {
  assert.equal(updateFermiBest(4, 2), 4)
  assert.equal(updateFermiBest(4, 7), 7)
  assert.equal(updateFermiBest('4', 3), 4)
  assert.equal(updateFermiBest('bad', 3), 3)
})
```

- [ ] **Step 2: Run the storage test and confirm it fails**

Run: `node --test client/src/games/fermi-storage.test.js`

Expected: FAIL because the storage module does not exist yet.

- [ ] **Step 3: Implement restoration and best-score helpers**

Validate all persisted fields, allowed question IDs, one-based progress, and the 12-hour age limit. Recompute `createFermiSequence(seed, questionNumber, FERMI_QUESTIONS)` and require it to equal `usedIds`; require `currentQuestionId` to be the final ID. Enforce `history.length === questionNumber - 1` without a current result or `history.length === questionNumber` with one; require `currentResult` to equal the last history record, validate each result against its bank answer and shared evaluator, and require `streak`/`finishedAt` to agree with prior survival and the current verdict. Return a new allowlisted object or `null`, never a mutable reference to untrusted parsed data and never an exception for corrupt browser storage. Keep best-score updates monotonic and reject non-safe-integer scores. A completed result is valid until the same 12-hour expiry; the UI can show its summary, but only an in-progress run is described as resumable.

- [ ] **Step 4: Run the storage test and confirm it passes**

Run: `node --test client/src/games/fermi-storage.test.js`

Expected: PASS for valid resume, expiration, malformed versions, and best-score updates.

- [ ] **Step 5: Commit the storage unit**

```bash
git add client/src/games/fermi-storage.mjs client/src/games/fermi-storage.test.js
git commit -m "feat(fermi): validate saved solo runs"
```

## Task 4: Solo UI, calculator, and game discovery

**Files:**
- Create: `client/src/games/Fermi.jsx`
- Create: `client/src/games/FermiCalculator.jsx`
- Create: `client/src/games/fermi.css`
- Create: `client/src/games/fermi-run.mjs`
- Test: `client/src/games/fermi-run.test.js`
- Modify: `client/src/App.jsx`
- Modify: `shared/catalog.mjs`
- Modify: `client/src/club/ClubIcon.jsx`

**Interfaces:**
- `<Fermi />` renders solo play when `room` is absent and the private-room lobby/live view when `room` is present.
- `<FermiCalculator value onChange onClose />` uses `parseFermiExpression` for calculation and keeps scratchpad notes local.
- The solo catalog ID is `fermi-solo`.
- `createFermiRun(seed, { startedAt, questions }?)` returns a version-1 run at question 1.
- `submitFermiGuess(run, rawGuess, { now, questions }?)` returns a new run with exactly one accepted result or throws without mutating the input.
- `advanceFermiRun(run, { questions }?)` advances only a surviving run to the next seeded question.

- [ ] **Step 1: Write failing solo progression tests**

Create `fermi-run.test.js` with tests that verify: a seeded run begins at one easy question with streak 0; a valid answer increments streak and is added to history once; invalid arithmetic leaves the original run unchanged; a factor-over-10 miss ends the run without increasing streak; a finished/answered run cannot submit twice or advance; and a survivor advances to the next seeded ID, reaching medium on question 4 and hard on question 9.

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import { createFermiRun, submitFermiGuess, advanceFermiRun } from './fermi-run.mjs'

test('solo run saves one accepted result and advances only after survival', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  const first = FERMI_QUESTIONS.find((question) => question.id === run.currentQuestionId)
  assert.equal(first.tier, 'easy')
  assert.equal(run.streak, 0)
  const answered = submitFermiGuess(run, String(first.answer), { now: run.startedAt + 1 })
  assert.equal(answered.streak, 1)
  assert.equal(answered.history.length, 1)
  assert.equal(run.currentResult, null)
  assert.throws(() => submitFermiGuess(answered, String(first.answer)))
  const next = advanceFermiRun(answered)
  assert.equal(next.questionNumber, 2)
  assert.notEqual(next.currentQuestionId, run.currentQuestionId)
  let active = next
  for (let questionNumber = 2; questionNumber <= 9; questionNumber++) {
    const question = FERMI_QUESTIONS.find((item) => item.id === active.currentQuestionId)
    if (questionNumber === 4) assert.equal(question.tier, 'medium')
    if (questionNumber === 9) assert.equal(question.tier, 'hard')
    const result = submitFermiGuess(active, String(question.answer), { now: run.startedAt + questionNumber })
    if (questionNumber < 9) active = advanceFermiRun(result)
  }
})

test('invalid input and failed runs do not consume or advance a question', () => {
  const run = createFermiRun('solo-seed', { startedAt: 1_765_000_000_000 })
  const before = structuredClone(run)
  assert.throws(() => submitFermiGuess(run, '1/0'))
  assert.deepEqual(run, before)
  const question = FERMI_QUESTIONS.find((item) => item.id === run.currentQuestionId)
  const failed = submitFermiGuess(run, String(question.answer * 100), { now: run.startedAt + 1 })
  assert.equal(failed.streak, 0)
  assert.ok(failed.finishedAt)
  assert.throws(() => submitFermiGuess(failed, String(question.answer)))
  assert.throws(() => advanceFermiRun(failed))
})
```

- [ ] **Step 2: Run progression tests and confirm they fail**

Run: `node --test client/src/games/fermi-run.test.js`

Expected: FAIL because `fermi-run.mjs` does not exist yet.

- [ ] **Step 3: Implement immutable solo-run transitions**

Implement only the three tested functions and export them from `fermi-run.mjs`. `createFermiRun` stores seed/start time/current question and initializes `questionNumber: 1`, `streak: 0`, `usedIds` with the current ID, `currentResult: null`, and `history: []`. `submitFermiGuess` looks up the current bank item, parses the raw string with the shared parser, evaluates it with `evaluateFermiGuess`, appends one result, increments streak only on survival, and sets `finishedAt` only on a miss. `advanceFermiRun` requires a surviving `currentResult`, gets the next ID using `createFermiSequence(seed, nextQuestionNumber, questions)`, resets `currentResult`, and appends the ID. All functions return new objects and do not mutate their arguments.

- [ ] **Step 4: Run progression tests and confirm they pass**

Run: `node --test client/src/games/fermi-run.test.js`

Expected: PASS for valid progression, correct tier boundaries, no consumption on parser error, no repeat submission, and terminal failure.

- [ ] **Step 5: Add catalog and route entries**

Add the solo catalog record and map both `fermi` and `fermi-solo` to the calculator icon. Lazy-load `Fermi` in `App.jsx` and route `fermi-solo` through the solo panel. Add the multiplayer catalog entry alongside server room registration in Task 6 so its real-client integration test can create the room.

In `App.jsx`, add `const Fermi = lazy(() => import('./games/Fermi'))`, include `'fermi-solo'` in the existing solo page allowlist, and render `<Fermi />` in that branch inside `<Suspense fallback={<p role="status">Loading Fermi…</p>}>`. In `ClubIcon.jsx`, add `Calculator` to the existing `lucide-react` import and add `fermi: Calculator` plus `'fermi-solo': Calculator` to the existing `icons` object; do not replace other routes or icons.

```jsx
const Fermi = lazy(() => import('./games/Fermi'))
<Suspense fallback={<p role="status">Loading Fermi…</p>}><Fermi /></Suspense>
```

- [ ] **Step 6: Build the question/input/reveal UI using the tested transitions**

Render prompt, unit, category, controlled estimate input, parser errors, and a disabled submit button until the expression parses. Import `useMemo`/`useState` from React, `FERMI_QUESTIONS`, `formatFermiFactor`, and `parseFermiExpression` from the shared modules, `createFermiRun`/`submitFermiGuess`/`advanceFermiRun` from `fermi-run.mjs`, and `updateFermiBest`/`restoreFermiRun` from storage. Starting a run calls `createFermiRun(crypto.randomUUID())`. On submit, use `submitFermiGuess` and reveal once; on “Next question,” use `advanceFermiRun`; on a miss, show the completed run summary. Update and persist the monotonic best streak after every accepted estimate, not just at run end. Display the factor with `formatFermiFactor(currentResult.errorLog10)` so even extreme finite inputs remain renderable.

```jsx
const parsedGuess = useMemo(() => {
  try { return parseFermiExpression(draft) } catch { return null }
}, [draft])
const [submitError, setSubmitError] = useState(null)
const error = submitError || (draft.trim() && parsedGuess === null
  ? 'Enter a positive finite number or arithmetic expression.'
  : null)

function submitGuess(event) {
  event.preventDefault()
  if (parsedGuess === null || run.currentResult) return
  let nextRun
  try { nextRun = submitFermiGuess(run, draft, { now: Date.now() }) } catch (cause) { setSubmitError(cause.message); return }
  let previousBest = null
  try { previousBest = localStorage.getItem(FERMI_BEST_KEY) } catch {}
  const nextBest = updateFermiBest(previousBest, nextRun.streak)
  setRun(nextRun)
  setBest(nextBest)
  try { localStorage.setItem(FERMI_RUN_KEY, JSON.stringify(nextRun)) } catch {}
  try { localStorage.setItem(FERMI_BEST_KEY, String(nextBest)) } catch {}
}

<form onSubmit={submitGuess}>
  <label htmlFor="fermi-guess">Your estimate ({question.unit})</label>
  <input id="fermi-guess" value={draft} onChange={(event) => { setDraft(event.target.value); setSubmitError(null) }} />
  {error && <p role="alert">{error}</p>}
  <button type="submit" disabled={parsedGuess === null}>Check estimate</button>
</form>
```

The next-question handler must only advance a surviving run:

```js
function nextQuestion() {
  const nextRun = advanceFermiRun(run)
  setRun(nextRun)
  try { localStorage.setItem(FERMI_RUN_KEY, JSON.stringify(nextRun)) } catch {}
  setDraft('')
}
```

Render `run.currentResult` in place of the estimate form so a valid result survives reload without permitting a second submission. Provide explicit “Next question” and “Play again” buttons.

- [ ] **Step 7: Build the calculator and scratchpad**

Implement a labelled keypad for digits, decimal point, grouping suffixes, operators, parentheses, clear, backspace, and equals. Route every computed expression through `parseFermiExpression`; put the computed value into the estimate field without submitting it. Keep the notes textarea separate and local. Use the same calculator/scratchpad in a room for each participant; do not include scratchpad text in any `action` payload.

- [ ] **Step 8: Save each accepted solo state transition**

Define `FERMI_RUN_KEY = 'afterhours-fermi-run-v1'` and `FERMI_BEST_KEY = 'afterhours-fermi-best-v1'`. After starting, each valid submission, each successful advance, and run completion, write the versioned run under its Fermi-specific key. Catch storage exceptions so unavailable storage does not prevent play. On mount, read and `JSON.parse` the saved run inside `try/catch`, then pass the parsed value to `restoreFermiRun`; read the best score similarly and normalize it with `updateFermiBest`. Restore a valid active or just-revealed run; an already-submitted question must render its saved reveal and cannot be submitted again. The storage helper from Task 3 validates the seeded question history, duplicate IDs/results, result arithmetic, streak consistency, future timestamps, and 12-hour expiry—do not duplicate that validation in the component.

- [ ] **Step 9: Add responsive and accessible styling**

Use the current club panel/theme conventions. Include visible focus states, semantic labels, `role="status"` for verdicts, and `role="alert"` for invalid expressions. At 390px CSS width, keep the prompt, input, result, calculator, and sources within the viewport without horizontal scrolling.

- [ ] **Step 10: Run client checks**

Run: `node --test client/src/games/fermi-storage.test.js`

Run: `node --test client/src/games/fermi-run.test.js`

Run: `npm run lint`

Expected: PASS; no new lint warnings in Fermi source.

- [ ] **Step 11: Commit the solo slice**

```bash
git add client/src/games/Fermi.jsx client/src/games/FermiCalculator.jsx client/src/games/fermi.css client/src/games/fermi-run.mjs client/src/games/fermi-run.test.js client/src/App.jsx shared/catalog.mjs client/src/club/ClubIcon.jsx
git commit -m "feat(fermi): add saved solo estimation game"
```

## Task 5: Server-authoritative Fermi room state machine

**Files:**
- Create: `server/games/fermi.js`
- Test: `server/fermi.test.js`

**Interfaces:**
- `startFermi(room, { seed } = {})` requires 2–10 non-bot seats, creates a random `matchId` and server-random seed by default (injectable in unit tests), stores a seeded 12-question ID order, initializes one entry per player, then sets `room.phase = 'playing'`.
- `fermiAction(room, player, data)` accepts `fermi-submit` and host-only `fermi-next` with `matchId` and zero-based `roundIndex`; it rejects players not seated in that room.
- `fermiView(room, player)` returns `{ matchId, mode, phase, roundIndex, roundCount, question, participants, submittedByMe, standings, results? }`, where `standings` is `Array<{ playerId, name, streak, eliminated, left }>` sorted by descending streak without breaking ties. Before reveal, `question` contains only `id`, `prompt`, `unit`, `category`, and `tier`; `participants` contains only `{ id, name, connected, eligible, submitted, eliminated, left }`; it never returns an answer, derivation, source, raw guess, or answer expression until the barrier resolves.
- After reveal, `question` additionally contains the answer, derivation, and sources; `results` is `{ submissions: Array<{ playerId, guess, errorLog10, verdict, survives, direction }>, teamEstimate?: number, teamResult?: { errorLog10, verdict, survives, direction } }`.
- `fermiLeave(room, player)` marks a permanently departed seat ineligible, preserves any already-accepted submission for the reveal, and resolves a now-complete round. A temporary disconnect remains rejoinable during the existing grace period and does not silently remove a required submission.
- Competitive entries track an independent consecutive `streak`, `eliminated`, and `left` flag. Co-op tracks one `teamStreak`; only that shared streak determines success.

- [x] **Step 1: Write failing state-machine tests**

Write focused tests for:

- `startFermi` rejects fewer than 2 or more than 10 players; injected seeds give identical 12 IDs and tiers `easy×3, medium×5, hard×4`.
- Pre-reveal view has only the prompt metadata and submission statuses; assert serialized view does not contain a distinctive submitted value, `answer`, `answerExpression`, `derivation`, or `sources`.
- One submission does not reveal; the last eligible submission atomically reveals every accepted guess.
- Boundary outcomes at 1.1×, 2×, and 10×; competitive streaks/elimination remain independent.
- Co-op computes the geometric mean, advances one shared streak, and reveals all contributions.
- Malformed expressions, duplicate submissions, stale match IDs, stale round indices, unauthorized submissions, unauthorized advances, and advances before reveal throw without changing a serialized copy of the room state.
- Permanent departures and eliminated competitors stop blocking the barrier; temporary disconnect/rejoin retains the seat and submission state.
- Host advancement selects the next seeded ID; the twelfth reveal completes the match; competitive play also ends when no competitor survives.

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fermiAction, fermiLeave, fermiView, startFermi } from './games/fermi.js'
import { FERMI_QUESTIONS } from '../shared/fermi-questions.mjs'
import { createFermiSequence } from '../shared/fermi-rules.mjs'

function roomWithPlayers(mode) {
  const players = [
    { id: 'alice', name: 'Alice', score: 0, socketId: 'socket-a' },
    { id: 'bob', name: 'Bob', score: 0, socketId: 'socket-b' },
  ]
  return { type: 'fermi', phase: 'lobby', hostId: 'alice', fermiMode: mode, players, game: null }
}

test('competitive view hides submitted estimates until every active player submits', () => {
  const room = roomWithPlayers('competitive')
  startFermi(room, { seed: 'test-seed' })
  const alice = room.players[0], bob = room.players[1]
  const matchId = room.game.matchId
  const question = FERMI_QUESTIONS.find((item) => item.id === room.game.questionIds[0])
  const privateGuess = '987654321.123'
  fermiAction(room, alice, { type: 'fermi-submit', matchId, roundIndex: 0, guess: privateGuess })
  const bobView = fermiView(room, bob)
  assert.equal(bobView.participants.find((entry) => entry.id === alice.id).submitted, true)
  assert.equal(JSON.stringify(bobView).includes('"guess"'), false)
  assert.equal(JSON.stringify(bobView).includes(privateGuess), false)
  assert.equal(JSON.stringify(bobView).includes(question.answerExpression), false)
  fermiAction(room, bob, { type: 'fermi-submit', matchId, roundIndex: 0, guess: String(question.answer) })
  assert.equal(fermiView(room, bob).phase, 'revealed')
  assert.equal(fermiView(room, bob).results.submissions.length, 2)
})

test('starts only with 2–10 players and uses the same seeded tier order', () => {
  const one = roomWithPlayers('competitive')
  one.players.pop()
  assert.throws(() => startFermi(one, { seed: 'test-seed' }))
  const tooMany = roomWithPlayers('competitive')
  for (let index = 0; index < 9; index++) tooMany.players.push({
    id: `extra-${index}`, name: `Extra ${index}`, score: 0, socketId: `socket-${index}`,
  })
  assert.throws(() => startFermi(tooMany, { seed: 'test-seed' }))
  const ten = roomWithPlayers('competitive')
  for (let index = 0; index < 8; index++) ten.players.push({
    id: `seat-${index}`, name: `Seat ${index}`, score: 0, socketId: `seat-socket-${index}`,
  })
  startFermi(ten, { seed: 'test-seed' })
  assert.equal(ten.players.length, 10)
  assert.equal(ten.phase, 'playing')
  const first = roomWithPlayers('competitive')
  const second = roomWithPlayers('competitive')
  startFermi(first, { seed: 'test-seed' })
  startFermi(second, { seed: 'test-seed' })
  assert.deepEqual(first.game.questionIds, createFermiSequence('test-seed', 12, FERMI_QUESTIONS))
  assert.deepEqual(first.game.questionIds, second.game.questionIds)
})

test('rejects malformed, duplicate, stale, and non-host actions without mutating state', () => {
  const room = roomWithPlayers('competitive')
  startFermi(room, { seed: 'test-seed' })
  const [alice, bob] = room.players
  const valid = { type: 'fermi-submit', matchId: room.game.matchId, roundIndex: 0, guess: '100' }
  const outsider = { id: 'outsider', name: 'Outsider', score: 0, socketId: 'socket-x' }
  const beforeUnauthorized = structuredClone(room)
  assert.throws(() => fermiAction(room, outsider, valid))
  assert.deepEqual(room, beforeUnauthorized)
  for (const data of [
    { ...valid, guess: '1/0' },
    { ...valid, matchId: 'old-match' },
    { ...valid, roundIndex: 1 },
    { ...valid, guess: 'not a number' },
  ]) {
    const before = structuredClone(room)
    assert.throws(() => fermiAction(room, alice, data))
    assert.deepEqual(room, before)
  }
  fermiAction(room, alice, valid)
  const beforeDuplicate = structuredClone(room)
  assert.throws(() => fermiAction(room, alice, valid))
  assert.deepEqual(room, beforeDuplicate)
  const beforeEarlyAdvance = structuredClone(room)
  assert.throws(() => fermiAction(room, alice, {
    type: 'fermi-next', matchId: room.game.matchId, roundIndex: 0,
  }))
  assert.deepEqual(room, beforeEarlyAdvance)
  assert.throws(() => fermiAction(room, bob, {
    type: 'fermi-next', matchId: room.game.matchId, roundIndex: 0,
  }))
  assert.deepEqual(room, beforeEarlyAdvance)
})

test('scores competitive streaks independently and co-op from the geometric mean', () => {
  const competitive = roomWithPlayers('competitive')
  startFermi(competitive, { seed: 'race' })
  const [alice, bob] = competitive.players
  const answer = FERMI_QUESTIONS.find((item) => item.id === competitive.game.questionIds[0]).answer
  const base = { matchId: competitive.game.matchId, roundIndex: 0, type: 'fermi-submit' }
  fermiAction(competitive, alice, { ...base, guess: String(answer * 100) })
  fermiAction(competitive, bob, { ...base, guess: String(answer) })
  assert.equal(fermiView(competitive, alice).standings.find((entry) => entry.playerId === alice.id).eliminated, true)
  assert.equal(fermiView(competitive, bob).standings.find((entry) => entry.playerId === bob.id).streak, 1)
  const advance = { type: 'fermi-next', matchId: competitive.game.matchId, roundIndex: 0 }
  const beforeUnauthorizedAdvance = structuredClone(competitive)
  assert.throws(() => fermiAction(competitive, bob, advance))
  assert.deepEqual(competitive, beforeUnauthorizedAdvance)
  fermiAction(competitive, alice, advance)
  assert.equal(competitive.game.roundIndex, 1)

  const tied = roomWithPlayers('competitive')
  startFermi(tied, { seed: 'tie' })
  const [tiedAlice, tiedBob] = tied.players
  const tieAnswer = FERMI_QUESTIONS.find((item) => item.id === tied.game.questionIds[0]).answer
  const tieBase = { type: 'fermi-submit', matchId: tied.game.matchId, roundIndex: 0, guess: String(tieAnswer) }
  fermiAction(tied, tiedAlice, tieBase)
  fermiAction(tied, tiedBob, tieBase)
  assert.deepEqual(fermiView(tied, tiedAlice).standings.map((entry) => entry.streak), [1, 1])

  const cooperative = roomWithPlayers('cooperative')
  startFermi(cooperative, { seed: 'team' })
  const [first, second] = cooperative.players
  const teamAnswer = FERMI_QUESTIONS.find((item) => item.id === cooperative.game.questionIds[0]).answer
  const teamBase = { matchId: cooperative.game.matchId, roundIndex: 0, type: 'fermi-submit' }
  fermiAction(cooperative, first, { ...teamBase, guess: String(teamAnswer * 10) })
  fermiAction(cooperative, second, { ...teamBase, guess: String(teamAnswer / 10) })
  assert.ok(Math.abs(fermiView(cooperative, first).results.teamEstimate - teamAnswer) < teamAnswer * 1e-10)
  assert.equal(cooperative.game.teamStreak, 1)
})

test('a permanent departure resolves a barrier and the twelfth reveal finishes', () => {
  const room = roomWithPlayers('competitive')
  startFermi(room, { seed: 'leave' })
  const [alice, bob] = room.players
  const answer = FERMI_QUESTIONS.find((item) => item.id === room.game.questionIds[0]).answer
  fermiAction(room, alice, {
    type: 'fermi-submit', matchId: room.game.matchId, roundIndex: 0, guess: String(answer),
  })
  room.players.splice(room.players.indexOf(bob), 1)
  fermiLeave(room, bob)
  assert.equal(fermiView(room, alice).phase, 'revealed')

  for (let round = 0; round < 12; round++) {
    if (round > 0) {
      fermiAction(room, alice, {
        type: 'fermi-next', matchId: room.game.matchId, roundIndex: round - 1,
      })
      const nextAnswer = FERMI_QUESTIONS.find((item) => item.id === room.game.questionIds[round]).answer
      fermiAction(room, alice, {
        type: 'fermi-submit', matchId: room.game.matchId, roundIndex: round, guess: String(nextAnswer),
      })
    }
  }
  assert.equal(room.phase, 'finished')
})

test('finishes immediately when no competitor remains or the co-op team misses', () => {
  const race = roomWithPlayers('competitive')
  startFermi(race, { seed: 'all-miss' })
  const [alice, bob] = race.players
  const raceAnswer = FERMI_QUESTIONS.find((item) => item.id === race.game.questionIds[0]).answer
  const raceAction = { type: 'fermi-submit', matchId: race.game.matchId, roundIndex: 0 }
  fermiAction(race, alice, { ...raceAction, guess: String(raceAnswer * 100) })
  fermiAction(race, bob, { ...raceAction, guess: String(raceAnswer * 100) })
  assert.equal(race.phase, 'finished')
  assert.equal(fermiView(race, alice).phase, 'finished')

  const team = roomWithPlayers('cooperative')
  startFermi(team, { seed: 'team-miss' })
  const [first, second] = team.players
  const teamAnswer = FERMI_QUESTIONS.find((item) => item.id === team.game.questionIds[0]).answer
  const teamAction = { type: 'fermi-submit', matchId: team.game.matchId, roundIndex: 0 }
  fermiAction(team, first, { ...teamAction, guess: String(teamAnswer * 100) })
  fermiAction(team, second, { ...teamAction, guess: String(teamAnswer * 100) })
  assert.equal(team.phase, 'finished')
  assert.equal(team.game.teamStreak, 0)
})
```

- [x] **Step 2: Run the server unit test and confirm it fails**

Run: `node --test server/fermi.test.js`

Expected: FAIL because the state-machine module does not exist.

- [x] **Step 3: Implement start, submit, reveal, advance, and leave transitions**

Initialize `room.game` as a plain server-only object with `{ matchId, seed, mode, questionIds, roundIndex: 0, phase: 'submitting', entries, submissions: {}, results: null, teamStreak: 0 }`; each `entries[playerId]` stores `{ playerId, name, streak: 0, eliminated: false, left: false }`. Keep that internal shape JSON-cloneable for transactional tests. Store only server-owned numeric submissions and results in mutable room state; store the question ID sequence, not a client-supplied sequence or answer. Parse each raw estimate with the shared parser. Resolve competitive entries independently; resolve co-op from `fermiGeometricMean`. Mirror competitive streaks (and the co-op team streak) to `room.players[].score` for the existing room header, while retaining authoritative standings in `entries`. Keep the revealed result visible until the current host advances with `fermi-next`; require host identity, revealed phase, match ID, and zero-based round revision before advancing. An eliminated host may still advance the match while observing. Validate match and round revision before every mutation. A player who permanently leaves or is eliminated must not block a barrier. Finish after the twelfth reveal or when no competitive players remain.

- [x] **Step 4: Implement player-specific sanitized views**

Before reveal, expose prompt/unit/category/tier, round index, eligible-player submission status, and whether the requesting player has submitted; do not expose numeric guesses, `answer`, `answerExpression`, derivation, or sources. After reveal, expose the answer, derivation, sources, and all round results together. At finish, expose standings sorted by consecutive questions survived; do not break equal-streak ties. Every projection must be newly constructed from an allowlist; do not spread internal question or match objects into the client view.

- [x] **Step 5: Run server state-machine tests**

Run: `node --test server/fermi.test.js`

Expected: PASS for both modes, privacy, validation, departure handling, and natural 12-question completion.

- [x] **Step 6: Commit the state-machine unit**

```bash
git add server/games/fermi.js server/fermi.test.js
git commit -m "feat(fermi): add authoritative room state machine"
```

## Task 6: Socket.IO room wiring and real-client integration

**Files:**
- Modify: `server/index.js`
- Modify: `shared/catalog.mjs`
- Create: `server/fermi.integration.test.js`

**Interfaces:**
- Room configuration and player snapshots use `fermiMode` with `competitive` as the default.
- `fermi-options` is accepted only from the host while the room is in `lobby`.
- Fermi rooms are always private; reject attempts to list them.
- A started Fermi match rejects late joins.

- [x] **Step 1: Write a real-client integration test**

Copy the spawned-server/multi-client harness structure from `server/tile-fit.integration.test.js`: reserve an ephemeral port, spawn `server/index.js`, wait for `/health`, connect Socket.IO clients, record `state` events on each socket, and register `t.after` cleanup. Exercise competitive and co-op in separate rooms. Verify one-player start fails, the other players join, non-host mode changes fail, host mode changes work, prompts/order match, guesses stay private until the barrier, malformed/duplicate/stale actions fail, late join and listing fail, a temporary disconnect/rejoin retains the seat, a permanent departure does not block, and both modes complete through the real clients.

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
import { FERMI_QUESTIONS } from '../shared/fermi-questions.mjs'

test('real Fermi clients enforce privacy and finish both modes', { timeout: 30_000 }, async (t) => {
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const listener = createServer()
  await new Promise((resolve) => listener.listen(0, resolve))
  const port = listener.address().port
  await new Promise((resolve) => listener.close(resolve))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(port), RECONNECT_GRACE_MS: '2000' },
  })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  let healthy = false
  for (let attempt = 0; attempt < 200; attempt++) {
    try { if ((await fetch(`${base}/health`)).ok) { healthy = true; break } } catch {}
    await delay(20)
  }
  assert.equal(healthy, true)
  const sockets = []
  t.after(() => sockets.forEach((socket) => socket.disconnect()))
  async function connect() {
    const socket = io(base, { reconnection: false })
    sockets.push(socket)
    socket.on('state', (state) => { socket.state = state })
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve)
      socket.once('connect_error', reject)
    })
    return socket
  }
  const request = (socket, event, data) => new Promise((resolve, reject) => {
    const done = (error, value) => error ? reject(error) : resolve(value)
    if (event === 'leave') socket.timeout(3000).emit(event, done)
    else socket.timeout(3000).emit(event, data, done)
  })
  async function until(predicate, timeout = 5000) {
    const end = Date.now() + timeout
    while (Date.now() < end) {
      if (predicate()) return
      await delay(15)
    }
    assert.fail('Fermi client state timed out')
  }
  const alice = await connect(), charlie = await connect(), outsider = await connect()
  let bob = await connect()
async function createRoom(mode) {
  assert.ok((await request(alice, 'create', { type: 'fermi', name: 'Alice', listed: true })).error)
  const created = await request(alice, 'create', { type: 'fermi', name: 'Alice' })
  await until(() => alice.state?.code === created.code && alice.state?.type === 'fermi')
  assert.equal(alice.state.fermiMode, 'competitive')
  assert.equal(alice.state.listed, false)
  assert.ok((await request(alice, 'action', { type: 'start' })).error)
  const bobJoined = await request(bob, 'join', { code: created.code, name: 'Bob' })
  await request(charlie, 'join', { code: created.code, name: 'Charlie' })
  assert.ok((await request(alice, 'action', { type: 'fermi-options', mode: 'not-a-mode' })).error)
  assert.ok((await request(bob, 'action', { type: 'fermi-options', mode })).error)
  await request(alice, 'action', { type: 'fermi-options', mode })
  assert.ok((await request(alice, 'action', { type: 'visibility', listed: true })).error)
  return { ...created, bobToken: bobJoined.token }
}
async function startRoom(room) {
  assert.ok((await request(bob, 'action', { type: 'start' })).error)
  await request(alice, 'action', { type: 'start' })
  await until(() => [alice, bob, charlie].every((socket) =>
    socket.state?.code === room.code && socket.state?.game?.matchId,
  ))
  assert.equal(alice.state.game.question.id, bob.state.game.question.id)
  assert.equal(alice.state.game.question.id, charlie.state.game.question.id)
  assert.ok((await request(outsider, 'join', { code: room.code, name: 'Late' })).error)
}
async function submitAndWait(round, submitters) {
  await until(() => alice.state.game.roundIndex === round && alice.state.game.phase === 'submitting')
  const { matchId, question } = alice.state.game
  const answer = FERMI_QUESTIONS.find((item) => item.id === question.id).answer
  for (const [socket, makeGuess] of submitters) {
    const guess = makeGuess(answer)
    const response = await request(socket, 'action', { type: 'fermi-submit', matchId, roundIndex: round, guess })
    assert.equal(response.error, undefined)
  }
  return { answer }
}
async function playFirstCompetitiveRound() {
  const matchId = alice.state.game.matchId
  const roundIndex = alice.state.game.roundIndex
  const questionId = alice.state.game.question.id
  const answer = FERMI_QUESTIONS.find((question) => question.id === questionId).answer
  const privateGuess = String(answer * 100)
  const before = await request(alice, 'action', { type: 'fermi-submit', matchId, roundIndex, guess: privateGuess })
  assert.equal(before.error, undefined)
  assert.ok((await request(alice, 'action', { type: 'fermi-submit', matchId, roundIndex, guess: String(answer) })).error)
  await until(() => bob.state.game.participants.find((entry) => entry.id === alice.state.me)?.submitted)
  assert.equal(JSON.stringify(bob.state.game).includes(privateGuess), false)
  assert.ok((await request(bob, 'action', { type: 'fermi-submit', matchId, roundIndex, guess: '1/0' })).error)
  assert.ok((await request(bob, 'action', { type: 'fermi-submit', matchId: 'stale', roundIndex, guess: String(answer) })).error)
  await request(bob, 'action', { type: 'fermi-submit', matchId, roundIndex, guess: String(answer) })
  await request(charlie, 'leave')
  await until(() => alice.state.game.phase === 'revealed' && bob.state.game.phase === 'revealed')
  assert.equal(alice.state.game.results.submissions.length, 2)
}

// In competitive mode Alice misses beyond 10× on round one; Bob completes the
// remaining rounds while Alice observes. Charlie leaves before submitting;
// removing that seat from the barrier reveals Alice and Bob's accepted guesses.
const competitive = await createRoom('competitive')
await startRoom(competitive)
await playFirstCompetitiveRound()
assert.equal(alice.state.game.standings.find((entry) => entry.playerId === alice.state.me).eliminated, true)
for (let round = 1; round < 12; round++) {
  const previous = alice.state.game
  assert.ok((await request(bob, 'action', {
    type: 'fermi-next', matchId: previous.matchId, roundIndex: previous.roundIndex,
  })).error)
  await request(alice, 'action', { type: 'fermi-next', matchId: previous.matchId, roundIndex: previous.roundIndex })
  await until(() => alice.state.game.roundIndex === round && alice.state.game.phase === 'submitting')
  const answer = FERMI_QUESTIONS.find((item) => item.id === alice.state.game.question.id).answer
  assert.ok((await request(alice, 'action', { type: 'fermi-submit', matchId: previous.matchId, roundIndex: round, guess: String(answer) })).error)
  await request(bob, 'action', { type: 'fermi-submit', matchId: previous.matchId, roundIndex: round, guess: String(answer) })
  if (round < 11) await until(() => alice.state.game.phase === 'revealed')
  else await until(() => alice.state.game.phase === 'finished')
}
assert.equal(alice.state.game.roundIndex, 11)
await request(alice, 'leave')
await request(bob, 'leave')

// Reuse the clients after leaving. In co-op, 10×, 0.1×, and 1× contributions
// have a geometric mean equal to the answer, so the shared streak survives.
const cooperative = await createRoom('cooperative')
await startRoom(cooperative)
for (let round = 0; round < 12; round++) {
  if (round > 0) {
    const previous = alice.state.game
    await request(alice, 'action', { type: 'fermi-next', matchId: previous.matchId, roundIndex: previous.roundIndex })
  }
  if (round === 0) {
    await until(() => alice.state.game.roundIndex === round && alice.state.game.phase === 'submitting')
    const { matchId, question } = alice.state.game
    const answer = FERMI_QUESTIONS.find((item) => item.id === question.id).answer
    const tenX = String(answer * 10)
    await request(alice, 'action', { type: 'fermi-submit', matchId, roundIndex: round, guess: tenX })
    await until(() => bob.state.game.participants.find((entry) => entry.id === alice.state.me)?.submitted)
    assert.equal(JSON.stringify(bob.state.game).includes(tenX), false)
    const originalBobId = bob.state.me
    bob.disconnect()
    await until(() => alice.state.game.participants.find((entry) => entry.id === originalBobId)?.connected === false)
    assert.equal(alice.state.game.phase, 'submitting')
    bob = await connect()
    await request(bob, 'join', { code: cooperative.code, token: cooperative.bobToken })
    await until(() => bob.state?.code === cooperative.code && bob.state?.game?.matchId === matchId)
    assert.equal(bob.state.me, originalBobId)
    await request(bob, 'action', { type: 'fermi-submit', matchId, roundIndex: round, guess: String(answer / 10) })
    await until(() => charlie.state.game.participants.filter((entry) =>
      [alice.state.me, bob.state.me].includes(entry.id),
    ).every((entry) => entry.submitted))
    assert.equal(charlie.state.game.phase, 'submitting')
    await request(charlie, 'action', { type: 'fermi-submit', matchId, roundIndex: round, guess: String(answer) })
    await until(() => alice.state.game.phase === 'revealed' && bob.state.game.phase === 'revealed')
    assert.ok(Math.abs(alice.state.game.results.teamEstimate - answer) < answer * 1e-10)
  } else {
    await submitAndWait(round, [[alice, (answer) => String(answer)], [bob, (answer) => String(answer)], [charlie, (answer) => String(answer)]])
  }
  if (round < 11) await until(() => alice.state.game.phase === 'revealed')
  else await until(() => alice.state.game.phase === 'finished')
}
  assert.equal(alice.state.game.roundIndex, 11)
})
```

- [x] **Step 2: Run the integration test and confirm it fails**

Run: `node --test server/fermi.integration.test.js`

Expected: FAIL because the `fermi` room type, private-room enforcement, and Socket.IO handlers are not wired.

- [x] **Step 3: Wire snapshots, creation, visibility, start, action, and leave**

Add the multiplayer catalog record `{ id: 'fermi', name: 'Fermi', min: 2, max: 10, category: 'Logic', icon: 'fermi', description: 'Estimate original real-world questions. Play an untimed private race or build a shared answer together.' }` so `roomTypes` accepts the real-client test. Import the Fermi game functions in `server/index.js`. Add `fermiMode: 'competitive'` to Fermi room creation and include `fermiMode` in `snapshot`; attach `fermiView(room, player)` to Fermi snapshots; route host-only lobby `fermi-options` and in-game actions to the module; call `startFermi(room)` from the existing host `start` branch; call `fermiLeave(room, player)` alongside existing game-leave hooks after `room.players.splice` and before broadcasting. If the last human leaving already causes room deletion, the room is discarded and has no barrier to resolve. Do not add a timer tick: Fermi is untimed.

- [x] **Step 4: Enforce private-only and no-late-join rules**

Return an error for `{ type: 'fermi', listed: true }` during `create` and for host `{ type: 'visibility', listed: true }`; do not silently force a requested public room to private. Reject new-token joins after `room.phase` leaves `lobby` (the common join handler already does this for non-Songless types) while allowing a matching token to reconnect. Preserve existing token, reconnect-grace, host-recovery, and room-cleanup behavior.

- [x] **Step 5: Run the real-client integration test**

Run: `node --test server/fermi.integration.test.js`

Expected: PASS for server-validated race and co-op behavior through actual Socket.IO clients.

- [x] **Step 6: Commit the server integration**

```bash
git add server/index.js shared/catalog.mjs server/fermi.integration.test.js
git commit -m "feat(fermi): wire private multiplayer rooms"
```

## Task 7: Private-room client flow

**Files:**
- Modify: `client/src/games/Fermi.jsx`
- Modify: `client/src/games/fermi.css`
- Modify: `client/src/App.jsx`

**Consumes:**
- Task 6's `fermi` catalog entry and server snapshot shape.

**Interfaces:**
- Lobby selection sends `{ type: 'fermi-options', mode: 'competitive' | 'cooperative' }`.
- Guess submission sends `{ type: 'fermi-submit', matchId, roundIndex, guess }`.
- The host's continue button sends `{ type: 'fermi-next', matchId, roundIndex }`.

- [x] **Step 1: Add the host-controlled mode selector**

In the Fermi lobby, show competitive and co-op choices. Disable controls for non-hosts or disconnected clients. Disable start below 2 players or above 10 players. Describe the hidden-guess barrier, no timer, and the 12-question cap.

Update `App.jsx`'s room-layout game selection to render `<Fermi room={room} action={action} connected={connected} />` for `room.type === 'fermi'`, wrapped in `<Suspense fallback={<p role="status">Loading Fermi…</p>}>`. Keep the existing hub/back/leave and room-code UI unchanged.

- [x] **Step 2: Render the active room round**

Show the same prompt and unit for every participant. Permit one valid estimate from each eligible participant. After submission, show “Waiting for …” status without other guesses. Disable resubmission and show a clear reconnect/room error state.

Before reveal, use `room.game.participants` to show names plus submitted/waiting state, but never render hidden input values. After submit, preserve the draft locally only as the current player's input and disable it; if the socket reconnects, trust the server's `submittedByMe` flag and show the waiting state. Provide a local calculator and separate notes field in the room view as well; never send notes or calculator history to the server.

- [x] **Step 3: Render reveal, co-op contributions, elimination, and results**

After the server's reveal state, show estimates, answer, direction/factor, verdict, derivation, and source links. In co-op, show each contribution and the geometric-mean team estimate. Show eliminated players as observers; show standings and a final result after round 12. Keep “Next question” host-only.

- [x] **Step 4: Run lint and production build**

Run: `npm run lint`

Run: `npm run build`

Expected: PASS with the solo and room components loaded through their catalog routes.

- [x] **Step 5: Commit the multiplayer client**

```bash
git add client/src/games/Fermi.jsx client/src/games/fermi.css client/src/App.jsx
git commit -m "feat(fermi): add synchronized room interface"
```

## Task 8: Full verification and checkpoint update

**Files:**
- Modify: `IMPLEMENTATION_PROGRESS.md`
- Modify: `RESUME.md` narrowly after reviewing its current diff.
- Create: `docs/STAGE_11.md`

- [x] **Step 1: Run all applicable Fermi tests**

Run: `node --test server/fermi-rules.test.js server/fermi-questions.test.js server/fermi.test.js server/fermi.integration.test.js`

Run: `node --test client/src/games/fermi-run.test.js client/src/games/fermi-storage.test.js`

Expected: PASS. If a test fails, fix the cause and rerun the same command before proceeding.

- [x] **Step 2: Run repository verification**

Run: `npm test`

Run: `npm run lint`

Run: `npm run build`

Expected: lint and build exit successfully. The default-parallel full suite may surface Socket.IO polling/connection-refused failures; if so, rerun the entire server suite with `--test-concurrency=1`, and record both results without hiding the parallel failure. Do not change OpenFront or unrelated untracked files to make these commands pass.

- [x] **Step 3: Record gameplay coverage and limitations**

Browser gameplay checks are not a completion gate. Record only gameplay paths actually exercised, along with untested gameplay, physical-device, or hosted paths. Do not infer gameplay correctness from automated tests or build output.

- [x] **Step 4: Update progress and resume records**

Add a Stage 11 section to `IMPLEMENTATION_PROGRESS.md` and `docs/STAGE_11.md` with the exact question count, implemented modes, command results, gameplay paths actually exercised, and remaining untested physical/hosted checks. Inspect `git diff -- RESUME.md` first; edit only the Fermi checkpoint/next-action lines and preserve all unrelated concurrent content.

- [x] **Step 5: Review the final worktree and commit only Fermi-owned paths**

Run `git status --short` and `git diff --check`. Inspect every changed path. Do not use `git add -A`; stage only Fermi code, tests, and stage documentation. Do not stage a pre-existing or mixed `RESUME.md` change unless its diff is confirmed to contain only this stage's checkpoint update.

Do not stage `RESUME.md` if its diff contains pre-existing or unrelated edits. Commit the stage report and matrix separately:

```bash
git add IMPLEMENTATION_PROGRESS.md docs/STAGE_11.md
git commit -m "docs: record Fermi stage verification"
```
