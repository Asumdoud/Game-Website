import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPlayCountStore, defaultPlayCountFile } from './play-counts.js'

function createTestStore(t, gameIds = ['snake', 'openfront']) {
  const directory = mkdtempSync(join(tmpdir(), 'play-counts-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const file = join(directory, 'counts.json')
  const store = createPlayCountStore({ file, gameIds })
  return { directory, file, gameIds, store }
}

test('default counter file is beside the resolved session file', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'play-counts-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  assert.equal(
    defaultPlayCountFile(join(directory, 'club-sessions.json')),
    join(directory, 'club-play-counts.json'),
  )
})

test('missing files initialize every known ID to zero', (t) => {
  const { store } = createTestStore(t)
  assert.deepEqual(store.getAll(), { snake: 0, openfront: 0 })
})

test('records runs once, returns the original duplicate result, and persists totals', (t) => {
  const { file, gameIds, store } = createTestStore(t)

  const first = store.record('snake', 'run-1')
  assert.deepEqual(first, { count: 1, duplicate: false })
  assert.deepEqual(store.record('snake', 'run-1'), { count: 1, duplicate: true })
  assert.equal(store.record('snake', 'run-2').count, 2)
  assert.deepEqual(store.record('snake', 'run-1'), { count: 1, duplicate: true })
  assert.equal(store.record('openfront', 'run-1').count, 1)
  const reloaded = createPlayCountStore({ file, gameIds })
  assert.deepEqual(reloaded.getAll(), {
    snake: 2,
    openfront: 1,
  })
  assert.deepEqual(reloaded.record('snake', 'run-1'), { count: 1, duplicate: true })
  assert.equal(reloaded.getAll().snake, 2)
})

test('repeated submissions for one key increment once', (t) => {
  const { store } = createTestStore(t)
  const results = Array.from({ length: 20 }, () => store.record('snake', 'shared-run'))
  assert.equal(store.getAll().snake, 1)
  assert.equal(results.filter(({ duplicate }) => !duplicate).length, 1)
})

test('new known cards are zero when reading an older valid counter file', (t) => {
  const { file } = createTestStore(t, ['snake'])
  const initial = createPlayCountStore({ file, gameIds: ['snake'] })
  initial.record('snake', 'run-1')
  const expanded = createPlayCountStore({ file, gameIds: ['snake', 'openfront', 'new-card'] })
  assert.deepEqual(expanded.getAll(), { snake: 1, openfront: 0, 'new-card': 0 })
})

test('unknown cards, malformed events, and malformed persisted data throw without changing the file', (t) => {
  const { file, store } = createTestStore(t)
  assert.throws(() => store.record('unknown-card', 'run-1'))
  assert.throws(() => store.record('snake', 'invalid event id'))
  assert.throws(() => store.record('snake', ''))
  assert.throws(() => store.record('snake', 'x'.repeat(129)))

  writeFileSync(file, '{broken')
  assert.throws(() => createPlayCountStore({ file, gameIds: ['snake', 'openfront'] }).getAll())
  assert.equal(readFileSync(file, 'utf8'), '{broken')
})

test('rejects a submitted event ID ending in a line terminator', (t) => {
  const { store } = createTestStore(t)
  assert.throws(() => store.record('snake', 'run-1\n'))
})

test('rejects a persisted processed key ending in a line terminator', (t) => {
  const { file } = createTestStore(t)
  const contents = JSON.stringify({
    version: 1,
    counts: { snake: 1 },
    processed: { 'snake:run-1\n': 1 },
  })
  writeFileSync(file, contents)

  assert.throws(
    () => createPlayCountStore({ file, gameIds: ['snake', 'openfront'] }).getAll(),
  )
  assert.equal(readFileSync(file, 'utf8'), contents)
})

test('malformed persisted versions, IDs, totals, and processed keys are rejected', (t) => {
  const { file } = createTestStore(t)
  const malformedStates = [
    { version: 2, counts: { snake: 1 }, processed: {} },
    { version: 1, counts: { unknown: 1 }, processed: {} },
    { version: 1, counts: { snake: -1 }, processed: {} },
    { version: 1, counts: { snake: Number.MAX_SAFE_INTEGER + 1 }, processed: {} },
    { version: 1, counts: { snake: 1 }, processed: { 'unknown:run-1': 1 } },
    { version: 1, counts: { snake: 1 }, processed: { 'snake:invalid event': 1 } },
    { version: 1, counts: { snake: 1 }, processed: { 'snake:run-2': 2 } },
  ]

  for (const state of malformedStates) {
    const contents = JSON.stringify(state)
    writeFileSync(file, contents)
    assert.throws(
      () => createPlayCountStore({ file, gameIds: ['snake', 'openfront'] }).getAll(),
    )
    assert.equal(readFileSync(file, 'utf8'), contents)
  }
})

test('event IDs may contain later colons and are retained as processed keys', (t) => {
  const { file, gameIds, store } = createTestStore(t)
  assert.deepEqual(store.record('snake', 'room:run-1'), { count: 1, duplicate: false })
  assert.deepEqual(store.record('snake', 'room:run-1'), { count: 1, duplicate: true })
  assert.deepEqual(createPlayCountStore({ file, gameIds }).getAll(), {
    snake: 1,
    openfront: 0,
  })
})

test('failed writes do not mutate in-memory totals', (t) => {
  const { directory, gameIds } = createTestStore(t)
  const blocked = join(directory, 'missing-parent', 'counts.json')
  const unavailable = createPlayCountStore({ file: blocked, gameIds })
  assert.throws(() => unavailable.record('snake', 'run-1'))
  assert.deepEqual(unavailable.getAll(), { snake: 0, openfront: 0 })
})
