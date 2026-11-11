import { randomUUID } from 'node:crypto'
import { createTrafficRun, advanceTraffic, publicTrafficRun } from '../../shared/traffic-rules.mjs'

export function startTraffic(room, now = Date.now()) {
  if (room.players.length < 2) throw Error('Invite at least one friend to start a race or team route.')
  const seed = randomUUID()
  room.game = {
    matchId: randomUUID(), mode: room.trafficMode || 'competitive', seed,
    team: createTrafficRun(seed, now),
    runs: Object.fromEntries(room.players.map((p) => [p.id, createTrafficRun(seed, now)])),
  }
  room.players.forEach((p) => { p.score = 0 })
  room.phase = 'playing'
}
function finishTraffic(room) {
  const g = room.game
  if (g.mode === 'cooperative') {
    if (g.team.finishedAt !== null) room.phase = 'finished'
  } else if (room.players.every((p) => g.runs[p.id]?.finishedAt !== null)) room.phase = 'finished'
}
export function trafficView(room, player, now = Date.now()) {
  const g = room.game
  return {
    matchId: g.matchId, mode: g.mode, serverNow: now,
    run: publicTrafficRun(g.mode === 'cooperative' ? g.team : g.runs[player.id]),
    standings: room.players.map((p) => {
      const run = g.runs[p.id]
      return { playerId: p.id, stage: run.stage, done: run.finishedAt !== null,
        elapsed: run.finishedAt === null ? null : run.finishedAt - run.startedAt, moves: run.moves }
    }),
  }
}
export function trafficAction(room, player, data, now = Date.now()) {
  const g = room.game
  if (room.phase !== 'playing' || data.matchId !== g.matchId) throw Error('This route has changed.')
  const run = g.mode === 'cooperative' ? g.team : g.runs[player.id]
  if (!run || data.revision !== run.revision) throw Error('The board has changed. Try your move again.')
  const next = advanceTraffic(run, data, now)
  if (g.mode === 'cooperative') {
    g.team = next
    if (data.type === 'traffic-move') player.score++
  } else {
    g.runs[player.id] = next
    player.score = next.splits.length
  }
  finishTraffic(room)
}
export function trafficLeave(room, player) {
  delete room.game.runs[player.id]
  finishTraffic(room)
}
