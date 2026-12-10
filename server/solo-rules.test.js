import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSnakeState, mineBoard, neighbors, uncover, snakeStep } from '../shared/solo-rules.mjs'
test('mines have a safe first neighborhood, correct counts and flag-respecting flood fill', () => {
  const board = mineBoard(9, 10, 40, () => 0.4)
  assert.equal(board.filter((n) => n === -1).length, 10)
  for (const i of [40, ...neighbors(40, 9)]) assert.notEqual(board[i], -1)
  board.forEach((n, i) => {
    if (n !== -1) assert.equal(n, neighbors(i, 9).filter((j) => board[j] === -1).length)
  })
  assert.equal(board[40], 0)
  const open = uncover(board, [], [41], 40, 9)
  assert.ok(open.includes(40))
  assert.ok(!open.includes(41))
  assert.ok(open.every((i) => board[i] !== -1))
})
test('Snake starts with three fruits on unoccupied cells by default', () => {
  const state = createSnakeState(undefined, 20, () => 0)
  assert.equal(state.foodCount, 3)
  assert.deepEqual(state.foods, [
    [0, 0],
    [1, 0],
    [2, 0],
  ])
  assert.ok(state.foods.every((food) => !state.body.some(([x, y]) => x === food[0] && y === food[1])))
  const fiveFruit = createSnakeState(5, 20, () => 0)
  assert.equal(fiveFruit.foodCount, 5)
  assert.equal(fiveFruit.foods.length, 5)
})
test('eating one fruit removes it, scores, grows, and refills the three-fruit board without overlaps', () => {
  const state = {
    body: [
      [1, 1],
      [0, 1],
    ],
    foods: [
      [2, 1],
      [3, 3],
      [2, 3],
    ],
    foodCount: 3,
    score: 4,
    over: false,
  }
  const next = snakeStep(state, [1, 0], 4, () => 0)
  assert.deepEqual(next.body, [
    [2, 1],
    [1, 1],
    [0, 1],
  ])
  assert.equal(next.score, 5)
  assert.deepEqual(next.foods, [
    [3, 3],
    [2, 3],
    [0, 0],
  ])
  assert.equal(next.foodCount, 3)
  assert.ok(next.foods.every((food) => !next.body.some(([x, y]) => x === food[0] && y === food[1])))
})
test('single-fruit mode immediately replaces the eaten fruit', () => {
  const next = snakeStep(
    {
      body: [
        [1, 1],
        [0, 1],
      ],
      foods: [[2, 1]],
      foodCount: 1,
      score: 0,
      over: false,
    },
    [1, 0],
    4,
    () => 0,
  )
  assert.deepEqual(next.foods, [[0, 0]])
  assert.equal(next.score, 1)
  assert.equal(next.body.length, 3)
})
test('snake collision preserves food and score', () => {
  const state = {
    body: [
      [3, 1],
      [2, 1],
    ],
    foods: [
      [0, 0],
      [0, 1],
      [1, 0],
    ],
    foodCount: 3,
    score: 7,
    over: false,
  }
  const collided = snakeStep(state, [1, 0], 4)
  assert.equal(collided.over, true)
  assert.equal(collided.score, 7)
  assert.deepEqual(collided.foods, state.foods)
})
test('snake may move into its vacating tail', () => {
  const tailMove = snakeStep(
    {
      body: [
        [1, 1],
        [1, 2],
        [0, 2],
        [0, 1],
      ],
      foods: [[3, 3]],
      foodCount: 1,
      score: 0,
      over: false,
    },
    [-1, 0],
    4,
  )
  assert.equal(tailMove.over, false)
})
test('eating the final free tile wins even when the fruit target exceeds remaining space', () => {
  const body = [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
    [3, 1],
    [3, 2],
    [3, 3],
    [2, 3],
    [1, 3],
    [0, 3],
    [0, 2],
    [1, 2],
    [2, 2],
    [2, 1],
  ]
  const first = snakeStep(
    {
      body,
      foods: [[0, 1]],
      foodCount: 5,
      score: 13,
      over: false,
    },
    [0, 1],
    4,
    () => 0,
  )
  assert.equal(first.over, false)
  assert.deepEqual(first.foods, [[1, 1]])
  const final = snakeStep(first, [1, 0], 4, () => 0)
  assert.equal(final.score, 15)
  assert.equal(final.body.length, 16)
  assert.equal(final.over, true)
  assert.equal(final.won, true)
  assert.deepEqual(final.foods, [])
})
