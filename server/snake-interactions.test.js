import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSnakeState, stepSnakeInput } from '../shared/snake-rules.mjs'
import { snakeBoardClickAction } from '../client/src/games/snake-interactions.mjs'

const ready = { running: false, tick: 0, over: false, incomplete: false }
const board = {
  contains(target) {
    return target === this || target.parentElement === this
  },
}
const click = (target) => ({ target })
const boardChild = { parentElement: board }
const control = { contains: (target) => target === control }
const controlChild = { parentElement: control }

test('clicking inside a fresh Snake board starts it', () => {
  assert.equal(snakeBoardClickAction(click(boardChild), board, ready), 'start')
})

test('starting from the board does not queue a first-turn direction', () => {
  const initial = createSnakeState({ foodCount: 1, random: () => 0 })

  assert.equal(snakeBoardClickAction(click(boardChild), board, ready), 'start')
  const firstStep = stepSnakeInput(initial, null, () => 0)

  assert.deepEqual(firstStep.direction, [1, 0])
  assert.deepEqual(firstStep.body[0], [initial.body[0][0] + 1, initial.body[0][1]])
})

test('clicks on controls outside the board do not start Snake', () => {
  assert.equal(snakeBoardClickAction(click(controlChild), board, ready), null)
})

test('board clicks do not start or steer an already running game', () => {
  assert.equal(
    snakeBoardClickAction(click(boardChild), board, { ...ready, running: true }),
    null,
  )
})

test('board clicks do not resume paused, over, or incomplete games', () => {
  for (const state of [
    { ...ready, tick: 1 },
    { ...ready, over: true },
    { ...ready, incomplete: true },
  ]) {
    assert.equal(snakeBoardClickAction(click(boardChild), board, state), null)
  }
})

test('active-game direction input still changes the next heading', () => {
  const initial = createSnakeState({ foodCount: 1, random: () => 0 })
  const next = stepSnakeInput(initial, [0, -1], () => 0)

  assert.deepEqual(next.direction, [0, -1])
  assert.deepEqual(next.body[0], [initial.body[0][0], initial.body[0][1] - 1])
})
