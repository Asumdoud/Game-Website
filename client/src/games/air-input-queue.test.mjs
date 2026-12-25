import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialAirBoard, legalAirDirections, slideAir } from '../../../shared/air-rules.mjs'
import * as airInputQueue from './air-input-queue.mjs'

const { createAirInputQueue, enqueueAirKey } = airInputQueue

test('buffers quick repeated key presses and ignores only native key-repeat events', () => {
  const queue = createAirInputQueue()

  assert.equal(enqueueAirKey(queue, 'ArrowRight'), true)
  assert.equal(enqueueAirKey(queue, 'ArrowRight'), true)
  assert.equal(enqueueAirKey(queue, 'ArrowDown', true), false)
  assert.equal(enqueueAirKey(queue, 'Enter'), false)

  assert.equal(queue.next(['right']), 'right')
  assert.equal(queue.next(['right']), null)
  queue.complete()
  assert.equal(queue.next(['right']), 'right')
  queue.complete()
  assert.equal(queue.next(['right']), null)
})

test('revalidates buffered moves at corners and never sends a wall collision', () => {
  const puzzle = { size: 4, start: 0, keys: [], exit: 15, walls: [4, 8, 12] }
  const queue = createAirInputQueue()
  let board = initialAirBoard(puzzle)

  queue.enqueue('down')
  queue.enqueue('right')
  queue.enqueue('right')
  queue.enqueue('down')

  const firstDirection = queue.next(legalAirDirections(puzzle, board))
  assert.equal(firstDirection, 'right')
  const firstMove = slideAir(puzzle, board, firstDirection)
  assert.deepEqual(firstMove.path, [1, 2, 3])
  board = firstMove.board
  assert.equal(queue.next(legalAirDirections(puzzle, board)), null)

  queue.complete()
  const turnDirection = queue.next(legalAirDirections(puzzle, board))
  assert.equal(turnDirection, 'down')
  const turn = slideAir(puzzle, board, turnDirection)
  assert.deepEqual(turn.path, [7, 11, 15])
  assert.ok(turn.path.every((square) => !puzzle.walls.includes(square)))
  assert.equal(turn.escaped, true)
})

test('clearing a pending sequence allows fresh input without replaying stale moves', () => {
  const queue = createAirInputQueue()

  queue.enqueue('right')
  assert.equal(queue.next(['right']), 'right')
  queue.enqueue('down')
  queue.clear()
  assert.equal(queue.next(['down']), null)

  queue.enqueue('down')
  assert.equal(queue.next(['down']), 'down')
})

test('retries an in-flight direction after a competing room move changes its revision', () => {
  const queue = createAirInputQueue()

  queue.enqueue('right')
  assert.equal(queue.next(['right']), 'right')
  queue.complete({ retry: true })
  assert.equal(queue.next(['right']), 'right')
  queue.complete()
})

test('keyboard aliases preserve the existing arrow and WASD controls', () => {
  const queue = createAirInputQueue()
  for (const [key, expected] of [
    ['ArrowUp', 'up'],
    ['ArrowRight', 'right'],
    ['ArrowDown', 'down'],
    ['ArrowLeft', 'left'],
    ['w', 'up'],
    ['d', 'right'],
    ['s', 'down'],
    ['a', 'left'],
  ]) {
    assert.equal(enqueueAirKey(queue, key), true)
    assert.equal(queue.next([expected]), expected)
    queue.complete()
  }
  assert.equal(enqueueAirKey(queue, '__proto__'), false)
})

test('discards keyboard input while the room is disconnected', () => {
  const queue = createAirInputQueue()

  assert.equal(enqueueAirKey(queue, 'ArrowRight', false, true), false)
  assert.equal(queue.next(['right']), null)
})

test('clears queued input when an authoritative run update includes a reset', () => {
  const queue = createAirInputQueue()
  queue.enqueue('right')
  assert.equal(queue.next(['right']), 'right')
  queue.enqueue('down')

  assert.equal(queue.clearIfRunReset(
    { revision: 8, stage: 0, moves: 4, stageMoves: 2, resetCount: 0 },
    { revision: 10, stage: 0, moves: 5, stageMoves: 0, resetCount: 1 }), true)
  assert.equal(queue.next(['down']), null)

  queue.enqueue('left')
  assert.equal(queue.clearIfRunReset(
    { revision: 10, stage: 0, moves: 5, stageMoves: 0, resetCount: 1 },
    { revision: 11, stage: 0, moves: 6, stageMoves: 1, resetCount: 1 }), false)
  assert.equal(queue.next(['left']), 'left')
})

test('detects a reset followed by a move when revision updates were skipped', () => {
  const queue = createAirInputQueue()
  queue.enqueue('right')
  assert.equal(queue.next(['right']), 'right')
  queue.enqueue('down')

  assert.equal(queue.clearIfRunReset(
    { revision: 0, stage: 0, moves: 0, stageMoves: 0, resetCount: 0 },
    { revision: 2, stage: 0, moves: 1, stageMoves: 1, resetCount: 1 }), true)
  assert.equal(queue.next(['down']), null)
})

test('discards a swipe direction that ends while disconnected', () => {
  const queue = createAirInputQueue()
  const enqueueDirection = airInputQueue.enqueueAirDirection

  assert.equal(typeof enqueueDirection, 'function')
  assert.equal(enqueueDirection(queue, 'right', true), false)
  assert.equal(queue.next(['right']), null)
})

test('reports definitive room-action rejections but keeps uncertain acknowledgements pending', () => {
  assert.equal(typeof airInputQueue.sendAirRoomAction, 'function')

  const acknowledgements = []
  const sent = []
  const rejected = []
  const onRejected = (result) => rejected.push(result)

  airInputQueue.sendAirRoomAction(
    (data, callback) => {
      sent.push(data)
      acknowledgements.push(callback)
    },
    { type: 'air-move', direction: 'right' },
    { revision: 7, matchId: 'match-1', onRejected },
  )

  assert.deepEqual(sent[0], { type: 'air-move', direction: 'right', revision: 7, matchId: 'match-1' })
  acknowledgements[0]({ error: 'Slow down for a moment.' })
  assert.deepEqual(rejected, [{ error: 'Slow down for a moment.' }])

  airInputQueue.sendAirRoomAction(
    (data, callback) => {
      sent.push(data)
      acknowledgements.push(callback)
    },
    { type: 'air-move', direction: 'up' },
    { revision: 8, matchId: 'match-1', onRejected },
  )
  assert.deepEqual(sent[1], { type: 'air-move', direction: 'up', revision: 8, matchId: 'match-1' })
  acknowledgements[1]({ error: 'The action was not acknowledged.', uncertain: true })
  assert.deepEqual(rejected, [{ error: 'Slow down for a moment.' }])
})

test('a stale rejection cannot clear a newer pending move', () => {
  assert.equal(typeof airInputQueue.clearRejectedAirMove, 'function')

  const submittedMove = { revision: 7 }
  const newerMove = { revision: 8 }
  let clears = 0
  const clearInput = () => { clears += 1 }

  airInputQueue.clearRejectedAirMove({ error: 'Move was stale.' }, submittedMove, newerMove, clearInput)
  assert.equal(clears, 0)

  airInputQueue.clearRejectedAirMove({ error: 'Move was stale.' }, newerMove, newerMove, clearInput)
  assert.equal(clears, 1)

  airInputQueue.clearRejectedAirMove({ error: 'Timed out.', uncertain: true }, newerMove, newerMove, clearInput)
  assert.equal(clears, 1)
})
