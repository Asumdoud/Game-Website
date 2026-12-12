import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as bestTimes from './best-times.js'

const { displayBestTime, mergeRunRecords } = bestTimes

function withLocalStorage(entries, callback) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map(Object.entries(entries))
  const storage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null
    },
    setItem(key, value) {
      values.set(String(key), String(value))
    },
  }

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage,
  })

  try {
    callback(storage)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  }
}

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
    defaultTotal: 90_000,
    routeTotals: { default: 90_000 },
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

test('custom route totals stay separate from the default while puzzle bests are shared', () => {
  const current = { levels: {}, total: 90_000, defaultTotal: 90_000, routeTotals: { default: 90_000 } }
  const run = { puzzleIds: ['tier-two'], splits: [{ elapsed: 25_000 }], startedAt: 0, finishedAt: 25_000 }
  const next = mergeRunRecords(current, run, 'start-1-length-1')

  assert.equal(next.total, 25_000)
  assert.deepEqual(next.routeTotals, { default: 90_000, 'start-1-length-1': 25_000 })
  assert.equal(next.levels['tier-two'], 25_000)
})

test('route record keys use zero-based start stages and distinguish route settings', () => {
  assert.equal(typeof bestTimes.routeRecordKey, 'function')
  if (typeof bestTimes.routeRecordKey !== 'function') return

  assert.equal(bestTimes.routeRecordKey({ startStage: 0, routeLength: 3 }), 'default')
  assert.equal(bestTimes.routeRecordKey({ startStage: 0, routeLength: 3, boardSize: 6 }), 'default')
  assert.equal(bestTimes.routeRecordKey({ startStage: 1, routeLength: 3 }), 'start-1-length-3')
  assert.equal(bestTimes.routeRecordKey({ startStage: 0, routeLength: 1 }), 'start-0-length-1')
  assert.equal(bestTimes.routeRecordKey({ startStage: 2, routeLength: 1 }), 'start-2-length-1')
  assert.equal(bestTimes.routeRecordKey({ startStage: 0, routeLength: 2 }), 'start-0-length-2')
  assert.equal(bestTimes.routeRecordKey({ startStage: 0, routeLength: 3, boardSize: 7 }), 'start-0-length-3-board-7')
})

test('custom route reads do not fall back to the default total while default reads preserve legacy migration', () => {
  const recordsKey = 'afterhours-air-best-times-v1'
  const legacyKey = 'air-legacy-total'
  withLocalStorage({
    [recordsKey]: JSON.stringify({ levels: { shared: 12_000 }, total: 90_000 }),
    [legacyKey]: JSON.stringify(80_000),
  }, () => {
    const custom = bestTimes.readRouteBestTimes('air', legacyKey, 'start-1-length-1')
    const defaultRoute = bestTimes.readRouteBestTimes('air', legacyKey)

    assert.equal(custom.total, null)
    assert.deepEqual(custom.levels, { shared: 12_000 })
    assert.equal(defaultRoute.total, 90_000)
  })

  withLocalStorage({ [legacyKey]: JSON.stringify(80_000) }, () => {
    assert.equal(bestTimes.readRouteBestTimes('air', legacyKey).total, 80_000)
  })
})

test('custom route persistence keeps the default alias and legacy scalar unchanged', () => {
  const gameId = 'air'
  const recordsKey = 'afterhours-air-best-times-v1'
  const legacyKey = 'air-legacy-total'
  const routeKey = 'start-1-length-1'
  withLocalStorage({
    [recordsKey]: JSON.stringify({ levels: {}, total: 90_000, routeTotals: { default: 90_000 } }),
    [legacyKey]: JSON.stringify(90_000),
  }, (storage) => {
    const current = bestTimes.readRouteBestTimes(gameId, legacyKey, routeKey)
    const next = mergeRunRecords(current, {
      puzzleIds: ['tier-two'],
      splits: [{ elapsed: 25_000 }],
      startedAt: 0,
      finishedAt: 25_000,
    }, routeKey)

    assert.equal(next.total, 25_000)
    assert.equal(typeof bestTimes.persistRouteBestTimes, 'function')
    if (typeof bestTimes.persistRouteBestTimes !== 'function') return

    bestTimes.persistRouteBestTimes(gameId, legacyKey, next, routeKey)
    const saved = JSON.parse(storage.getItem(recordsKey))

    assert.equal(saved.total, 90_000)
    assert.equal(saved.routeTotals.default, 90_000)
    assert.equal(saved.routeTotals[routeKey], 25_000)
    assert.equal(saved.levels['tier-two'], 25_000)
    assert.equal(storage.getItem(legacyKey), JSON.stringify(90_000))
    assert.equal(bestTimes.readRouteBestTimes(gameId, legacyKey, routeKey).total, 25_000)
    assert.equal(bestTimes.readRouteBestTimes(gameId, legacyKey).levels['tier-two'], 25_000)
  })
})

