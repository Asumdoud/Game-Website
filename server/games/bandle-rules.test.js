import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BANDLE_ROLES,
  filterBandleTracks,
  advanceStage,
  normalizeBandleFilters,
  previousStage,
  rolesAtStage,
  scoreBreakdown,
} from '../../shared/bandle-rules.mjs'
import {
  bandleRoomAction,
  bandleRoomView,
  bandleTick,
  startBandle,
} from './bandle.js'

test('Bandle artist and genre filters combine groups and clear back to all', () => {
  const tracks = [
    { id: 'one', artist: 'Nova', genres: ['Indie'] },
    { id: 'two', artist: 'Nova', genres: ['Rock'] },
    { id: 'three', artist: 'Sol', genres: ['Indie'] },
    { id: 'four', artist: 'Sol', genres: [] },
  ]
  const selected = normalizeBandleFilters({ artists: ['Nova', 'Nova'], genres: ['Rock', 'Indie'] })
  assert.deepEqual(selected, { artists: ['Nova'], genres: ['Indie', 'Rock'] })
  assert.deepEqual(filterBandleTracks(tracks, selected).map((track) => track.id), ['one', 'two'])
  assert.deepEqual(filterBandleTracks(tracks, { artists: ['Sol'], genres: ['Indie'] }).map((track) => track.id), ['three'])
  assert.deepEqual(filterBandleTracks(tracks).map((track) => track.id), ['one', 'two', 'three', 'four'])
  assert.throws(() => normalizeBandleFilters({ artists: ['x'.repeat(81)] }), /valid Bandle music filters/)

  const gameRoom = room()
  gameRoom.bandleOptions = { artists: ['Nova'], genres: ['Indie'] }
  const bandleTracks = catalog().map((track, index) => ({
    ...track,
    artist: index ? 'Sol' : 'Nova',
    genres: index ? ['Rock'] : ['Indie'],
  }))
  startBandle(gameRoom, { now: 1_000, random: () => 0, catalog: bandleTracks })
  assert.equal(gameRoom.game.trackId, 'first-song')
})

function catalog() {
  return ['first-song', 'second-song'].map((id) => ({
    id,
    name: id === 'first-song' ? 'First Song' : 'Second Song',
    artist: 'Test Artist',
    timeline: { durationSeconds: 60 },
    roles: Object.fromEntries(BANDLE_ROLES.map((role) => [role, { file: `Stems/${id}/${role}.wav` }])),
  }))
}

function room(bandleMode = 'layered', songMode = 'competitive') {
  const players = [
    { id: 'p1', name: 'Alex', score: 0 },
    { id: 'p2', name: 'Sam', score: 0 },
  ]
  return {
    code: 'ABC123',
    type: 'bandle-multiplayer',
    phase: 'lobby',
    hostId: 'p1',
    players,
    bandleMode,
    songMode,
    game: null,
  }
}

