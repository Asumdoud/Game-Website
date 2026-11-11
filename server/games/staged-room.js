import { randomUUID } from 'node:crypto'
import { publicRouteRun } from '../../shared/staged-run.mjs'
export function stagedRoom({ createRun, advanceRun, modeKey, moveType }) {
  function start(room, now = Date.now()) {
    if (room.players.length < 2) throw Error('Invite at least one friend to start a race or team route.')
    const seed = randomUUID()
    room.game = { matchId: randomUUID(), mode: room[modeKey] || 'competitive', seed, team: createRun(seed, now), runs: Object.fromEntries(room.players.map((p) => [p.id, createRun(seed, now)])) }
    room.players.forEach((p) => { p.score = 0 }); room.phase = 'playing'
  }
  function finish(room) {
    const g = room.game
    if (g.mode === 'cooperative' ? g.team.finishedAt !== null : room.players.every((p) => g.runs[p.id]?.finishedAt != null)) room.phase = 'finished'
  }
  function view(room, player, now = Date.now()) {
    const g = room.game
    return { matchId: g.matchId, mode: g.mode, serverNow: now, run: publicRouteRun(g.mode === 'cooperative' ? g.team : g.runs[player.id]),
      standings: room.players.map((p) => { const run = g.runs[p.id]; return { playerId: p.id, stage: run.stage, done: run.finishedAt !== null, elapsed: run.finishedAt === null ? null : run.finishedAt - run.startedAt, moves: run.moves } }) }
  }
  function action(room, player, data, now = Date.now()) {
    const g = room.game
    if (room.phase !== 'playing' || data.matchId !== g.matchId) throw Error('This route has changed.')
    const run = g.mode === 'cooperative' ? g.team : g.runs[player.id]
    if (!run || data.revision !== run.revision) throw Error('The board has changed. Try your move again.')
    const next = advanceRun(run, data, now)
    if (g.mode === 'cooperative') { g.team = next; if (data.type === moveType) player.score++ }
    else { g.runs[player.id] = next; player.score = next.splits.length }
    finish(room)
  }
  function leave(room, player) { delete room.game.runs[player.id]; finish(room) }
  return { start, view, action, leave }
}
