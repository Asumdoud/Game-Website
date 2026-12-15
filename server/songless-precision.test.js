import assert from 'node:assert/strict'
import test from 'node:test'
import { clipLength } from '../shared/songless-rules.mjs'

test('clip lengths preserve scrubbed precision to the nearest millisecond', () => {
  assert.equal(clipLength(4.375), 4.375)
  assert.equal(clipLength(4.3756), 4.376)
})
