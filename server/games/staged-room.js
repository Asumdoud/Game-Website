import { randomUUID } from 'node:crypto'
import { publicRouteRun, routeElapsed } from '../../shared/staged-run.mjs'
export function stagedRoom({ createRun, advanceRun, modeKey, moveType, tickRun, createRunOptions }) {
  function start(room, now = Date.now()) {
    if (room.players.length < 2) throw Error('Invite at least one friend to start a race or team route.')
    const seed = randomUUID()
    const options = createRunOptions?.(room)
    const makeRun = () => options === undefined ? createRun(seed, now) : createRun(seed, now, options)
    room.game = { matchId: randomUUID(), mode: room[modeKey] || 'competitive', seed, team: makeRun(), runs: Object.fromEntries(room.players.map((p) => [p.id, makeRun()])) }
    room.players.forEach((p) => { p.score = 0 }); room.phase = 'playing'
  }
  function finish(room) {
    const g = room.game
    if (g.mode === 'cooperative' ? g.team.finishedAt !== null : room.players.every((p) => g.runs[p.id]?.finishedAt != null)) room.phase = 'finished'
  }
  function view(room, player, now = Date.now()) {
    const g = room.game
    return { matchId: g.matchId, mode: g.mode, serverNow: now, run: publicRouteRun(g.mode === 'cooperative' ? g.team : g.runs[player.id]),
      standings: room.players.map((p) => { const run = g.runs[p.id]; return { playerId: p.id, stage: run.stage, done: run.finishedAt !== null, elapsed: run.finishedAt === null ? null : routeElapsed(run), moves: run.moves } }) }
  }
  function action(room, player, data, now = Date.now()) {
    if (tickRun) tick(room, now)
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
  function tick(room, now = Date.now()) {
    if (!tickRun || !room.game || room.phase !== 'playing') return false
    const g = room.game; let changed = false
    if (g.mode === 'cooperative') {
      const result = tickRun(g.team, now)
      if (result.changed) { g.team = result.run; changed = true }
    } else for (const p of room.players) {
      const result = tickRun(g.runs[p.id], now)
      if (result.changed) { g.runs[p.id] = result.run; p.score = result.run.splits.length; changed = true }
    }
    finish(room)
    return changed
  }
  return { start, view, action, leave, tick }
}
