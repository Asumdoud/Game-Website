import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mineBoard, neighbors, uncover, snakeStep } from '../shared/solo-rules.mjs'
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
test('snake grows on food, preserves score on collisions, and may move into its vacating tail', () => {
  const s = {
    body: [
      [1, 1],
      [0, 1],
    ],
    food: [2, 1],
    score: 0,
    over: false,
  }
  const eat = snakeStep(s, [1, 0], 4, () => 0)
  assert.equal(eat.score, 1)
  assert.equal(eat.body.length, 3)
  assert.ok(!eat.body.some((p) => p[0] === eat.food[0] && p[1] === eat.food[1]))
  assert.equal(
    snakeStep(
      {
        ...s,
        body: [
          [3, 1],
          [2, 1],
        ],
      },
      [1, 0],
      4,
    ).over,
    true,
  )
  assert.equal(
    snakeStep(
      {
        ...s,
        body: [
          [1, 1],
          [1, 2],
          [0, 2],
          [0, 1],
        ],
        food: [3, 3],
      },
      [-1, 0],
      4,
    ).over,
    false,
  )
  assert.equal(
    snakeStep(
      {
        ...s,
        body: [
          [1, 1],
          [1, 2],
          [2, 2],
          [2, 1],
          [3, 1],
        ],
        food: [3, 3],
      },
      [1, 0],
      4,
    ).over,
    true,
  )
})
