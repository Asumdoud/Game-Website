import assert from 'node:assert/strict'
import test from 'node:test'
import { goalAnnouncement } from './air-hockey-duel-feedback.mjs'

const goal = (scorer, player, bot) => ({ type: 'goal', scorer, score: { player, bot } })

test('announces scorer and authoritative scores in player-first order', () => {
  assert.equal(goalAnnouncement(goal('player', 3, 2), 7), 'You scored. You 3, Bot 2.')
  assert.equal(goalAnnouncement(goal('bot', 0, 1), 7), 'Bot scored. You 0, Bot 1.')
})

test('announces a win only when the scorer reaches or exceeds the configured target', () => {
  assert.equal(goalAnnouncement(goal('bot', 6, 7), 7), 'Bot scored and wins. You 6, Bot 7.')
  assert.equal(goalAnnouncement(goal('player', 4, 2), 3), 'You scored and wins. You 4, Bot 2.')
  assert.equal(goalAnnouncement(goal('bot', 7, 6), 7), 'Bot scored. You 7, Bot 6.')
})

test('ignores absent, non-goal, and incomplete events or unknown scorers', () => {
  for (const event of [null, undefined, { type: 'reset' }, goal('guest', 1, 0),
    { type: 'goal', scorer: 'bot' }, { type: 'goal', scorer: 'player', score: { player: 2 } }]) {
    assert.equal(goalAnnouncement(event, 7), null)
  }
})

test('rejects invalid scores on either side', () => {
  for (const score of [-1, 1.5, '2', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(goalAnnouncement(goal('player', score, 0), 7), null)
    assert.equal(goalAnnouncement(goal('player', 1, score), 7), null)
  }
})

test('requires a positive safe integer target', () => {
  for (const target of [undefined, 0, -1, 1.5, '7', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(goalAnnouncement(goal('player', 1, 0), target), null)
  }
})
