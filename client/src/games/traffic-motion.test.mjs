import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createTrafficMotion,
  canStartTrafficMove,
  finishTrafficMotion,
  interpolateTrafficPosition,
  pauseTrafficMotion,
  resumeTrafficMotion,
  sampleTrafficMotion,
  shouldClearTrafficPending,
  syncTrafficMotion,
} from './traffic-motion.mjs'

const puzzle = {
  id: 'motion-fixture',
  size: 6,
  blocks: [16],
  cars: [
    { id: 'R', axis: 'h', lane: 2, pos: 0, length: 2 },
    { id: 'A', axis: 'v', lane: 3, pos: 0, length: 2 },
  ],
}
const initial = [0, 0]

test('vehicle interpolation returns fractional positions and clamps at both endpoints', () => {
  assert.equal(interpolateTrafficPosition(2, 6, 0.25), 3)
  assert.equal(interpolateTrafficPosition(6, 2, 0.75), 3)
  assert.equal(interpolateTrafficPosition(1, 4, -1), 1)
  assert.equal(interpolateTrafficPosition(1, 4, 2), 4)
})

test('legal discrete moves are queued in revision order without using an intermediate visual position', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100, { durationMs: 320 })
  const firstId = motion.active.id
  motion = syncTrafficMotion(motion, puzzle, [2, 0], 2, 150, { durationMs: 320 })

  assert.deepEqual(motion.board, [2, 0])
  assert.equal(motion.active.fromPosition, 0)
  assert.equal(motion.active.toPosition, 1)
  assert.equal(motion.queue.length, 1)
  assert.deepEqual(sampleTrafficMotion(motion, 180).positions, [0.25, 0])

  motion = finishTrafficMotion(motion, firstId, 420)
  assert.equal(motion.active.fromPosition, 1)
  assert.equal(motion.active.toPosition, 2)
  assert.deepEqual(sampleTrafficMotion(motion, 500).positions, [1.25, 0])
})

test('a dragged vehicle settles from its fractional pointer position to an integer authoritative cell', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100, { durationMs: 320, fromPosition: 0.75 })
  assert.deepEqual(motion.board, [1, 0])
  assert.deepEqual(sampleTrafficMotion(motion, 100).positions, [0.75, 0])
  assert.deepEqual(sampleTrafficMotion(motion, 260).positions, [0.875, 0])
})

test('pausing a slide freezes its interpolation and resumes with only its remaining duration', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100, { durationMs: 320 })
  motion = pauseTrafficMotion(motion, 180)

  assert.equal(motion.paused, true)
  assert.deepEqual(sampleTrafficMotion(motion, 800).positions, [0.25, 0])
  assert.equal(sampleTrafficMotion(motion, 800).remainingMs, 240)

  motion = resumeTrafficMotion(motion, 1000)
  assert.deepEqual(sampleTrafficMotion(motion, 1120).positions, [0.625, 0])
  assert.equal(sampleTrafficMotion(motion, 1120).remainingMs, 120)
})

test('authoritative pause and resume revisions preserve an in-flight slide', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100, { durationMs: 320 })
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 2, 180, { paused: true })
  assert.equal(motion.paused, true)
  assert.deepEqual(sampleTrafficMotion(motion, 800).positions, [0.25, 0])

  motion = syncTrafficMotion(motion, puzzle, [1, 0], 3, 1000, { paused: false })
  assert.deepEqual(sampleTrafficMotion(motion, 1120).positions, [0.625, 0])
})

test('a backgrounded room view snaps to the latest board instead of replaying hidden moves', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100, { durationMs: 320 })
  motion = pauseTrafficMotion(motion, 150)
  motion = syncTrafficMotion(motion, puzzle, [1, 1], 2, 200)
  motion = syncTrafficMotion(motion, puzzle, [0, 1], 3, 250)
  assert.equal(motion.queue.length, 2)

  motion = syncTrafficMotion(motion, puzzle, [0, 1], 3, 1000, {
    paused: false,
    snapToBoard: true,
  })
  assert.equal(motion.active, null)
  assert.deepEqual(motion.queue, [])
  assert.deepEqual(sampleTrafficMotion(motion, 1000).positions, [0, 1])
})

test('stale snapshots cannot rewind the authoritative board or unpause a newer transition', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100, { durationMs: 320 })
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 2, 150, { paused: true })
  motion = syncTrafficMotion(motion, puzzle, initial, 1, 200, { paused: false })

  assert.equal(motion.revision, 2)
  assert.equal(motion.paused, true)
  assert.deepEqual(motion.board, [1, 0])
})

test('a revision gap or illegal board change snaps instead of animating a stale or blocked path', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100, { durationMs: 320 })
  motion = syncTrafficMotion(motion, puzzle, [2, 0], 3, 150, { durationMs: 320 })
  assert.equal(motion.active, null)
  assert.deepEqual(motion.board, [2, 0])

  motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [3, 0], 1, 100, { durationMs: 320 })
  assert.equal(motion.active, null)
  assert.deepEqual(motion.board, [3, 0])
})

test('reduced-motion transitions apply the legal board immediately', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  motion = syncTrafficMotion(motion, puzzle, [2, 0], 1, 100, { durationMs: 0 })
  assert.deepEqual(motion.board, [2, 0])
  assert.equal(motion.active, null)
  assert.deepEqual(motion.queue, [])
})

test('input stays locked during an animation, pending server action, pause, or stale revision', () => {
  let motion = createTrafficMotion(initial, 0, puzzle.id)
  assert.equal(canStartTrafficMove(motion, 0), true)
  assert.equal(canStartTrafficMove(motion, 0, 0), false)
  assert.equal(canStartTrafficMove(motion, 1), false)

  motion = syncTrafficMotion(motion, puzzle, [1, 0], 1, 100)
  assert.equal(canStartTrafficMove(motion, 1), false)
  motion = pauseTrafficMotion(motion, 150)
  assert.equal(canStartTrafficMove(motion, 1), false)
})

test('uncertain and stale move acknowledgements stay locked until a fresh snapshot arrives', () => {
  const pendingRevision = 4
  const staleError = { error: 'The board has changed. Try your move again.' }
  const timeout = { error: 'The action was not acknowledged.', uncertain: true }

  assert.equal(shouldClearTrafficPending({ pendingRevision, revision: 4, result: staleError }), false)
  assert.equal(shouldClearTrafficPending({ pendingRevision, revision: 4, result: timeout }), false)
  assert.equal(shouldClearTrafficPending({ pendingRevision, revision: 4 }), false)
  assert.equal(shouldClearTrafficPending({ pendingRevision, revision: 4, snapshotChanged: true }), true)
  assert.equal(shouldClearTrafficPending({ pendingRevision, revision: 5 }), true)
  assert.equal(shouldClearTrafficPending({
    pendingRevision,
    revision: 4,
    result: { error: 'This move is blocked.' },
  }), true)
})
