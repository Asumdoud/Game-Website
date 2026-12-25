import { moveTraffic, validateTrafficBoard } from '../../../shared/traffic-rules.mjs'

function copyBoard(board) {
  return [...board]
}

function transition(state, fromBoard, toBoard, carIndex, revision, now, durationMs, fromPosition) {
  return {
    id: state.nextId,
    revision,
    fromBoard: copyBoard(fromBoard),
    toBoard: copyBoard(toBoard),
    carIndex,
    fromPosition: fromPosition ?? fromBoard[carIndex],
    toPosition: toBoard[carIndex],
    durationMs,
    elapsedMs: 0,
    startedAt: state.paused ? null : now,
  }
}

function snap(state, board, revision, puzzleId) {
  return {
    ...state,
    board: copyBoard(board),
    revision,
    puzzleId,
    active: null,
    queue: [],
  }
}

export function createTrafficMotion(board, revision, puzzleId, paused = false) {
  return {
    board: copyBoard(board),
    revision,
    puzzleId,
    active: null,
    queue: [],
    nextId: 0,
    paused,
  }
}

export function canStartTrafficMove(state, revision, pendingRevision = null) {
  return !state.paused
    && !state.active
    && state.queue.length === 0
    && state.revision === revision
    && pendingRevision === null
}

export function shouldClearTrafficPending({ pendingRevision, revision, snapshotChanged = false, result } = {}) {
  if (pendingRevision === null || pendingRevision === undefined) return false
  if (revision > pendingRevision || snapshotChanged) return true
  if (result === false) return true
  if (!result?.error) return false
  return !result.uncertain && result.error !== 'The board has changed. Try your move again.'
}

export function interpolateTrafficPosition(from, to, progress) {
  const amount = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0))
  return from + (to - from) * amount
}

export function syncTrafficMotion(state, puzzle, board, revision, now, {
  durationMs = 320,
  fromPosition,
  paused = state.paused,
  snapToBoard = false,
} = {}) {
  if (revision < state.revision) return state
  let next = state
  if (paused !== next.paused) {
    next = paused ? pauseTrafficMotion(next, now) : resumeTrafficMotion(next, now)
  }
  if (snapToBoard) return snap(next, board, revision, puzzle.id)
  if (revision <= next.revision) return next
  if (puzzle.id !== next.puzzleId) return snap(next, board, revision, puzzle.id)
  if (!Array.isArray(board)) return { ...next, active: null, queue: [] }
  if (board.length !== next.board.length) return snap(next, board, revision, puzzle.id)

  const changed = []
  for (let index = 0; index < board.length; index++) {
    if (board[index] !== next.board[index]) changed.push(index)
  }
  if (changed.length === 0) return { ...next, board: copyBoard(board), revision }

  if (revision !== next.revision + 1 || changed.length !== 1) {
    return snap(next, board, revision, puzzle.id)
  }

  const carIndex = changed[0]
  const car = puzzle.cars[carIndex]
  let result
  try {
    validateTrafficBoard(puzzle, next.board)
    result = moveTraffic(puzzle, next.board, car.id, board[carIndex])
    if (!result.escaped) validateTrafficBoard(puzzle, board)
  } catch {
    return snap(next, board, revision, puzzle.id)
  }
  if (result.board.some((position, index) => position !== board[index])) {
    return snap(next, board, revision, puzzle.id)
  }

  const duration = Math.max(0, Number.isFinite(durationMs) ? durationMs : 0)
  if (duration === 0) {
    return {
      ...next,
      board: copyBoard(board),
      revision,
      active: null,
      queue: [],
      nextId: next.nextId + 1,
    }
  }

  const step = transition(next, next.board, board, carIndex, revision, now, duration, fromPosition)
  return {
    ...next,
    board: copyBoard(board),
    revision,
    active: next.active ? next.active : step,
    queue: next.active ? [...next.queue, step] : next.queue,
    nextId: next.nextId + 1,
  }
}

export function pauseTrafficMotion(state, now) {
  if (state.paused) return state
  if (!state.active || state.active.startedAt === null) return { ...state, paused: true }
  const elapsedMs = Math.min(
    state.active.durationMs,
    state.active.elapsedMs + Math.max(0, now - state.active.startedAt),
  )
  return {
    ...state,
    paused: true,
    active: { ...state.active, elapsedMs, startedAt: null },
  }
}

export function resumeTrafficMotion(state, now) {
  if (!state.paused) return state
  const active = state.active && state.active.elapsedMs < state.active.durationMs
    ? { ...state.active, startedAt: now }
    : state.active
  return { ...state, paused: false, active }
}

export function sampleTrafficMotion(state, now) {
  if (!state.active) return { positions: copyBoard(state.board), remainingMs: 0, progress: 1 }
  const active = state.active
  const elapsedMs = Math.min(
    active.durationMs,
    active.elapsedMs + (active.startedAt === null ? 0 : Math.max(0, now - active.startedAt)),
  )
  const progress = active.durationMs === 0 ? 1 : elapsedMs / active.durationMs
  const positions = copyBoard(active.toBoard)
  positions[active.carIndex] = interpolateTrafficPosition(active.fromPosition, active.toPosition, progress)
  return {
    positions,
    remainingMs: Math.max(0, active.durationMs - elapsedMs),
    progress,
  }
}

export function finishTrafficMotion(state, id, now) {
  if (!state.active || state.active.id !== id) return state
  const [nextStep, ...queue] = state.queue
  return {
    ...state,
    active: nextStep
      ? { ...nextStep, startedAt: state.paused ? null : now }
      : null,
    queue,
  }
}
