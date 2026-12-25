const directions = new Set(['up', 'right', 'down', 'left'])
const keys = {
  ArrowUp: 'up',
  ArrowRight: 'right',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  w: 'up',
  d: 'right',
  s: 'down',
  a: 'left',
}

export function createAirInputQueue() {
  const pending = []
  let inFlight = false
  let inFlightDirection = null

  return {
    enqueue(direction) {
      if (directions.has(direction)) pending.push(direction)
    },
    next(legalDirections) {
      if (inFlight) return null
      const legal = new Set(legalDirections)
      while (pending.length) {
        const direction = pending.shift()
        if (legal.has(direction)) {
          inFlight = true
          inFlightDirection = direction
          return direction
        }
      }
      return null
    },
    complete({ retry = false } = {}) {
      if (retry && inFlightDirection) pending.unshift(inFlightDirection)
      inFlight = false
      inFlightDirection = null
    },
    clear() {
      pending.length = 0
      inFlight = false
      inFlightDirection = null
    },
    clearIfRunReset(previousRun, nextRun) {
      if (!previousRun || !nextRun || nextRun.revision <= previousRun.revision || nextRun.stage !== previousRun.stage) return false
      if (!Number.isInteger(previousRun.resetCount) || !Number.isInteger(nextRun.resetCount) || nextRun.resetCount <= previousRun.resetCount) return false
      this.clear()
      return true
    },
  }
}

export function enqueueAirDirection(queue, direction, disabled = false) {
  if (disabled || !directions.has(direction)) return false
  queue.enqueue(direction)
  return true
}

export function enqueueAirKey(queue, key, repeated = false, disabled = false) {
  const direction = Object.hasOwn(keys, key) ? keys[key] : undefined
  if (repeated || !direction) return false
  return enqueueAirDirection(queue, direction, disabled)
}

export function sendAirRoomAction(action, data, { revision, matchId, onRejected } = {}) {
  return action({ ...data, revision, matchId }, (result) => {
    if (result?.error && !result.uncertain) onRejected?.(result)
  })
}

export function clearRejectedAirMove(result, submittedMove, pendingMove, clearInput) {
  if (result?.error && !result.uncertain && submittedMove === pendingMove) clearInput?.()
}
