import assert from 'node:assert/strict'
import test from 'node:test'
import { multiplayer, solo } from '../catalog.mjs'

test('Air Hockey Duel is a distinct solo catalog entry', () => {
  const duel = solo.find((game) => game.id === 'air-hockey-duel')

  assert.ok(duel, 'Air Hockey Duel is present in the solo catalog')
  assert.equal(duel.name, 'Air Hockey Duel')
  assert.equal(multiplayer.some((game) => game.id === 'air-hockey-duel'), false)
  assert.ok(solo.some((game) => game.id === 'air-solo'), 'existing Air Hockey solo entry remains')
})
