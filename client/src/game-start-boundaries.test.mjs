import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isFreshRunId } from './game-start-boundaries.mjs'

test('a non-empty new run ID marks one fresh run', () => {
  assert.equal(isFreshRunId(null, 'run-1'), true)
  assert.equal(isFreshRunId(undefined, 'run-1'), true)
  assert.equal(isFreshRunId('run-1', 'run-2'), true)
})

test('an empty or repeated run ID is not a fresh run', () => {
  assert.equal(isFreshRunId('run-1', 'run-1'), false)
  assert.equal(isFreshRunId('run-1', ''), false)
  assert.equal(isFreshRunId('run-1', null), false)
  assert.equal(isFreshRunId(null, ''), false)
})
