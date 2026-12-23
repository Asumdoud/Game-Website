import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterShelfSections, gameShelfSections, multiplayer, openFrontGame, solo } from './catalog.mjs'

test('shelf sections are mutually exclusive and place special cards together', () => {
  assert.deepEqual(gameShelfSections.map(({ id }) => id), ['solo', 'multiplayer', 'special'])
  assert.equal(openFrontGame.id, 'openfront')
  assert.equal(openFrontGame.multi, true)
  assert.equal(openFrontGame.solo, true)
  const ids = gameShelfSections.flatMap(({ games }) => games.map(({ id }) => id))
  assert.equal(ids.length, new Set(ids).size)
  assert.deepEqual(
    gameShelfSections.find(({ id }) => id === 'special').games.map(({ id }) => id).sort(),
    ['adarkroom', 'bandle', 'bandle-multiplayer', 'openfront', 'rhythm-plus'],
  )
  assert.ok(gameShelfSections.find(({ id }) => id === 'multiplayer').games.every(({ multi }) => multi))
  assert.equal(
    gameShelfSections.find(({ id }) => id === 'special').games.find(({ id }) => id === 'bandle-multiplayer').multi,
    true,
  )
  assert.deepEqual(
    ids.sort(),
    [...multiplayer.map(({ id }) => id).filter((id) => id !== 'bandle-multiplayer'),
      ...solo.map(({ id }) => id).filter((id) => !['bandle', 'rhythm-plus', 'adarkroom'].includes(id)),
      'bandle', 'bandle-multiplayer', 'openfront', 'rhythm-plus', 'adarkroom'].sort(),
  )
})

test('filtering keeps search results in the selected section and omits empty sections', () => {
  assert.deepEqual(filterShelfSections().map(({ id }) => id), ['solo', 'multiplayer', 'special'])
  assert.deepEqual(
    filterShelfSections({ section: 'solo' }).flatMap(({ games }) => games.map(({ id }) => id)),
    ['breakout-solo', 'air-hockey-duel', 'fermi-solo', 'tile-solo', 'hunt-solo',
      'coin-solo', 'air-solo', 'traffic-solo', 'songless', 'puzzle', 'snake', 'mines'],
  )
  assert.deepEqual(
    filterShelfSections({ section: 'special', query: 'openfront' }).map(({ id }) => id),
    ['special'],
  )
  assert.deepEqual(filterShelfSections({ section: 'multiplayer' }).map(({ id }) => id), ['multiplayer'])
  assert.deepEqual(filterShelfSections({ section: 'solo', query: 'no such game' }), [])
})
