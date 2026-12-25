import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { routeElapsed, routeTime } from '../../../shared/staged-run.mjs'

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

export function readRouteBestTimes(gameId, legacyKey) {
  const saved = readJson(recordsKey(gameId))
  const levels = {}
  if (saved?.levels && typeof saved.levels === 'object' && !Array.isArray(saved.levels)) {
    for (const [levelId, time] of Object.entries(saved.levels)) {
      const value = validTime(time)
      if (value !== null) levels[levelId] = value
    }
  }
  const legacy = legacyKey ? validTime(readJson(legacyKey)) : null
  return { levels, total: validTime(saved?.total) ?? legacy }
}

export function mergeRunRecords(records, run) {
  const levels = { ...records.levels }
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

  let total = records.total
  if (run.finishedAt !== null) {
    const finished = validTime(run.finishedAt), started = validTime(run.startedAt)
    if (finished !== null && started !== null && finished >= started) {
      const elapsed = routeElapsed(run)
      if (total === null || elapsed < total) {
        total = elapsed
        changed = true
      }
    }
  }
  return changed ? { levels, total } : records
}

export function useRouteBestTimes(gameId, run, legacyKey) {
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
  const getSnapshot = useCallback(() => JSON.stringify(readRouteBestTimes(gameId, legacyKey)), [gameId, legacyKey])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const records = JSON.parse(snapshot)

  useEffect(() => {
    const next = mergeRunRecords(records, run)
    if (next === records) return
    try {
      localStorage.setItem(recordsKey(gameId), JSON.stringify(next))
      if (legacyKey && next.total !== null) localStorage.setItem(legacyKey, JSON.stringify(next.total))
      window.dispatchEvent(new Event(changedEvent))
    } catch {
      // Best times are optional when device storage is unavailable.
    }
  }, [gameId, legacyKey, records, run])

  return records
}

export function displayBestTime(value) {
  return validTime(value) === null ? 'N/A' : routeTime(value)
}
