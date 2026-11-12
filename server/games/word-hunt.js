import { randomUUID } from 'node:crypto'
import { createHuntRun, advanceHunt, finishHunt, publicHuntRun } from '../../shared/word-hunt-rules.mjs'

export function startWordHunt(room, now = Date.now()) {
  if (room.players.length < 2) throw Error('Invite one friend to begin.')
  const seed = randomUUID(), shared = createHuntRun(seed, now)
  room.players.forEach((p) => { p.score = 0 })
  room.game = { matchId: randomUUID(), mode: room.huntMode || 'competitive', shared, lastClockAt: now,
    runs: Object.fromEntries(room.players.map((p) => [p.id, createHuntRun(seed, now)])),
    entries: room.players.map((p) => ({ playerId: p.id, name: p.name, score: 0, words: 0, left: false })) }
  room.phase = 'playing'
}
export function wordHuntTick(room, now = Date.now()) {
  if (room.phase !== 'playing') return false
  const g = room.game
  if (now < g.shared.deadline) {
    // Refresh offset samples after background-tab throttling, even if nobody submits.
    if (now - g.lastClockAt < 1000) return false
    g.lastClockAt = now
    return true
  }
  g.shared = finishHunt(g.shared, now)
  for (const id of Object.keys(g.runs)) g.runs[id] = finishHunt(g.runs[id], now)
  room.phase = 'finished'
  return true
}
export function wordHuntAction(room, player, data, now = Date.now()) {
  const g = room.game
  if (room.phase !== 'playing' || data.matchId !== g.matchId) throw Error('This round is no longer active.')
  const run = g.mode === 'cooperative' ? g.shared : g.runs[player.id]
  if (!run || data.layout !== run.layout) throw Error('The board shuffled. Trace your word again.')
  const next = advanceHunt(run, data, now), gained = next.score - run.score
  if (g.mode === 'cooperative') g.shared = next
  else g.runs[player.id] = next
  if (gained) {
    player.score += gained
    const entry = g.entries.find((e) => e.playerId === player.id)
    entry.score += gained; entry.words++
  }
}
export function wordHuntView(room, player, now = Date.now()) {
  const g = room.game
  return { matchId: g.matchId, mode: g.mode, serverNow: now,
    run: publicHuntRun(g.mode === 'cooperative' ? g.shared : g.runs[player.id]),
    standings: g.entries.map((e) => ({ ...e, ...(room.phase === 'finished' && g.mode === 'competitive' ? { found: g.runs[e.playerId].found } : {}) })) }
}
export function wordHuntLeave(room, player) {
  const entry = room.game?.entries.find((e) => e.playerId === player.id)
  if (entry) entry.left = true
}
