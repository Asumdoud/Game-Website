import test from 'node:test'
import assert from 'node:assert/strict'
import { startBreakout, breakoutAction, breakoutView, breakoutLeave } from './games/breakout.js'

test('private room: two-player start guard, competitive private boards, co-op shared board, restart and leave', () => {
  // Two-player start guard.
  const single = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }] }
  assert.throws(() => startBreakout(single), /Invite one friend to begin/)
  assert.equal(single.phase, 'lobby')

  // Competitive: private boards, host can start with two players.
  const competitive = {
    code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby',
    players: [{ id: 'a', name: 'Alice' }, { id: 'b', name: 'Bob' }],
  }
  startBreakout(competitive)
  assert.equal(competitive.phase, 'playing')
  assert.equal(competitive.game.mode, 'competitive')
  assert.equal(competitive.game.winner, null)

  // Private boards: each player has an independent game state.
  const viewA = breakoutView(competitive, competitive.players[0])
  const viewB = breakoutView(competitive, competitive.players[1])
  assert.equal(viewA.winner, null)
  assert.equal(viewB.winner, null)

  // Alice's input advances only Alice's board; Bob's board is untouched.
  assert.equal(
    breakoutAction(competitive, competitive.players[0], {
      type: 'breakout-input', paddle: 360, launch: true,
    }),
    undefined,
  )
  const viewAAfter = breakoutView(competitive, competitive.players[0])
  const viewBAfter = breakoutView(competitive, competitive.players[1])
  assert.equal(viewAAfter.status, 'playing')
  assert.equal(viewBAfter.status, 'ready')
  assert.notDeepEqual(viewAAfter, viewBAfter)

  // A non-final input does not declare a winner.
  assert.equal(competitive.game.winner, null)
  assert.ok(viewAAfter.bricks.some((brick) => brick.alive))

  // Alice clears her wall -> winner declared; Bob's board is unaffected.
  viewAAfter.bricks.forEach((brick) => { brick.alive = false })
  breakoutAction(competitive, competitive.players[0], { type: 'breakout-input', paddle: 360 })
  assert.equal(competitive.game.winner, 'a')
  assert.equal(breakoutView(competitive, competitive.players[1]).winner, 'a')

  // Restart resets Alice's competitive board only.
  breakoutAction(competitive, competitive.players[0], { type: 'breakout-restart' })
  const viewARestart = breakoutView(competitive, competitive.players[0])
  assert.equal(viewARestart.status, 'ready')
  assert.equal(viewARestart.score, 0)
  assert.equal(viewARestart.lives, 3)
  assert.equal(viewARestart.level, 1)
  assert.ok(viewARestart.bricks.every((brick) => brick.alive))
  // Bob's board still reflects his (untouched) state.
  assert.equal(viewBAfter.status, 'ready')

  // Leave removes Alice from competitive play.
  breakoutLeave(competitive, competitive.players[0])
  assert.equal(competitive.game.players['a'], undefined)

  // Cooperative: shared board, both players see identical state, no winner.
  const cooperative = {
    code: 'DEF456', breakoutMode: 'cooperative', phase: 'lobby',
    players: [{ id: 'c', name: 'Cara' }, { id: 'd', name: 'Dan' }],
  }
  startBreakout(cooperative)
  assert.equal(cooperative.game.mode, 'cooperative')
  const shared = breakoutView(cooperative, cooperative.players[0])
  assert.deepEqual(shared, breakoutView(cooperative, cooperative.players[1]))
  assert.equal(shared.winner, null)

  // Cara's input advances the shared board; Dan sees the same state.
  breakoutAction(cooperative, cooperative.players[0], {
    type: 'breakout-input', paddle: 360, launch: true,
  })
  const afterC = breakoutView(cooperative, cooperative.players[0])
  const afterD = breakoutView(cooperative, cooperative.players[1])
  assert.equal(afterC.status, 'playing')
  assert.deepEqual(afterC, afterD)

  // Clearing the shared wall does not declare a winner in co-op.
  afterC.bricks.forEach((brick) => { brick.alive = false })
  breakoutAction(cooperative, cooperative.players[0], { type: 'breakout-input', paddle: 360 })
  assert.equal(cooperative.game.winner, null)
  assert.equal(cooperative.game.shared.level, 2)
  assert.equal(breakoutView(cooperative, cooperative.players[0]).winner, null)

  // Invalid input is rejected.
  assert.throws(() => breakoutAction(competitive, competitive.players[1], {
    type: 'breakout-input', paddle: NaN,
  }), /valid position/)

  // Unknown action is rejected.
  assert.throws(() => breakoutAction(cooperative, cooperative.players[0], {
    type: 'not-a-breakout-move',
  }), /Unknown Breakout move/)
})
