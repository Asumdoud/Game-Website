import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { routeTime } from '../../../shared/staged-run.mjs'

const changedEvent = 'afterhours-best-times-changed'

function validTime(value) {
  return Number.isFinite(value) && value >= 0 ? value : null
}

function readJson(key) {
  try {
    const value = localStorage.getItem(key)
    return value === null ? null : JSON.parse(value)
  } catch {
    return null
  }
}

function recordsKey(gameId) {
  return `afterhours-${gameId}-best-times-v1`
}

export function routeRecordKey({ startStage = 0, routeLength = 3, boardSize } = {}) {
  if (startStage === 0 && routeLength === 3 && (boardSize === undefined || boardSize === 6)) return 'default'
  const settings = [`start-${startStage}`, `length-${routeLength}`]
  if (boardSize !== undefined) settings.push(`board-${boardSize}`)
  return settings.join('-')
}

export function readRouteBestTimes(gameId, legacyKey, routeKey = 'default') {
  const saved = readJson(recordsKey(gameId))
  const levels = {}
  if (saved?.levels && typeof saved.levels === 'object' && !Array.isArray(saved.levels)) {
    for (const [levelId, time] of Object.entries(saved.levels)) {
      const value = validTime(time)
      if (value !== null) levels[levelId] = value
    }
  }

  const routeTotals = {}
  if (saved?.routeTotals && typeof saved.routeTotals === 'object' && !Array.isArray(saved.routeTotals)) {
    for (const [key, time] of Object.entries(saved.routeTotals)) {
      const value = validTime(time)
      if (value !== null) routeTotals[key] = value
    }
  }
  const savedDefault = validTime(routeTotals.default)
    ?? validTime(saved?.defaultTotal)
    ?? (routeKey === 'default' ? validTime(saved?.total) : null)
  const legacy = routeKey === 'default' && legacyKey ? validTime(readJson(legacyKey)) : null
  const defaultTotal = savedDefault ?? legacy
  if (defaultTotal !== null) routeTotals.default = defaultTotal

  return {
    levels,
    total: routeKey === 'default' ? defaultTotal : validTime(routeTotals[routeKey]),
    defaultTotal,
    routeTotals,
  }
}

export function mergeRunRecords(records, run, routeKey = 'default') {
  const levels = { ...records.levels }
  const routeTotals = { ...records.routeTotals }
  let defaultTotal = validTime(routeTotals.default)
    ?? validTime(records.defaultTotal)
    ?? (routeKey === 'default' ? validTime(records.total) : null)
  if (defaultTotal !== null) routeTotals.default = defaultTotal

  let total = routeKey === 'default' ? defaultTotal : validTime(routeTotals[routeKey])
  let changed = false
  let previousElapsed = 0
  const splits = Array.isArray(run.splits) ? run.splits : []
  for (let index = 0; index < splits.length && index < run.puzzleIds.length; index++) {
    const split = splits[index]
    const elapsed = validTime(split.elapsed)
    if (elapsed === null || elapsed < previousElapsed) continue
    const stageTime = elapsed - previousElapsed
    const puzzleId = run.puzzleIds[index]
    if (validTime(levels[puzzleId]) === null || stageTime < levels[puzzleId]) {
      levels[puzzleId] = stageTime
      changed = true
    }
    previousElapsed = elapsed
  }

  if (run.finishedAt !== null) {
    const finished = validTime(run.finishedAt), started = validTime(run.startedAt)
    if (finished !== null && started !== null && finished >= started) {
      const elapsed = finished - started
      if (total === null || elapsed < total) {
        total = elapsed
        routeTotals[routeKey] = elapsed
        if (routeKey === 'default') defaultTotal = elapsed
        changed = true
      }
    }
  }

  return changed ? { levels, total, defaultTotal, routeTotals } : records
}

function mergeRouteTotals(...sources) {
  const routeTotals = {}
  for (const source of sources) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue
    for (const [key, time] of Object.entries(source)) {
      const value = validTime(time)
      if (value !== null && (routeTotals[key] === undefined || value < routeTotals[key])) {
        routeTotals[key] = value
      }
    }
  }
  return routeTotals
}

function mergeLevelTimes(...sources) {
  const levels = {}
  for (const source of sources) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue
    for (const [levelId, time] of Object.entries(source)) {
      const value = validTime(time)
      if (value !== null && (levels[levelId] === undefined || value < levels[levelId])) {
        levels[levelId] = value
      }
    }
  }
  return levels
}

export function persistRouteBestTimes(gameId, legacyKey, records, routeKey = 'default') {
  const key = recordsKey(gameId)
  const previouslySaved = readJson(key)
  const levels = mergeLevelTimes(previouslySaved?.levels, records.levels)
  const routeTotals = mergeRouteTotals(previouslySaved?.routeTotals, records.routeTotals)
  let defaultTotal = validTime(routeTotals.default)
  for (const candidate of [previouslySaved?.total, records.defaultTotal, routeKey === 'default' ? records.total : null]) {
    const value = validTime(candidate)
    if (value !== null && (defaultTotal === null || value < defaultTotal)) defaultTotal = value
  }
  if (defaultTotal !== null) routeTotals.default = defaultTotal

  localStorage.setItem(key, JSON.stringify({ levels, total: defaultTotal, routeTotals }))
  if (routeKey === 'default' && legacyKey && defaultTotal !== null) {
    localStorage.setItem(legacyKey, JSON.stringify(defaultTotal))
  }
}

export function useRouteBestTimes(gameId, run, legacyKey, routeKey = 'default') {
  const subscribe = useCallback((callback) => {
    const key = recordsKey(gameId)
    const onStorage = (event) => {
      if (!event.key || event.key === key || event.key === legacyKey) callback()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(changedEvent, callback)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(changedEvent, callback)
    }
  }, [gameId, legacyKey])
  const getSnapshot = useCallback(
    () => JSON.stringify(readRouteBestTimes(gameId, legacyKey, routeKey)),
    [gameId, legacyKey, routeKey],
  )
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const records = JSON.parse(snapshot)

  useEffect(() => {
    const next = mergeRunRecords(records, run, routeKey)
    if (next === records) return
    try {
      persistRouteBestTimes(gameId, legacyKey, next, routeKey)
      window.dispatchEvent(new Event(changedEvent))
    } catch {
      // Best times are optional when device storage is unavailable.
    }
  }, [gameId, legacyKey, records, routeKey, run])

  return records
}

export function displayBestTime(value) {
  return validTime(value) === null ? 'N/A' : routeTime(value)
}
