import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fermiAction, fermiLeave, fermiView, startFermi } from './games/fermi.js'
import { FERMI_QUESTIONS } from '../shared/fermi-questions.mjs'
import { createFermiSequence, fermiTierForRound } from '../shared/fermi-rules.mjs'

function roomWithPlayers(mode = 'competitive', count = 2) {
  const players = Array.from({ length: count }, (_, index) => ({
    id: `player-${index + 1}`,
    name: `Player ${index + 1}`,
    score: 0,
    socketId: `socket-${index + 1}`,
  }))
  return { type: 'fermi', phase: 'lobby', hostId: players[0].id, fermiMode: mode, players, game: null }
}

function answerFor(room, roundIndex = room.game.roundIndex) {
  const questionId = room.game.questionIds[roundIndex]
  return FERMI_QUESTIONS.find((question) => question.id === questionId)
}

function action(room, type, roundIndex = room.game.roundIndex, extra = {}) {
  return { type, matchId: room.game.matchId, roundIndex, ...extra }
}

function submit(room, player, guess, roundIndex = room.game.roundIndex) {
  fermiAction(room, player, action(room, 'fermi-submit', roundIndex, { guess: String(guess) }))
}

function advance(room, player, roundIndex = room.game.roundIndex) {
  fermiAction(room, player, action(room, 'fermi-next', roundIndex))
}

test('starts only with 2–10 human players and uses the seeded 3/5/hard sequence', () => {
  const tooFew = roomWithPlayers('competitive', 1)
  assert.throws(() => startFermi(tooFew, { seed: 'test-seed' }))
  assert.equal(tooFew.phase, 'lobby')
  assert.equal(tooFew.game, null)

  const tooMany = roomWithPlayers('competitive', 11)
  assert.throws(() => startFermi(tooMany, { seed: 'test-seed' }))

  const botsOnly = roomWithPlayers('competitive', 2)
  botsOnly.players[1].bot = true
  botsOnly.players.push({
    id: 'player-3', name: 'Player 3', score: 0, socketId: 'socket-3', bot: true,
  })
  assert.throws(() => startFermi(botsOnly, { seed: 'test-seed' }))

  const first = roomWithPlayers()
  const second = roomWithPlayers()
  startFermi(first, { seed: 'test-seed' })
  startFermi(second, { seed: 'test-seed' })
  assert.equal(first.phase, 'playing')
  assert.equal(first.game.mode, 'competitive')
  assert.equal(first.game.questionIds.length, 12)
  assert.deepEqual(first.game.questionIds, createFermiSequence('test-seed', 12, FERMI_QUESTIONS))
  assert.deepEqual(first.game.questionIds, second.game.questionIds)
  assert.deepEqual(first.game.questionIds.map((id, index) => {
    const question = FERMI_QUESTIONS.find((item) => item.id === id)
    return question.tier === fermiTierForRound(index + 1)
  }), Array(12).fill(true))
  assert.deepEqual(first.players.map((player) => player.score), [0, 0])
})

test('hides guesses and answer material until every active player submits', () => {
  const room = roomWithPlayers('competitive', 3)
  startFermi(room, { seed: 'privacy' })
  const [alice, bob, charlie] = room.players
  const question = answerFor(room)
  const privateGuess = '987654321.123'

  submit(room, alice, privateGuess)
  const view = fermiView(room, bob)
  assert.equal(view.phase, 'submitting')
  assert.deepEqual(Object.keys(view.question).sort(), ['category', 'id', 'prompt', 'tier', 'unit'])
  assert.equal(view.participants.find((entry) => entry.id === alice.id).submitted, true)
  assert.equal(view.submittedByMe, false)
  const serialized = JSON.stringify(view)
  for (const hidden of [privateGuess, '"guess"', '"answer"', '"answerExpression"', '"derivation"', '"sources"']) {
    assert.equal(serialized.includes(hidden), false, `pre-reveal view included ${hidden}`)
  }

  submit(room, bob, question.answer)
  assert.equal(fermiView(room, charlie).phase, 'submitting')
  submit(room, charlie, question.answer)

  const revealed = fermiView(room, bob)
  assert.equal(revealed.phase, 'revealed')
  assert.equal(revealed.question.answer, question.answer)
  assert.deepEqual(revealed.question.derivation, question.derivation)
  assert.deepEqual(revealed.question.sources.map((source) => source.url), question.sources.map((source) => source.url))
  assert.equal(revealed.results.submissions.length, 3)
  assert.ok(revealed.results.submissions.some((submission) => submission.guess === Number(privateGuess)))
})