test('Bandle exposes only revealed stems and keeps competitive answers private', () => {
  const tracks = catalog()
  const gameRoom = room()
  startBandle(gameRoom, { now: 1_000, random: () => 0, catalog: tracks })
  assert.equal(gameRoom.game.trackId, 'first-song')

  const firstView = bandleRoomView(gameRoom, gameRoom.players[0], 1_500)
  assert.equal(firstView.answer, null)
  assert.deepEqual(Object.keys(firstView.clips), ['drums'])
  assert.equal(JSON.stringify(firstView).includes('First Song'), false)

  bandleRoomAction(gameRoom, gameRoom.players[0], { type: 'guess', trackId: 'second-song' }, 2_000, tracks)
  bandleRoomAction(gameRoom, gameRoom.players[0], { type: 'advance' }, 2_100, tracks)
  const secondView = bandleRoomView(gameRoom, gameRoom.players[0], 2_200)
  assert.deepEqual(Object.keys(secondView.clips), ['drums', 'bass'])
  assert.deepEqual(secondView.wrong, ['second-song'])

  bandleRoomAction(gameRoom, gameRoom.players[0], { type: 'guess', trackId: 'first-song' }, 3_000, tracks)
  assert.equal(gameRoom.players[0].score, 750)
  assert.equal(gameRoom.phase, 'playing')
  assert.equal(bandleRoomView(gameRoom, gameRoom.players[0], 3_100).answer.name, 'First Song')
  assert.equal(bandleRoomView(gameRoom, gameRoom.players[1], 3_100).answer, null)
  assert.throws(
    () => bandleRoomAction(gameRoom, gameRoom.players[0], { type: 'guess', trackId: 'first-song' }, 3_200, tracks),
    /already locked/,
  )

  bandleRoomAction(gameRoom, gameRoom.players[1], { type: 'reveal' }, 3_300, tracks)
  assert.equal(gameRoom.phase, 'reveal')
  assert.equal(bandleRoomView(gameRoom, gameRoom.players[1], 3_400).answer.name, 'First Song')
  bandleRoomAction(gameRoom, gameRoom.players[0], { type: 'next' }, 4_000, tracks)
  assert.equal(gameRoom.phase, 'playing')
  assert.notEqual(gameRoom.game.trackId, 'first-song')
})

test('Previous never restores Bandle score and cooperative play shares one progress track', () => {
  const tracks = catalog()
  const gameRoom = room('one-at-a-time', 'cooperative')
  startBandle(gameRoom, { now: 10_000, random: () => 0, catalog: tracks })
  bandleRoomAction(gameRoom, gameRoom.players[0], { type: 'advance' }, 11_000, tracks)
  bandleRoomAction(gameRoom, gameRoom.players[0], { type: 'previous' }, 12_000, tracks)
  const view = bandleRoomView(gameRoom, gameRoom.players[1], 13_000)
  assert.equal(view.currentRole, 'drums')
  assert.equal(view.maxStage, 1)
  assert.deepEqual(rolesAtStage('one-at-a-time', view.stage, view.maxStage), ['drums', 'bass'])
  assert.equal(scoreBreakdown({ solved: true, maxStage: view.maxStage, wrongCount: 0 }).total, 850)

  bandleRoomAction(gameRoom, gameRoom.players[1], { type: 'guess', trackId: 'first-song' }, 14_000, tracks)
  assert.equal(gameRoom.game.teamScore, 850)
  assert.equal(gameRoom.phase, 'reveal')
  assert.equal(gameRoom.players[0].score, 0)
  assert.equal(gameRoom.players[1].score, 0)
})

test('Bandle stages and score are bounded and deterministic', () => {
  assert.deepEqual(advanceStage({ stage: 0, maxStage: 0 }), { stage: 1, maxStage: 1, ended: false })
  assert.deepEqual(previousStage({ stage: 4, maxStage: 4 }), { stage: 3, maxStage: 4, ended: false })
  assert.deepEqual(advanceStage({ stage: 5, maxStage: 5 }), { stage: 5, maxStage: 5, ended: true })
  assert.deepEqual(scoreBreakdown({ solved: true, maxStage: 2, wrongCount: 3 }), {
    base: 1000,
    revealPenalty: 300,
    wrongPenalty: 300,
    total: 400,
  })
  assert.deepEqual(scoreBreakdown({ solved: false, maxStage: 3, wrongCount: 2 }), {
    base: 0,
    revealPenalty: 450,
    wrongPenalty: 200,
    total: 0,
  })
  assert.equal(scoreBreakdown({ solved: true, maxStage: 5, wrongCount: 20 }).total, 0)
  const gameRoom = room()
  startBandle(gameRoom, { now: 20_000, random: () => 0, catalog: catalog() })
  assert.equal(bandleTick(gameRoom, gameRoom.game.deadline - 1), false)
  assert.equal(bandleTick(gameRoom, gameRoom.game.deadline), true)
  assert.equal(gameRoom.phase, 'reveal')
})
