import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const eventIdPattern = /^[A-Za-z0-9._:-]{1,128}$/

const isObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const isCount = (value) => Number.isSafeInteger(value) && value >= 0

export function defaultPlayCountFile(
  sessionFile = process.env.CLUB_SESSION_FILE || resolve('.club-sessions.json'),
) {
  return join(dirname(resolve(sessionFile)), 'club-play-counts.json')
}

function writeAtomically(file, state) {
  const temporary = `${file}.${randomBytes(8).toString('hex')}.tmp`
  try {
    writeFileSync(temporary, JSON.stringify(state), { mode: 0o600, flag: 'wx' })
    renameSync(temporary, file)
  } catch (error) {
    try {
      unlinkSync(temporary)
    } catch {}
    throw error
  }
}

export function createPlayCountStore({ file = defaultPlayCountFile(), gameIds }) {
  if (
    !Array.isArray(gameIds) ||
    !gameIds.every((gameId) => typeof gameId === 'string' && gameId.length > 0 && !gameId.includes(':')) ||
    new Set(gameIds).size !== gameIds.length
  )
    throw new TypeError('gameIds must be unique non-empty IDs without colons')

  const knownGameIds = new Set(gameIds)
  let state

  function loadValidatedState() {
    if (state) return state

    let saved
    try {
      saved = JSON.parse(readFileSync(file, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') {
        state = {
          version: 1,
          counts: Object.fromEntries(gameIds.map((gameId) => [gameId, 0])),
          processed: {},
        }
        return state
      }
      throw error
    }

    if (
      !isObject(saved) ||
      saved.version !== 1 ||
      !isObject(saved.counts) ||
      !isObject(saved.processed)
    )
      throw new Error('Invalid play count file')

    const counts = Object.fromEntries(gameIds.map((gameId) => [gameId, 0]))
    for (const [gameId, count] of Object.entries(saved.counts)) {
      if (!knownGameIds.has(gameId) || !isCount(count))
        throw new Error('Invalid play count file')
      counts[gameId] = count
    }

    const processed = {}
    for (const [key, count] of Object.entries(saved.processed)) {
      const separator = key.indexOf(':')
      const gameId = key.slice(0, separator)
      const eventId = key.slice(separator + 1)
      if (
        separator < 1 ||
        !knownGameIds.has(gameId) ||
        !eventIdPattern.test(eventId) ||
        !Number.isSafeInteger(count) ||
        count < 1 ||
        count > counts[gameId]
      )
        throw new Error('Invalid play count file')
      processed[key] = count
    }

    state = { version: 1, counts, processed }
    return state
  }

  function getAll() {
    return { ...loadValidatedState().counts }
  }

  function record(gameId, eventId) {
    if (!knownGameIds.has(gameId))
      throw new Error(`Unknown game ID: ${String(gameId)}`)
    if (typeof eventId !== 'string' || !eventIdPattern.test(eventId))
      throw new Error('Invalid play event ID')

    const current = loadValidatedState()
    const key = `${gameId}:${eventId}`
    if (Object.hasOwn(current.processed, key))
      return { count: current.processed[key], duplicate: true }
    if (current.counts[gameId] === Number.MAX_SAFE_INTEGER)
      throw new RangeError('Play count exceeds the safe integer limit')

    const next = structuredClone(current)
    next.counts[gameId] += 1
    next.processed[key] = next.counts[gameId]
    writeAtomically(file, next)
    state = next
    return { count: next.counts[gameId], duplicate: false }
  }

  return { getAll, record }
}
