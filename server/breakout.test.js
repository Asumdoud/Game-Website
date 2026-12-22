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
