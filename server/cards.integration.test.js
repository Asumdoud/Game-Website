import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const request = (s, event, data) =>
  new Promise((resolve, reject) =>
    s
      .timeout(3000)
      .emit(event, data, (error, result) => (error ? reject(error) : resolve(result))),
  )
async function until(fn) {
  for (let i = 0; i < 200; i++) {
    if (fn()) return
    await delay(20)
  }
  assert.fail('Card state timed out')
}
test('real card tables support private ordered plays, match end, solo bots, practice/rejoin and bot-only room cleanup', async (t) => {
  const listener = createServer()
  await new Promise((r) => listener.listen(0, r))
  const port = listener.address().port
  await new Promise((r) => listener.close(r))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(port), RECONNECT_GRACE_MS: '1200' },
  })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) break
    } catch {}
    await delay(20)
  }
  const sockets = []
  t.after(() => sockets.forEach((s) => s.disconnect()))
  async function connect() {
    const s = io(base, { reconnection: false })
    sockets.push(s)
    s.on('state', (v) => (s.state = v))
    await new Promise((r, j) => {
      s.once('connect', r)
      s.once('connect_error', j)
    })
    return s
  }
  const [a, b, c] = await Promise.all([connect(), connect(), connect()])
  const created = await request(a, 'create', { name: 'A', type: 'cards' })
  await until(() => a.state?.phase === 'lobby')
  assert.deepEqual(a.state.enabled, ['pyx-live-2'])
  assert.equal(a.state.cardOptions.target, 0)
  assert.equal(a.state.packs.filter((p) => p.collection === 'xyzzy-live').length, 52)
  assert.equal(a.state.packs.filter((p) => p.collection === 'xyzzy-archive').length, 42)
  const allLive = a.state.packs.filter((p) => p.collection === 'xyzzy-live').map((p) => p.id)
  const catalogUrl = base + '/api/cards/catalog?' + new URLSearchParams({ packs: allLive.join(','), type: 'black' })
  const catalogResponse = await fetch(catalogUrl, { headers: { Origin: 'http://localhost:5173' } })
  assert.equal(catalogResponse.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.equal(catalogResponse.headers.get('access-control-allow-credentials'), 'true')
  assert.equal((await fetch(catalogUrl, { headers: { Origin: 'https://uninvited.invalid' } })).status, 403)
  const catalog = await catalogResponse.json()
  assert.equal(catalog.blackCount, 618)
  assert.equal(catalog.whiteCount, 2545)
  assert.equal(catalog.cards.length, 40)
  assert.equal(catalog.cards[0].id, undefined)
  assert.ok((await fetch(base + '/api/cards/catalog?packs=not-a-deck')).status === 400)
  await request(b, 'join', { name: 'B', code: created.code })
  await request(c, 'join', { name: 'C', code: created.code })
  assert.ok((await request(b, 'action', { type: 'card-bots', count: 1 })).error)
  await request(a, 'action', {
    type: 'card-options',
    options: { mode: 'classic', target: 1, packingHeat: false, meritocracy: false },
  })
  await request(a, 'action', { type: 'start' })
  await until(() => c.state?.phase === 'submit')
  assert.equal(a.state.game.hand.length, 10)
  assert.ok(b.state.game.hand.length >= 10)
  assert.equal(a.state.players[1].hand, undefined)
  assert.equal(a.state.game.drawPile, undefined)
  const oldRound = a.state.game.roundId
  assert.ok((await request(b, 'action', { type: 'submit', roundId: oldRound, cardIds: b.state.game.hand.slice(0, b.state.game.pick).map((c) => c.id) })).error)
  assert.ok(!(await request(a, 'action', { type: 'temporary-choice', roundId: oldRound, allow: false })).error)
  for (const s of [b, c])
    await request(s, 'action', {
      type: 'submit',
      roundId: oldRound,
      cardIds: s.state.game.hand
        .slice(0, s.state.game.pick)
        .reverse()
        .map((c) => c.id),
    })
  await until(() => a.state.phase === 'judge')
  assert.ok(a.state.game.submissions.every((s) => s.playerId === undefined))
  await request(a, 'action', {
    type: 'judge',
    roundId: oldRound,
    submissionId: a.state.game.submissions[0].id,
  })
  await until(() => c.state.phase === 'finished')
  assert.equal(
    c.state.players.reduce((n, p) => n + p.score, 0),
    1,
  )
  assert.ok(c.state.game.championName)
  assert.ok((await request(a, 'action', { type: 'next', roundId: oldRound })).error)
  const data = await (await fetch(base + '/api/cards/packs/classic')).json()
  assert.equal(data.answers.length, 500)
  assert.equal(data.license, 'CC BY-NC-SA2.0')
  const xyzzy = await (await fetch(base + '/api/cards/packs/pyx-235')).json()
  assert.equal(xyzzy.prompts.length, 70)
  assert.equal(xyzzy.answers.length, 230)
  assert.equal(xyzzy.license, 'CC BY-NC-SA3.0')
  const solo = await connect(),
    soloRoom = await request(solo, 'create', { name: 'Solo', type: 'cards' })
  await request(solo, 'action', { type: 'card-bots', count: 2 })
  await request(solo, 'action', {
    type: 'card-options',
    options: { mode: 'classic', target: 1 },
  })
  await request(solo, 'action', { type: 'start' })
  await until(() => solo.state?.phase === 'submit')
  assert.ok(!(await request(solo, 'action', { type: 'temporary-choice', roundId: solo.state.game.roundId, allow: false })).error)
  await until(() => solo.state?.phase === 'judge')
  assert.equal(solo.state.players.filter((p) => p.bot).length, 2)
  await request(solo, 'action', {
    type: 'judge',
    roundId: solo.state.game.roundId,
    submissionId: solo.state.game.submissions[0].id,
  })
  await until(() => solo.state.phase === 'finished')
  solo.disconnect()
  const again = await connect()
  await request(again, 'join', { code: soloRoom.code, token: soloRoom.token })
  await until(() => again.state?.phase === 'finished')
  assert.equal(again.state.players.length, 3)
  assert.equal(again.state.game.champion, solo.state.game.champion)
  await new Promise((r) => again.emit('leave', r))
  const guest = await connect()
  assert.equal(
    (await request(guest, 'join', { code: soloRoom.code, name: 'Guest' })).error,
    'Room not found.',
  )
  const practice = await request(guest, 'create', { type: 'cards', name: 'Practice' })
  await request(guest, 'action', {
    type: 'card-options',
    options: { mode: 'practice', target: 7 },
  })
  await request(guest, 'action', { type: 'start' })
  await until(() => guest.state?.phase === 'practice')
  const triple = guest.state.game.practicePrompts.find((p) => p.pick === 3)
  await request(guest, 'action', {
    type: 'practice-prompt',
    roundId: guest.state.game.roundId,
    promptId: triple.id,
  })
  await until(() => guest.state.game.pick === 3)
  assert.equal(guest.state.game.hand.length, 12)
  const cardIds = guest.state.game.hand.slice(0, 3).map((c) => c.id)
  await request(guest, 'action', {
    type: 'practice-preview',
    roundId: guest.state.game.roundId,
    cardIds,
  })
  await until(() => guest.state.game.preview?.length === 3)
  assert.equal(guest.state.players[0].score, 0)
  const blocked = await connect()
  assert.match(
    (await request(blocked, 'join', { code: practice.code, name: 'Unexpected friend' })).error,
    /Practice is a solo/,
  )
  guest.disconnect()
  const resume = await connect()
  await request(resume, 'join', { code: practice.code, token: practice.token })
  await until(() => resume.state?.phase === 'practice')
  assert.equal(resume.state.game.preview.length, 3)
})
