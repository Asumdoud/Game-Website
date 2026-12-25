import { test } from 'node:test'
import assert from 'node:assert/strict'
import { displayBestTime, mergeRunRecords } from './best-times.js'

test('route best times start as N/A and retain the fastest completed stage and route', () => {
  assert.equal(displayBestTime(null), 'N/A')
  assert.equal(displayBestTime(12_000), '0:12.00')

  const current = { levels: { first: 12_000, second: 15_000 }, total: 90_000 }
  const next = mergeRunRecords(current, {
    puzzleIds: ['first', 'second', 'third'],
    splits: [{ elapsed: 10_000 }, { elapsed: 25_000 }, { elapsed: 30_000 }],
    startedAt: 0,
    finishedAt: 90_000,
  })

  assert.deepEqual(next, {
    levels: { first: 10_000, second: 15_000, third: 5_000 },
    total: 90_000,
  })
  assert.notEqual(next, current)
})

test('unfinished routes do not write a total record and ties do not replace records', () => {
  const current = { levels: { first: 10_000 }, total: 50_000 }
  const next = mergeRunRecords(current, {
    puzzleIds: ['first'],
    splits: [{ elapsed: 10_000 }],
    startedAt: 0,
    finishedAt: null,
  })
  assert.equal(next, current)
})

test('route best time excludes the cumulative duration of explicit pauses', () => {
  const next = mergeRunRecords({ levels: {}, total: null }, {
    puzzleIds: ['first'],
    splits: [{ elapsed: 600 }],
    startedAt: 100,
    finishedAt: 1000,
    pausedAt: null,
    pausedMs: 300,
  })
  assert.equal(next.total, 600)
})
