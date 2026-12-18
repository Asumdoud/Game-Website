import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io } from 'socket.io-client'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
test('production socket handshake requires the same friend-access session as HTTP', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-socket-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const portPicker = createServer()
  await new Promise((r) => portPicker.listen(0, r))
  const port = portPicker.address().port
  await new Promise((r) => portPicker.close(r))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CLUB_PASSWORD: 'private-socket-test',
      CLUB_SESSION_FILE: join(dir, 'sessions'),
      PORT: String(port),
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
  })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) break
    } catch {}
    await delay(20)
  }
  const locked = io(base, { reconnection: false, timeout: 2000 })
  t.after(() => locked.disconnect())
  await new Promise((r, j) => {
    locked.once('connect_error', r)
    locked.once('connect', () => j(Error('unauthenticated socket connected')))
  })
  const login = await fetch(base + '/login', {
    method: 'POST',
    body: new URLSearchParams({ password: 'private-socket-test' }),
    redirect: 'manual',
  })
  assert.match(login.headers.get('set-cookie'), /Secure/)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const client = io(base, { reconnection: false, extraHeaders: { Cookie: cookie } })
  t.after(() => client.disconnect())
  await new Promise((r, j) => {
    client.once('connect', r)
    client.once('connect_error', j)
  })
  const result = await new Promise((r) =>
    client.emit('create', { name: 'Friend', type: 'cards' }, r),
  )
  assert.ok(result.token)
  assert.match(result.code, /^[A-Z0-9]{6}$/)
  await new Promise((resolve) => client.emit('leave', resolve))
  const secondRoom = await new Promise((resolve) =>
    client.emit('create', { name: 'Friend', type: 'cards' }, resolve),
  )
  assert.ok(secondRoom.token)
  const closed = new Promise((resolve) => client.once('disconnect', resolve))
  await fetch(base + '/logout', {
    method: 'POST',
    headers: { Cookie: cookie },
    redirect: 'manual',
  })
  assert.equal(await closed, 'io server disconnect')
})