test('stale route persistence preserves totals saved by another writer', () => {
  const gameId = 'air'
  const recordsKey = 'afterhours-air-best-times-v1'
  const legacyKey = 'air-legacy-total'
  const staleRoute = 'start-0-length-1'
  const otherRoute = 'start-1-length-1'
  withLocalStorage({
    [recordsKey]: JSON.stringify({
      levels: {},
      total: 90_000,
      routeTotals: { default: 90_000, [staleRoute]: 50_000 },
    }),
    [legacyKey]: JSON.stringify(90_000),
  }, (storage) => {
    const staleSnapshot = bestTimes.readRouteBestTimes(gameId, legacyKey, staleRoute)
    const otherSnapshot = bestTimes.readRouteBestTimes(gameId, legacyKey, otherRoute)
    const otherRun = mergeRunRecords(otherSnapshot, {
      puzzleIds: [],
      splits: [],
      startedAt: 0,
      finishedAt: 40_000,
    }, otherRoute)
    bestTimes.persistRouteBestTimes(gameId, legacyKey, otherRun, otherRoute)

    const staleRun = mergeRunRecords(staleSnapshot, {
      puzzleIds: [],
      splits: [],
      startedAt: 0,
      finishedAt: 45_000,
    }, staleRoute)
    bestTimes.persistRouteBestTimes(gameId, legacyKey, staleRun, staleRoute)

    const saved = JSON.parse(storage.getItem(recordsKey))
    assert.deepEqual(saved.routeTotals, {
      default: 90_000,
      [staleRoute]: 45_000,
      [otherRoute]: 40_000,
    })
    assert.equal(saved.total, 90_000)
    assert.equal(storage.getItem(legacyKey), JSON.stringify(90_000))
  })
})

test('stale route persistence merges current puzzle bests and keeps the fastest time for each puzzle', () => {
  const gameId = 'air'
  const recordsKey = 'afterhours-air-best-times-v1'
  const legacyKey = 'air-legacy-total'
  withLocalStorage({
    [recordsKey]: JSON.stringify({
      levels: { shared: 30_000, existing: 50_000 },
      total: 90_000,
      routeTotals: { default: 90_000 },
    }),
    [legacyKey]: JSON.stringify(90_000),
  }, (storage) => {
    const staleSnapshot = bestTimes.readRouteBestTimes(gameId, legacyKey)
    const otherTabSnapshot = bestTimes.readRouteBestTimes(gameId, legacyKey)
    const otherTabRun = mergeRunRecords(otherTabSnapshot, {
      puzzleIds: ['shared', 'other-tab'],
      splits: [{ elapsed: 12_000 }, { elapsed: 35_000 }],
      startedAt: 0,
      finishedAt: 40_000,
    })
    bestTimes.persistRouteBestTimes(gameId, legacyKey, otherTabRun)

    const staleTabRun = mergeRunRecords(staleSnapshot, {
      puzzleIds: ['shared', 'stale-tab'],
      splits: [{ elapsed: 15_000 }, { elapsed: 30_000 }],
      startedAt: 0,
      finishedAt: 45_000,
    })
    bestTimes.persistRouteBestTimes(gameId, legacyKey, staleTabRun)

    const saved = JSON.parse(storage.getItem(recordsKey))
    assert.deepEqual(saved.levels, {
      shared: 12_000,
      existing: 50_000,
      'other-tab': 23_000,
      'stale-tab': 15_000,
    })
    assert.equal(saved.total, 40_000)
    assert.equal(saved.routeTotals.default, 40_000)
    assert.equal(storage.getItem(legacyKey), JSON.stringify(40_000))
  })
})
