export const coinDirections = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
export const coinTiming = { slide: 100, legacySlide: 250, catch: 180, spawn: [3000, 2500, 2000], chase: [500, 450, 400] }
export function coinNeighbor(puzzle, cell, direction) {
  const vector = coinDirections[direction]
  if (!vector) return null
  const x = cell % puzzle.size + vector[0], y = Math.floor(cell / puzzle.size) + vector[1]
  const next = y * puzzle.size + x
  return x < 0 || x >= puzzle.size || y < 0 || y >= puzzle.size || puzzle.walls.includes(next) ? null : next
}
export function coinSlidePath(puzzle, position, direction) {
  if (!Object.hasOwn(coinDirections, direction)) throw Error('Choose a cardinal direction.')
  const path = []
  for (let i = 0; i < puzzle.size; i++) {
    const next = coinNeighbor(puzzle, position, direction)
    if (next === null) break
    path.push(next); position = next
  }
  return path
}
export function nextCoinChaser(puzzle, from, target) {
  if (from === target) return from
  const queue = [from], first = new Map([[from, from]])
  for (let i = 0; i < queue.length; i++) {
    for (const direction of Object.keys(coinDirections)) {
      const next = coinNeighbor(puzzle, queue[i], direction)
      if (next === null || first.has(next)) continue
      first.set(next, queue[i] === from ? next : first.get(queue[i]))
      if (next === target) return first.get(next)
      queue.push(next)
    }
  }
  return from
}
export function initialCoinBoard(puzzle) {
  return { position: puzzle.start, remaining: [...puzzle.coins], chaser: null, spawnAt: null, nextChaseAt: null, resetAt: null, winAt: null, lastMoveAt: null }
}
export function createCoinInputBuffer() {
  const queued = []
  let inFlight = null, blockedRevision = null
  let snapshot = 0
  const listeners = new Set()
  function publish() {
    snapshot++
    for (const listener of listeners) listener()
  }
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot() { return `${snapshot}:${queued.length}:${Number(inFlight !== null)}:${Number(blockedRevision !== null)}` },
    enqueue(direction) {
      if (!Object.hasOwn(coinDirections, direction)) return false
      queued.push(direction)
      publish()
      return true
    },
    take(puzzle, board, revision) {
      let changed = false
      if (blockedRevision !== null) {
        if (revision === blockedRevision) return null
        blockedRevision = null
        changed = true
      }
      if (inFlight !== null) {
        if (changed) publish()
        return null
      }
      while (queued.length) {
        const direction = queued.shift()
        changed = true
        if (!coinSlidePath(puzzle, board.position, direction).length) continue
        inFlight = { direction, revision, stateRevision: null }
        publish()
        return { direction, revision }
      }
      if (changed) publish()
      return null
    },
    acknowledge(revision) {
      if (inFlight !== null) {
        if (revision === inFlight.revision) return false
        inFlight.stateRevision = revision
        if (inFlight.stateRevision === null) return false
        if (inFlight.accepted !== true) return false
        inFlight = null
        publish()
        return true
      }
      if (blockedRevision === null || revision === blockedRevision) return false
      blockedRevision = null
      publish()
      return true
    },
    confirm(revision) {
      if (inFlight === null || inFlight.revision !== revision) return false
      inFlight.accepted = true
      if (inFlight.stateRevision === null) return false
      inFlight = null
      publish()
      return true
    },
    reject(revision, waitForRevision = false, currentRevision = revision) {
      if (inFlight === null || inFlight.revision !== revision) return false
      queued.unshift(inFlight.direction)
      inFlight = null
      if (waitForRevision && currentRevision === revision) blockedRevision = revision
      publish()
      return true
    },
    clearQueue() {
      if (queued.length) {
        queued.length = 0
        publish()
      }
    },
    clear() {
      if (queued.length || inFlight !== null || blockedRevision !== null) {
        queued.length = 0
        inFlight = null
        blockedRevision = null
        publish()
      }
    },
    hasQueued() { return queued.length > 0 },
    isBusy() { return inFlight !== null || blockedRevision !== null || queued.length > 0 },
  }
}
export function coinInputDrainDue({ disabled, waiting, lastMoveAt, revisionChanged, movementTimeChanged, bufferReleased, hasQueued }) {
  return !disabled && !waiting && (
    (bufferReleased && hasQueued) ||
    (lastMoveAt !== null && (revisionChanged || movementTimeChanged))
  )
}
export function applyCoinSlide(puzzle, board, direction, now, level, { legacyTiming = false } = {}) {
  if (board.resetAt !== null || board.winAt !== null) throw Error('Wait for this stage to reset or advance.')
  const slideDuration = legacyTiming ? coinTiming.legacySlide : coinTiming.slide
  if (board.lastMoveAt !== null && now - board.lastMoveAt < slideDuration) throw Error('Let this slide finish first.')
  const path = coinSlidePath(puzzle, board.position, direction)
  if (!path.length) throw Error('There is a wall in that direction.')
  let collision = board.chaser !== null ? path.indexOf(board.chaser) : -1
  if (board.chaser === board.position) collision = 0
  const traversed = collision < 0 ? path : path.slice(0, collision + 1)
  const collected = new Set(traversed)
  const next = { ...board, position: traversed.at(-1), remaining: board.remaining.filter((c) => !collected.has(c)), lastMoveAt: now }
  if (legacyTiming) {
    if (next.spawnAt === null && next.chaser === null) next.spawnAt = now + coinTiming.spawn[level]
  } else if (next.chaser === null) {
    next.chaser = puzzle.start
    next.spawnAt = null
    next.nextChaseAt = now + coinTiming.chase[level]
  }
  if (!next.remaining.length) next.winAt = now + Math.max(300, traversed.length * 20 + 280)
  else if (collision >= 0) next.resetAt = now + Math.max(180, Math.round(slideDuration * (collision + 1) / path.length) + coinTiming.catch)
  return next
}
