import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
import { tilePlacements } from '../shared/tile-fit-rules.mjs'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const request = (s, event, data) => new Promise((resolve, reject) => { const done = (err, v) => err ? reject(err) : resolve(v); if (event === 'leave') s.timeout(3000).emit(event, done); else s.timeout(3000).emit(event, data, done) })
async function until(fn, timeout = 5000) { const end = Date.now() + timeout; while (Date.now() < end) { if (fn()) return; await delay(15) } assert.fail('Tile Fit state timed out') }
test('real Tile Fit clients finish races/shared co-op with privacy, stale-move rejection, host/rejoin/restart and cleanup', { timeout: 30000 }, async (t) => {
  const listener = createServer(); await new Promise((r) => listener.listen(0, r)); const port = listener.address().port; await new Promise((r) => listener.close(r))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(port), RECONNECT_GRACE_MS: '2000', SONGLESS_EXTERNAL_CATALOG: '0' },
  }); t.after(() => child.kill())
  const base = `http://localhost:${port}`
  for (let n = 0; n < 200; n++) { try { if ((await fetch(base + '/health')).ok) break } catch {} await delay(20) }
  const sockets = []; t.after(() => sockets.forEach((s) => s.disconnect()))
  async function connect() { const s = io(base, { reconnection: false }); sockets.push(s); s.on('state', (v) => { s.state = v }); await new Promise((r, j) => { s.once('connect', r); s.once('connect_error', j) }); return s }
  const a = await connect(), b = await connect(), outsider = await connect()
  const created = await request(a, 'create', { type: 'tile-fit', name: 'Alice' })
  assert.match((await request(a, 'action', { type: 'start' })).error, /friend/)
  await request(b, 'join', { code: created.code, name: 'Bob' })
  assert.ok((await request(b, 'action', { type: 'tile-options', mode: 'cooperative' })).error)
  await request(a, 'action', { type: 'start' }); await until(() => [a, b].every((s) => s.state?.phase === 'playing'))
  const oldMatch = a.state.game.matchId
  function moveFor(s) { const g = s.state.game, p = g.run.tray.find((p) => tilePlacements(g.run.board, p.cells).length), [row, col] = tilePlacements(g.run.board, p.cells)[0]; return { type: 'tile-place', pieceId: p.id, row, col, revision: g.run.revision, matchId: g.matchId, score: 999999 } }
  async function play(s) { const revision = s.state.game.run.revision; assert.equal((await request(s, 'action', moveFor(s))).error, undefined); await until(() => s.state.game.run.revision > revision); await delay(20) }
  await play(a); assert.equal(b.state.game.run.moves, 0); assert.equal(b.state.game.runs, undefined); assert.equal(b.state.game.run.normalRng, undefined)
  assert.ok((await request(outsider, 'join', { code: created.code, name: 'Late' })).error)
  for (const s of [a, b]) while (s.state.game.run.endedAt === null) await play(s)
  await until(() => [a, b].every((s) => s.state.phase === 'finished'))
  assert.ok(a.state.game.standings.every((s) => s.done && !s.forfeit))
  await request(a, 'action', { type: 'lobby' }); await request(a, 'action', { type: 'tile-options', mode: 'cooperative' }); await request(a, 'action', { type: 'start' })
  await until(() => [a, b].every((s) => s.state.game?.mode === 'cooperative'))
  assert.ok((await request(a, 'action', { ...moveFor(a), matchId: oldMatch })).error)
  const simultaneous = moveFor(a), results = await Promise.all([request(a, 'action', simultaneous), request(b, 'action', simultaneous)])
  assert.equal(results.filter((r) => r.error).length, 1)
  await until(() => b.state.game.run.revision === 1)
  a.disconnect(); await until(() => b.state.hostId === b.state.me)
  const back = await connect(); await request(back, 'join', { code: created.code, token: created.token }); await until(() => back.state?.game?.run?.revision === 1)
  assert.equal(back.state.me, a.state.me)
  await play(b); await until(() => back.state.game.run.revision === 2)
  await request(back, 'leave'); await until(() => b.state.game.standings.some((s) => s.left))
  while (b.state.game.run.endedAt === null) await play(b)
  await until(() => b.state.phase === 'finished')
  assert.equal(b.state.game.run.score, b.state.game.standings.reduce((n, e) => n + e.score, 0))
  await request(b, 'leave'); assert.equal((await request(outsider, 'join', { code: created.code, name: 'Late' })).error, 'Room not found.')
})
