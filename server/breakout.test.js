import test from 'node:test'
import assert from 'node:assert/strict'
import { createBreakout, breakoutStep } from '../shared/breakout-rules.mjs'
import { startBreakout, breakoutAction, breakoutView } from './games/breakout.js'

test('Breakout serves from ready, bounces off the paddle, and clears a brick for score', () => {
  const ready = createBreakout('seed')
  const positioned = breakoutStep(ready, { paddle: 360 })
  assert.equal(positioned.status, 'ready')
  assert.deepEqual(positioned.ball, { ...ready.ball, x: 360 })
  const launched = breakoutStep(ready, { paddle: 360, launch: true })
  assert.equal(launched.status, 'playing')
  const bounced = breakoutStep({ ...launched, ball: { x: 360, y: 430, vx: 1, vy: 4 } }, { paddle: 360 })
  assert.ok(bounced.ball.vy < 0)
  const brick = breakoutStep({ ...launched, ball: { x: 60, y: 76, vx: 0, vy: 2 } }, { paddle: 360 })
  assert.equal(brick.score, 10)
  assert.equal(brick.bricks[0].alive, false)
})

test('room mode starts with private boards or a shared board and validates actions', () => {
  const room = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }, { id: 'b' }] }
  startBreakout(room)
  assert.notEqual(breakoutView(room, room.players[0]).ball, breakoutView(room, room.players[1]).ball)
  assert.throws(() => breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: NaN }))
  room.game.mode = 'cooperative'
  breakoutAction(room, room.players[1], { type: 'breakout-input', paddle: 350, launch: true })
  assert.equal(breakoutView(room, room.players[0]).status, 'playing')
  breakoutAction(room, room.players[1], { type: 'breakout-input', paddle: 350, pause: true })
  assert.equal(breakoutView(room, room.players[0]).status, 'paused')
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 350, pause: true })
  assert.equal(breakoutView(room, room.players[1]).status, 'playing')
})

test('Breakout pauses without advancing and resumes the previous serve state', () => {
  const ready = createBreakout('pause-test')
  const pausedReady = breakoutStep(ready, { pause: true })
  assert.equal(pausedReady.status, 'paused')
  assert.equal(pausedReady.resumeStatus, 'ready')
  assert.equal(breakoutStep(pausedReady, { paddle: 420 }), pausedReady)

  const resumedReady = breakoutStep(pausedReady, { pause: true, paddle: 360, launch: true })
  assert.equal(resumedReady.status, 'ready')
  const launched = breakoutStep(resumedReady, { paddle: 360, launch: true })
  assert.equal(launched.status, 'playing')
  const pausedPlaying = breakoutStep(launched, { paddle: 360, pause: true })
  assert.equal(pausedPlaying.status, 'paused')
  assert.equal(pausedPlaying.resumeStatus, 'playing')
  assert.deepEqual(pausedPlaying.ball, launched.ball)
  const resumed = breakoutStep(pausedPlaying, { paddle: 360, pause: true })
  assert.equal(resumed.status, 'playing')
  assert.deepEqual(resumed.ball, pausedPlaying.ball)
  assert.notDeepEqual(breakoutStep(resumed, { paddle: 360 }).ball, resumed.ball)
})

test('competitive play declares a winner when a player clears the wall', () => {
  const room = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }, { id: 'b' }] }
  startBreakout(room)
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310, launch: true })
  room.game.players.a.bricks.forEach((brick) => { brick.alive = false })
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310 })
  assert.equal(room.game.winner, 'a')
})

test('competitive play does not declare a winner before the wall is cleared', () => {
  const room = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }, { id: 'b' }] }
  startBreakout(room)
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310, launch: true })
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310 })
  assert.equal(room.game.winner, null)
})

test('cooperative play does not declare a winner when the shared wall is cleared', () => {
  const room = { code: 'ABC123', breakoutMode: 'cooperative', phase: 'lobby', players: [{ id: 'a' }, { id: 'b' }] }
  startBreakout(room)
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310, launch: true })
  room.game.shared.bricks.forEach((brick) => { brick.alive = false })
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310 })
  assert.equal(room.game.winner, null)
  assert.equal(room.game.shared.level, 2)
})

test('startBreakout requires at least two players', () => {
  const room = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }] }
  assert.throws(() => startBreakout(room), /Invite one friend to begin/)
  room.players.push({ id: 'b' })
  assert.doesNotThrow(() => startBreakout(room))
})

test('clearing the wall advances level and resets bricks and ball to serve', () => {
  const state = { ...createBreakout('level-test'), status: 'playing' }
  state.bricks.forEach((brick) => { brick.alive = false })
  const next = breakoutStep(state, { paddle: 310 })
  assert.equal(next.level, 2)
  assert.equal(next.status, 'ready')
  assert.ok(next.bricks.every((brick) => brick.alive))
  assert.deepEqual(next.ball, { x: 310, y: 420, vx: 3.2, vy: -4.2 })
})

test('levels keep progressing as each wall is cleared', () => {
  let state = createBreakout('multi-level')
  for (let level = 1; level <= 3; level += 1) {
    state = {
      ...state,
      status: 'playing',
      ball: { x: 360, y: 100, vx: 0, vy: -4 },
      bricks: state.bricks.map((brick) => ({ ...brick, alive: false })),
    }
    state = breakoutStep(state, { paddle: 310 })
    assert.equal(state.level, level + 1)
    assert.equal(state.status, 'ready')
    assert.ok(state.bricks.every((brick) => brick.alive))
  }
})

test('losing three balls reaches lost', () => {
  let state = createBreakout('lives-test')
  state = breakoutStep(state, { paddle: 310, launch: true })
  for (let lives = 2; lives >= 0; lives -= 1) {
    state = breakoutStep({ ...state, status: 'playing', ball: { x: 360, y: 490, vx: 0, vy: 5 } }, { paddle: 310 })
    assert.equal(state.lives, lives)
    assert.equal(state.status, lives === 0 ? 'lost' : 'ready')
  }
})

test('score per brick scales with the current level', () => {
  const launched = breakoutStep(createBreakout('score-test'), { paddle: 310, launch: true })
  const hit = breakoutStep({ ...launched, ball: { x: 60, y: 76, vx: 0, vy: 2 } }, { paddle: 310 })
  assert.equal(hit.score, 10)
  const hitLevel2 = breakoutStep({ ...hit, level: 2, ball: { x: 130, y: 76, vx: 0, vy: 2 } }, { paddle: 310 })
  assert.equal(hitLevel2.score, 30)
})
