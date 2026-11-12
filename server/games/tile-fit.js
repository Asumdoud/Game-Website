import { randomUUID } from 'node:crypto'
import { createTileRun, advanceTile, publicTileRun } from '../../shared/tile-fit-rules.mjs'
export function startTileFit(room, now = Date.now()) {
  if (room.players.length < 2) throw Error('Invite one friend to begin.')
  const seed = randomUUID()
  room.players.forEach((p) => { p.score = 0 })
  room.game = { matchId: randomUUID(), mode: room.tileMode || 'competitive', shared: createTileRun(seed, now), lastClockAt: now,
    runs: Object.fromEntries(room.players.map((p) => [p.id, createTileRun(seed, now)])),
    entries: room.players.map((p) => ({ playerId: p.id, name: p.name, score: 0, moves: 0, done: false, left: false, forfeit: false })) }
  room.phase = 'playing'
}
function finishRoom(room) {
  const g = room.game
  if (g.mode === 'cooperative' ? g.shared.endedAt !== null : g.entries.every((s) => s.done)) room.phase = 'finished'
}
export function tileFitAction(room, player, data, now = Date.now()) {
  const g = room.game, entry = g.entries.find((e) => e.playerId === player.id)
  if (room.phase !== 'playing' || data.matchId !== g.matchId || !entry || entry.done) throw Error('This run is no longer active.')
  const run = g.mode === 'cooperative' ? g.shared : g.runs[player.id]
  if (data.revision !== run.revision) throw Error('The board changed. Choose your placement again.')
  if (data.type === 'tile-forfeit' && g.mode === 'competitive') {
    g.runs[player.id] = { ...run, endedAt: now, reason: 'forfeit', revision: run.revision + 1 }
    entry.done = true; entry.forfeit = true; finishRoom(room); return
  }
  const next = advanceTile(run, data, now), gained = next.score - run.score
  if (g.mode === 'cooperative') g.shared = next
  else { g.runs[player.id] = next; entry.done = next.endedAt !== null }
  entry.score += gained; entry.moves++; player.score = entry.score
  finishRoom(room)
}
export function tileFitView(room, player, now = Date.now()) {
  const g = room.game
  return { matchId: g.matchId, mode: g.mode, serverNow: now, run: publicTileRun(g.mode === 'cooperative' ? g.shared : g.runs[player.id]), standings: g.entries.map((e) => ({ ...e })) }
}
export function tileFitLeave(room, player, now = Date.now()) {
  const g = room.game, entry = g?.entries.find((e) => e.playerId === player.id)
  if (!entry) return
  entry.left = true
  if (g.mode === 'competitive' && !entry.done) { entry.done = true; entry.forfeit = true; g.runs[player.id] = { ...g.runs[player.id], endedAt: now, reason: 'forfeit' }; finishRoom(room) }
}
export function tileFitTick(room, now = Date.now()) {
  if (room.phase !== 'playing' || now - room.game.lastClockAt < 1000) return false
  room.game.lastClockAt = now; return true
}
