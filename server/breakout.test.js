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
  const playerA = room.game.players['a']
  playerA.bricks.forEach((brick) => { brick.alive = false })
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310 })
  assert.equal(room.game.winner, 'a')
})

test('competitive play does not declare a winner until the wall is cleared', () => {
  const room = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }, { id: 'b' }] }
  startBreakout(room)
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310, launch: true })
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310 })
  assert.equal(room.game.winner, null)
})

test('cooperative play does not declare a winner', () => {
  const room = { code: 'ABC123', breakoutMode: 'cooperative', phase: 'lobby', players: [{ id: 'a' }, { id: 'b' }] }
  startBreakout(room)
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310, launch: true })
  room.game.shared.bricks.forEach((brick) => { brick.alive = false })
  breakoutAction(room, room.players[0], { type: 'breakout-input', paddle: 310 })
  assert.equal(room.game.winner, null)
  assert.equal(room.game.shared.level, 2)
  assert.equal(room.game.shared.bricks.some((brick) => brick.alive), true)
})

test('startBreakout requires at least two players', () => {
  const room = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }] }
  assert.throws(() => startBreakout(room), /Invite one friend to begin/)
  room.players.push({ id: 'b' })
  assert.doesNotThrow(() => startBreakout(room))
})

test('clearing the wall advances level, resets bricks and ball to serve', () => {
  const cleared = { ...createBreakout('level-test'), status: 'playing', level: 1, score: 0 }
  cleared.bricks.forEach((brick) => { brick.alive = false })
  const next = breakoutStep(cleared, { paddle: 310 })
  assert.equal(next.level, 2)
  assert.equal(next.status, 'ready')
  assert.ok(next.bricks.every((brick) => brick.alive))
  assert.deepEqual(next.ball, { x: 310, y: 420, vx: 3.2, vy: -4.2 })
})

test('levels keep progressing as each wall is cleared', () => {
  let state = createBreakout('multi-level')
  state = breakoutStep(state, { paddle: 310, launch: true })
  for (let level = 1; level <= 3; level += 1) {
    assert.equal(state.level, level)
    state.bricks.forEach((brick) => { brick.alive = false })
    state = breakoutStep({ ...state, status: 'playing', ball: { x: 360, y: 100, vx: 0, vy: -4 } }, { paddle: 310 })
    assert.equal(state.level, level + 1)
    assert.equal(state.status, 'ready')
    assert.ok(state.bricks.every((brick) => brick.alive))
  }
})

test('losing a ball decrements lives and reaches lost at zero', () => {
  let state = createBreakout('lives-test')
  state = breakoutStep(state, { paddle: 310, launch: true })
  const knocked = breakoutStep({ ...state, status: 'playing', ball: { x: 360, y: 490, vx: 0, vy: 5 } }, { paddle: 310 })
  assert.equal(knocked.lives, 2)
  assert.equal(knocked.status, 'ready')
  const again = breakoutStep({ ...knocked, status: 'playing', ball: { x: 360, y: 490, vx: 0, vy: 5 } }, { paddle: 310 })
  assert.equal(again.lives, 1)
  assert.equal(again.status, 'ready')
  const lost = breakoutStep({ ...again, status: 'playing', ball: { x: 360, y: 490, vx: 0, vy: 5 } }, { paddle: 310 })
  assert.equal(lost.lives, 0)
  assert.equal(lost.status, 'lost')
})

test('score accumulates per brick at the current level', () => {
  const ready = createBreakout('score-test')
  const launched = breakoutStep(ready, { paddle: 310, launch: true })
  const hit = breakoutStep({ ...launched, ball: { x: 60, y: 76, vx: 0, vy: 2 } }, { paddle: 310 })
  assert.equal(hit.score, 10)
  const hitLevel2 = breakoutStep({ ...hit, level: 2, ball: { x: 130, y: 76, vx: 0, vy: 2 } }, { paddle: 310 })
  assert.equal(hitLevel2.score, hit.score + 20)
})
