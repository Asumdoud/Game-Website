import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createAccessGate } from './access.js'
import { registerBandle } from './games/bandle.js'
import { safeArchivePath } from './games/music-library.js'
import { BANDLE_ROLES } from '../shared/bandle-rules.mjs'

function silenceWav(seconds = 12.5, sampleRate = 8000) {
  const dataBytes = seconds * sampleRate * 2
  const wav = Buffer.alloc(44 + dataBytes)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + dataBytes, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(dataBytes, 40)
  return wav
}

test('Bandle catalog and private clips require club sign-in and support byte ranges', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'bandle-media-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const trackDirectory = join(root, 'Stems', 'Sample')
  mkdirSync(trackDirectory, { recursive: true })
  for (const role of BANDLE_ROLES) writeFileSync(join(trackDirectory, `${role}.wav`), silenceWav())
  const catalog = [{
    id: 'sample-track',
    name: 'Sample Track',
    artist: 'Fixture Artist',
    genres: ['Indie'],
    timeline: { durationSeconds: 12.5 },
    roles: Object.fromEntries(BANDLE_ROLES.map((role) => [role, { file: `Stems/Sample/${role}.wav` }])),
  }]
  const app = express()
  const gate = createAccessGate({
    password: 'private-bandle-test',
    production: false,
    sessionFile: join(root, 'sessions.json'),
  })
  app.use(gate.middleware)
  const rooms = new Map()
  registerBandle(app, rooms, { archiveDirectory: root, catalog, allowedOrigins: ['http://localhost:5173'] })
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => server.closeAllConnections())
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`

  assert.equal((await fetch(`${base}/api/bandle/catalog`)).status, 401)
  assert.equal((await fetch(`${base}/api/bandle/solo/start`, { method: 'POST' })).status, 401)
  assert.equal((await fetch(`${base}/api/bandle/clip/${'a'.repeat(64)}`)).status, 401)
  assert.throws(() => safeArchivePath(root, '../secret.wav'), /Invalid media path/)
  const login = await fetch(`${base}/login`, {
    method: 'POST',
    body: new URLSearchParams({ username: 'Bandle Tester', password: 'private-bandle-test' }),
    redirect: 'manual',
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]

  const catalogResponse = await fetch(`${base}/api/bandle/catalog`, { headers: { cookie } })
  assert.match(catalogResponse.headers.get('cache-control'), /private/)
  const catalogBody = await catalogResponse.json()
  assert.deepEqual(catalogBody.tracks, [{ id: 'sample-track', name: 'Sample Track', artist: 'Fixture Artist', genres: ['Indie'] }])
  assert.equal(JSON.stringify(catalogBody).includes('Stems/'), false)
  const preflight = await fetch(`${base}/api/bandle/solo/start`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5173',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.match(preflight.headers.get('access-control-allow-methods'), /POST/)
  const rejectedPreflight = await fetch(`${base}/api/bandle/solo/start`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://unapproved.example', 'Access-Control-Request-Method': 'POST' },
  })
  assert.equal(rejectedPreflight.status, 403)

  const noMatches = await fetch(`${base}/api/bandle/solo/start`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'layered',
      songOptions: { genres: ['Rock'] },
      eventId: 'bandle-media-no-match',
    }),
  })
  assert.equal(noMatches.status, 400)
  assert.deepEqual(await noMatches.json(), { error: 'No songs match these Bandle filters.' })

  const startResponse = await fetch(`${base}/api/bandle/solo/start`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'layered',
      songOptions: { artists: ['Fixture Artist'], genres: ['Indie'] },
      eventId: 'bandle-media-start',
    }),
  })
  assert.equal(startResponse.status, 200)
  const game = await startResponse.json()
  assert.equal(game.answer, null)
  assert.deepEqual(Object.keys(game.clips), ['drums'])
  assert.equal(JSON.stringify(game).includes('trackId'), false)

  const token = game.clips.drums.split('/').at(-1)
  const clip = await fetch(`${base}/api/bandle/clip/${token}`, {
    headers: { cookie, Range: 'bytes=0-43' },
  })
  assert.equal(clip.status, 206)
  assert.equal(clip.headers.get('content-type'), 'audio/wav')
  assert.equal(clip.headers.get('content-range').startsWith('bytes 0-43/'), true)
  assert.equal((await clip.arrayBuffer()).byteLength, 44)
  assert.match(clip.headers.get('cache-control'), /private/)

  const invalidRange = await fetch(`${base}/api/bandle/clip/${token}`, {
    headers: { cookie, Range: 'bytes=999999999-' },
  })
  assert.equal(invalidRange.status, 416)
  assert.equal((await fetch(`${base}/api/bandle/clip/${'a'.repeat(64)}`, { headers: { cookie } })).status, 404)
})