test('scores competitive players independently at inclusive 1.1×, 2×, and 10× boundaries', () => {
  const room = roomWithPlayers('competitive', 4)
  startFermi(room, { seed: 'boundaries' })
  const [alice, bob, charlie, diana] = room.players
  const answer = answerFor(room).answer

  submit(room, alice, answer * 1.1)
  submit(room, bob, answer * 2)
  submit(room, charlie, answer * 10)
  submit(room, diana, answer * 10.0001)

  const firstView = fermiView(room, alice)
  assert.equal(firstView.results.submissions.find((entry) => entry.playerId === alice.id).verdict, 'bullseye')
  assert.equal(firstView.results.submissions.find((entry) => entry.playerId === bob.id).verdict, 'close')
  assert.equal(firstView.results.submissions.find((entry) => entry.playerId === charlie.id).survives, true)
  assert.equal(firstView.results.submissions.find((entry) => entry.playerId === diana.id).survives, false)
  assert.deepEqual(firstView.standings.map((entry) => entry.streak), [1, 1, 1, 0])
  assert.equal(firstView.standings.find((entry) => entry.playerId === diana.id).eliminated, true)

  advance(room, alice)
  const nextAnswer = answerFor(room).answer
  submit(room, alice, nextAnswer)
  submit(room, bob, nextAnswer * 10.0001)
  submit(room, charlie, nextAnswer * 0.5)
  const secondView = fermiView(room, charlie)
  assert.deepEqual(secondView.standings.map((entry) => entry.streak), [2, 2, 1, 0])
  assert.equal(secondView.standings.find((entry) => entry.playerId === bob.id).eliminated, true)
  assert.deepEqual(secondView.standings.slice(0, 2).map((entry) => entry.playerId), [alice.id, charlie.id])
})

test('cooperative mode uses the geometric mean and one shared streak', () => {
  const room = roomWithPlayers('cooperative', 2)
  startFermi(room, { seed: 'team' })
  const [alice, bob] = room.players
  const answer = answerFor(room).answer

  submit(room, alice, answer * 10)
  assert.equal(fermiView(room, bob).phase, 'submitting')
  submit(room, bob, answer / 10)

  const view = fermiView(room, alice)
  assert.equal(view.mode, 'cooperative')
  assert.ok(Math.abs(view.results.teamEstimate - answer) < answer * 1e-10)
  assert.equal(view.results.teamResult.verdict, 'bullseye')
  assert.equal(room.game.teamStreak, 1)
  assert.deepEqual(view.standings.map((entry) => entry.streak), [1, 1])
  assert.equal(view.results.submissions.length, 2)
})

test('rejected, duplicate, stale, unauthorized, and premature actions leave room state unchanged', () => {
  const room = roomWithPlayers()
  startFermi(room, { seed: 'validation' })
  const [alice, bob] = room.players
  const outsider = { id: 'outsider', name: 'Outsider', score: 0, socketId: 'socket-x' }
  const valid = action(room, 'fermi-submit', 0, { guess: '100' })
  const unchangedAfter = (operation) => {
    const before = structuredClone(room)
    assert.throws(operation)
    assert.deepEqual(room, before)
  }

  unchangedAfter(() => fermiAction(room, outsider, valid))
  unchangedAfter(() => fermiAction(room, alice, { ...valid, guess: '1/0' }))
  unchangedAfter(() => fermiAction(room, alice, { ...valid, matchId: 'old-match' }))
  unchangedAfter(() => fermiAction(room, alice, { ...valid, roundIndex: 1 }))
  unchangedAfter(() => fermiAction(room, alice, { ...valid, guess: 'not a number' }))
  unchangedAfter(() => fermiAction(room, alice, { ...valid, type: 'unknown' }))
  unchangedAfter(() => fermiAction(room, alice, action(room, 'fermi-next', 0)))
  unchangedAfter(() => fermiAction(room, bob, action(room, 'fermi-next', 0)))

  fermiAction(room, alice, valid)
  unchangedAfter(() => fermiAction(room, alice, valid))
  unchangedAfter(() => fermiAction(room, alice, action(room, 'fermi-submit', 0, { guess: '100' })))
  submit(room, bob, '100')
  unchangedAfter(() => fermiAction(room, bob, action(room, 'fermi-next', 0)))
})

