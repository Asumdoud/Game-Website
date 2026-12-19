import assert from 'node:assert/strict'
import test from 'node:test'
import { sortOnlineNames } from './presence.js'

test('sortOnlineNames sorts alphabetically without mutating the input', () => {
  const names = ['Zed', 'ada', 'Ada', 'Milo']

  const sorted = sortOnlineNames(names)

  assert.deepEqual(sorted, ['ada', 'Ada', 'Milo', 'Zed'])
  assert.deepEqual(names, ['Zed', 'ada', 'Ada', 'Milo'])
  assert.notStrictEqual(sorted, names)
})
