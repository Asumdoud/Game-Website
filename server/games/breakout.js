import { createBreakout, breakoutStep } from '../../shared/breakout-rules.mjs'

export function startBreakout(room) {
  if (room.players.length < 2) throw Error('Invite one friend to begin.')
  room.game = {
    mode: room.breakoutMode,
    players: Object.fromEntries(room.players.map((p) => [p.id, createBreakout(p.id)])),
    shared: createBreakout(room.code),
    winner: null,
  }
  room.phase = 'playing'
}
export function breakoutAction(room, player, data) {
  if (data.type === 'breakout-restart') {
    if (room.game.mode === 'cooperative') room.game.shared = createBreakout(room.code)
    else room.game.players[player.id] = createBreakout(player.id)
  } else if (data.type === 'breakout-input') {
    if (!Number.isFinite(data.paddle)) throw Error('Move the paddle with a valid position.')
    if (room.game.mode === 'cooperative') {
      room.game.shared = breakoutStep(room.game.shared, data, 1)
    } else {
      const { wallCleared, ...nextPlayer } = breakoutStep(room.game.players[player.id], data, 1)
      room.game.players[player.id] = nextPlayer
      if (wallCleared) room.game.winner = player.id
    }
  } else throw Error('Unknown Breakout move.')
}
export function breakoutView(room, player) {
  return room.game.mode === 'cooperative'
    ? { mode: room.game.mode, ...room.game.shared, winner: room.game.winner }
    : { mode: room.game.mode, ...room.game.players[player.id], winner: room.game.winner }
}
export function breakoutLeave(room, player) {
  if (room.game) delete room.game.players[player.id]
}