test('temporary disconnect preserves eligibility, while permanent departure unblocks the reveal barrier', () => {
  const room = roomWithPlayers('competitive', 3)
  startFermi(room, { seed: 'leave' })
  const [alice, bob, charlie] = room.players
  const answer = answerFor(room).answer

  submit(room, alice, answer)
  alice.socketId = null
  const disconnectedView = fermiView(room, bob)
  assert.equal(disconnectedView.participants.find((entry) => entry.id === alice.id).connected, false)
  assert.equal(disconnectedView.participants.find((entry) => entry.id === alice.id).submitted, true)
  alice.socketId = 'rejoined-alice-socket'
  assert.equal(fermiView(room, bob).participants.find((entry) => entry.id === alice.id).submitted, true)
  bob.socketId = null
  assert.equal(fermiView(room, alice).phase, 'submitting')
  assert.equal(fermiView(room, alice).participants.find((entry) => entry.id === bob.id).connected, false)
  bob.socketId = 'rejoined-socket'
  submit(room, bob, answer)
  assert.equal(fermiView(room, charlie).phase, 'submitting')

  room.players.splice(room.players.indexOf(charlie), 1)
  fermiLeave(room, charlie)
  const revealed = fermiView(room, alice)
  assert.equal(revealed.phase, 'revealed')
  assert.equal(revealed.results.submissions.length, 2)
  assert.equal(revealed.participants.find((entry) => entry.id === charlie.id).left, true)
  assert.equal(revealed.participants.find((entry) => entry.id === charlie.id).eligible, false)
})

test('a departing player keeps an accepted submission and the host can advance as an eliminated observer', () => {
  const room = roomWithPlayers('competitive', 4)
  startFermi(room, { seed: 'departed-submission' })
  const [alice, bob, charlie, david] = room.players
  const answer = answerFor(room).answer

  submit(room, alice, answer * 100)
  submit(room, david, answer)
  room.players.splice(room.players.indexOf(david), 1)
  fermiLeave(room, david)
  submit(room, bob, answer)
  submit(room, charlie, answer)

  const view = fermiView(room, bob)
  assert.equal(view.phase, 'revealed')
  assert.equal(view.results.submissions.length, 4)
  assert.ok(view.results.submissions.some((entry) => entry.playerId === david.id && entry.guess === answer))
  assert.equal(room.game.entries[david.id].left, true)
  assert.equal(room.game.entries[david.id].eliminated, false)
  assert.equal(room.game.entries[alice.id].eliminated, true)
  advance(room, alice)
  assert.equal(room.game.roundIndex, 1)
})

test('finishes after round twelve, when no competitor survives, and on a failed team estimate', () => {
  const room = roomWithPlayers('competitive', 2)
  startFermi(room, { seed: 'last-round' })
  const [alice, bob] = room.players
  for (let roundIndex = 0; roundIndex < 12; roundIndex++) {
    if (roundIndex > 0) advance(room, alice, roundIndex - 1)
    const answer = answerFor(room, roundIndex).answer
    submit(room, alice, answer, roundIndex)
    submit(room, bob, answer, roundIndex)
  }
  assert.equal(room.phase, 'finished')
  assert.equal(room.game.phase, 'finished')
  assert.equal(fermiView(room, alice).roundIndex, 11)
  assert.throws(() => advance(room, alice, 11))

  const race = roomWithPlayers('competitive', 2)
  startFermi(race, { seed: 'no-survivors' })
  const [first, second] = race.players
  const raceAnswer = answerFor(race).answer
  submit(race, first, raceAnswer * 100)
  submit(race, second, raceAnswer / 100)
  assert.equal(race.phase, 'finished')
  assert.equal(race.game.phase, 'finished')

  const team = roomWithPlayers('cooperative', 2)
  startFermi(team, { seed: 'team-miss' })
  const [memberA, memberB] = team.players
  const teamAnswer = answerFor(team).answer
  submit(team, memberA, teamAnswer * 100)
  submit(team, memberB, teamAnswer * 100)
  assert.equal(team.phase, 'finished')
  assert.equal(team.game.phase, 'finished')
  assert.equal(team.game.teamStreak, 0)
  assert.equal(fermiView(team, memberA).results.teamResult.survives, false)
})
