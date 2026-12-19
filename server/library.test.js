import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import express from 'express'
import { createAccessGate } from './access.js'
import { registerLibrary } from './library.js'
import { validateChart } from '../shared/rhythm-rules.mjs'
test('copied club recordings stay behind the access gate and support seeking/charts', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'club-library-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const manifest = JSON.parse(
    await readFile(new URL('../private-media/manifest.json', import.meta.url), 'utf8'),
  )
  assert.equal(manifest.tracks.length, 8)
  for (const track of manifest.tracks) {
    const data = await readFile(new URL('../private-media/audio/' + track.file, import.meta.url))
    assert.equal(data.length, track.bytes)
    assert.equal(createHash('sha256').update(data).digest('hex'), track.sha256)
    assert.ok(data.length < 50 * 1024 * 1024)
  }
  const app = express(),
    gate = createAccessGate({ password: 'private-library-test', production: false, sessionFile: join(dir, 'sessions') })
  app.use(gate.middleware)
  registerLibrary(app, { allowedOrigins: ['http://localhost:5173'] })
  const server = app.listen(0)
  await new Promise((r) => server.once('listening', r))
  t.after(() => server.closeAllConnections())
  t.after(() => server.close())
  const url = `http://127.0.0.1:${server.address().port}`
  assert.equal((await fetch(url + '/api/library/tracks')).status, 401)
  assert.equal((await fetch(url + '/api/library/audio/' + manifest.tracks[0].id)).status, 401)
  const login = await fetch(url + '/login', {
      method: 'POST',
      body: new URLSearchParams({ username: 'Library Tester', password: 'private-library-test' }),
      redirect: 'manual',
    }),
    cookie = login.headers.get('set-cookie').split(';')[0]
  const response = await fetch(url + '/api/library/tracks', { headers: { cookie } }),
    body = await response.json()
  assert.equal(body.tracks.length, 8)
  assert.equal(body.tracks[0].file, undefined)
  assert.equal(body.tracks[0].sha256, undefined)
  const search = await (
    await fetch(url + '/api/library/tracks?q=queen', { headers: { cookie } })
  ).json()
  assert.equal(search.tracks.length, 3)
  const stream = await fetch(url + '/api/library/audio/' + body.tracks[0].id, {
    headers: { cookie, Range: 'bytes=0-3' },
  })
  assert.equal(stream.status, 206)
  assert.equal((await stream.arrayBuffer()).byteLength, 4)
  assert.match(stream.headers.get('cache-control'), /private/)
  const chart = validateChart(
    await (
      await fetch(url + '/api/library/chart/' + body.tracks[0].id, { headers: { cookie } })
    ).json(),
  )
  assert.ok(chart.notes.length > 100)
  assert.equal(
    (
      await fetch(url + '/api/library/tracks', {
        headers: { cookie, Origin: 'https://unapproved.example' },
      })
    ).status,
    403,
  )
  assert.equal((await fetch(url + '/api/library/audio/bad!', { headers: { cookie } })).status, 400)
})
