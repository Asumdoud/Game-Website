import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
import { huntSolutions } from '../shared/word-hunt-rules.mjs'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const request = (s, event, data) => new Promise((resolve, reject) => {
  const done = (err, v) => err ? reject(err) : resolve(v)
  if (event === 'leave') s.timeout(3000).emit(event, done)
  else s.timeout(3000).emit(event, data, done)
})
async function until(fn, timeout = 5000) { const end = Date.now() + timeout; while (Date.now() < end) { if (fn()) return; await delay(15) } assert.fail('Word Hunt state timed out') }
test('real Word Hunt clients enforce private race/shared co-op, host transfer, token reconnect and new-round isolation', { timeout: 20000 }, async (t) => {
  const listener = createServer(); await new Promise((r) => listener.listen(0, r)); const port = listener.address().port; await new Promise((r) => listener.close(r))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(port), RECONNECT_GRACE_MS: '2000', SONGLESS_EXTERNAL_CATALOG: '0' },
  })
  t.after(() => child.kill()); const base = `http://localhost:${port}`
  for (let n = 0; n < 200; n++) { try { if ((await fetch(base + '/health')).ok) break } catch {} await delay(20) }
  const sockets = []; t.after(() => sockets.forEach((s) => s.disconnect()))
  async function connect() { const s = io(base, { reconnection: false }); sockets.push(s); s.on('state', (v) => { s.state = v }); await new Promise((r, j) => { s.once('connect', r); s.once('connect_error', j) }); return s }
  const a = await connect(), b = await connect(), outsider = await connect()
  const created = await request(a, 'create', { type: 'word-hunt', name: 'Alice' })
  assert.match((await request(a, 'action', { type: 'start' })).error, /friend/)
  await request(b, 'join', { code: created.code, name: 'Bob' })
  assert.ok((await request(b, 'action', { type: 'hunt-options', mode: 'cooperative' })).error)
  await request(a, 'action', { type: 'start' }); await until(() => [a, b].every((s) => s.state?.phase === 'playing'))
  const old = a.state.game.matchId, first = [...huntSolutions(a.state.game.run.board)][0]
  const sampledTime = a.state.game.serverNow, deadlineBeforeTick = a.state.game.run.deadline
  await until(() => a.state.game.serverNow > sampledTime + 500)
  assert.equal(a.state.game.run.deadline, deadlineBeforeTick)
  assert.deepEqual(a.state.game.run.board, b.state.game.run.board)
  const send = (s, path) => request(s, 'action', { type: 'hunt-word', path, layout: s.state.game.run.layout, matchId: s.state.game.matchId, score: 999999 })
  assert.equal((await send(a, first[1])).error, undefined); await until(() => a.state.game.run.found.length === 1)
  assert.equal(b.state.game.run.found.length, 0)
  assert.ok(b.state.game.standings.every((s) => !s.found))
  assert.ok((await request(outsider, 'join', { code: created.code, name: 'Late' })).error)
  await request(a, 'action', { type: 'lobby' }); await request(a, 'action', { type: 'hunt-options', mode: 'cooperative' }); await request(a, 'action', { type: 'start' })
  await until(() => [a, b].every((s) => s.state?.game?.mode === 'cooperative'))
  assert.ok((await request(a, 'action', { type: 'hunt-word', path: first[1], layout: 0, matchId: old })).error)
  const words = [...huntSolutions(a.state.game.run.board)]
  const results = await Promise.all([send(a, words[0][1]), send(b, words[0][1])])
  assert.equal(results.filter((r) => r.error).length, 1)
  await until(() => [a, b].every((s) => s.state.game.run.found.length === 1))
  assert.equal((await send(b, words[1][1])).error, undefined)
  await until(() => a.state.game.run.found.length === 2)
  const deadline = a.state.game.run.deadline
  a.disconnect(); await until(() => b.state.hostId === b.state.me)
  const back = await connect(); await request(back, 'join', { code: created.code, token: created.token }); await until(() => back.state?.game?.run?.found.length === 2)
  assert.equal(back.state.me, a.state.me); assert.equal(back.state.game.run.deadline, deadline)
  const stale = { type: 'hunt-word', path: words[2][1], layout: 0, matchId: back.state.game.matchId }
  await request(b, 'action', { type: 'hunt-shuffle', layout: 0, matchId: b.state.game.matchId }); await until(() => back.state.game.run.layout === 1)
  assert.ok((await request(back, 'action', stale)).error)
  await request(back, 'leave'); await until(() => b.state.game.standings.some((s) => s.left))
  assert.equal(b.state.game.run.found.length, 2)
  await request(b, 'leave')
  assert.equal((await request(outsider, 'join', { code: created.code, name: 'Late' })).error, 'Room not found.')
})
