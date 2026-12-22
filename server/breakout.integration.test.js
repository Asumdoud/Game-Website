import test from 'node:test'
import assert from 'node:assert/strict'
import { startBreakout, breakoutAction, breakoutView, breakoutLeave } from './games/breakout.js'

test('private Breakout rooms enforce start, board privacy, shared co-op, restart, leave and input validation', () => {
  const single = { code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby', players: [{ id: 'a' }] }
  assert.throws(() => startBreakout(single), /Invite one friend to begin/)
  assert.equal(single.phase, 'lobby')

  const competitive = {
    code: 'ABC123', breakoutMode: 'competitive', phase: 'lobby',
    players: [{ id: 'a', name: 'Alice' }, { id: 'b', name: 'Bob' }],
  }
  startBreakout(competitive)
  const viewA = breakoutView(competitive, competitive.players[0])
  const viewB = breakoutView(competitive, competitive.players[1])
  assert.equal(competitive.phase, 'playing')
  assert.equal(viewA.winner, null)
  assert.equal(viewB.winner, null)
  breakoutAction(competitive, competitive.players[0], {
    type: 'breakout-input', paddle: 360, launch: true,
  })
  assert.equal(breakoutView(competitive, competitive.players[0]).status, 'playing')
  assert.equal(breakoutView(competitive, competitive.players[1]).status, 'ready')

  const alice = breakoutView(competitive, competitive.players[0])
  alice.bricks.forEach((brick) => { brick.alive = false })
  breakoutAction(competitive, competitive.players[0], { type: 'breakout-input', paddle: 360 })
  assert.equal(competitive.game.winner, 'a')
  assert.equal(breakoutView(competitive, competitive.players[1]).winner, 'a')

  breakoutAction(competitive, competitive.players[0], { type: 'breakout-restart' })
  const restarted = breakoutView(competitive, competitive.players[0])
  assert.equal(restarted.status, 'ready')
  assert.equal(restarted.score, 0)
  assert.equal(restarted.lives, 3)
  assert.equal(restarted.level, 1)
  breakoutLeave(competitive, competitive.players[0])
  assert.equal(competitive.game.players.a, undefined)

  assert.throws(() => breakoutAction(competitive, competitive.players[1], {
    type: 'breakout-input', paddle: NaN,
  }), /valid position/)

  const cooperative = {
    code: 'DEF456', breakoutMode: 'cooperative', phase: 'lobby',
    players: [{ id: 'c', name: 'Cara' }, { id: 'd', name: 'Dan' }],
  }
  startBreakout(cooperative)
  assert.deepEqual(
    breakoutView(cooperative, cooperative.players[0]),
    breakoutView(cooperative, cooperative.players[1]),
  )
  breakoutAction(cooperative, cooperative.players[0], {
    type: 'breakout-input', paddle: 360, launch: true,
  })
  assert.deepEqual(
    breakoutView(cooperative, cooperative.players[0]),
    breakoutView(cooperative, cooperative.players[1]),
  )
  assert.equal(cooperative.game.winner, null)
})
