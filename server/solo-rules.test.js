import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mineBoard, neighbors, uncover } from '../shared/solo-rules.mjs'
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
