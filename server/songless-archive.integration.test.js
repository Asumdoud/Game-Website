import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import express from 'express'
import { createAccessGate } from './access.js'
import { registerLibrary } from './library.js'
import { renderSonglessTrack } from './games/songless.js'
import { loadMusicLibrary } from './games/music-library.js'
import { filterSongs } from '../shared/songless-rules.mjs'

function wav(seconds = 2, sampleRate = 8000) {
  const dataBytes = seconds * sampleRate * 2
  const data = Buffer.alloc(44 + dataBytes)
  data.write('RIFF', 0)
  data.writeUInt32LE(36 + dataBytes, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(sampleRate, 24)
  data.writeUInt32LE(sampleRate * 2, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(dataBytes, 40)
  return data
}

test('incomplete archive originals reach Songless and lobby radio behind the sign-in gate', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'songless-archive-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const privateDirectory = join(root, 'private-media')
  const archiveDirectory = join(root, 'archive')
  mkdirSync(join(privateDirectory, 'audio'), { recursive: true })
  mkdirSync(join(archiveDirectory, 'Missing parts', 'Incomplete Song - Artist'), { recursive: true })
  writeFileSync(join(privateDirectory, 'audio', 'existing.wav'), wav())
  const archiveFile = join(archiveDirectory, 'Missing parts', 'Incomplete Song - Artist', 'Incomplete Song - Artist.wav')
  writeFileSync(archiveFile, wav())
  writeFileSync(join(privateDirectory, 'manifest.json'), JSON.stringify({
    tracks: [{ id: 'existing-song', name: 'Existing Song', artist: 'The Band', file: 'existing.wav', duration: 2, sha256: 'private-hash' }],
  }))
  writeFileSync(join(privateDirectory, 'songless-metadata.json'), JSON.stringify({
    tracks: [{ id: 'existing-song', name: 'Existing Song', artist: 'The Band', year: 2000, genres: ['rock'], cleanVerified: true, hit: true, difficulty: 2 }],
  }))
  writeFileSync(join(archiveDirectory, 'archive-manifest.json'), JSON.stringify({ tracks: [
    { id: 'archive-duplicate', name: 'Existing Song', artist: 'The Band', file: 'Stems/Existing/Original.wav', sha256: 'different-hash', duration: 2, contentType: 'audio/wav' },
    { id: 'archive-incomplete', name: 'Incomplete Song', artist: 'Artist', file: 'Missing parts/Incomplete Song - Artist/Incomplete Song - Artist.wav', sha256: 'archive-hash', duration: 2, bytes: 32044, codec: 'wav', contentType: 'audio/wav', year: null, genres: [], cleanVerified: false, hit: false },
  ] }))

  const library = loadMusicLibrary({ privateDirectory, archiveDirectory })
  assert.deepEqual(library.map((track) => track.id), ['existing-song', 'archive-incomplete'])
  assert.equal(library[0].source, 'private')
  assert.equal(library[1].source, 'archive')
  assert.deepEqual(filterSongs(library, {}).map((track) => track.id), ['existing-song'])
  assert.deepEqual(filterSongs(library, { hitsOnly: false }).map((track) => track.id), ['existing-song', 'archive-incomplete'])
  const excerpt = await renderSonglessTrack(library[1], 0.5)
  assert.equal(excerpt.toString('ascii', 0, 4), 'RIFF')
  assert.equal(excerpt.readUInt32LE(24), 22050)
  assert.ok(Math.abs(excerpt.length - (44 + 22050)) <= 88)

  const app = express()
  const gate = createAccessGate({ password: 'private-songless-test', production: false, sessionFile: join(root, 'sessions.json') })
  app.use(gate.middleware)
  registerLibrary(app, { directory: privateDirectory, archiveDirectory })
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => server.closeAllConnections())
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}`
  assert.equal((await fetch(`${base}/api/library/tracks`)).status, 401)
  assert.equal((await fetch(`${base}/api/library/audio/archive-incomplete`)).status, 401)
  const login = await fetch(`${base}/login`, {
    method: 'POST',
    body: new URLSearchParams({ username: 'Songless Tester', password: 'private-songless-test' }),
    redirect: 'manual',
  })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  const response = await fetch(`${base}/api/library/tracks`, { headers: { cookie } })
  const body = await response.json()
  assert.deepEqual(body.tracks.map((track) => track.id), ['existing-song', 'archive-incomplete'])
  assert.equal(JSON.stringify(body).includes('Missing parts/'), false)
  assert.equal(JSON.stringify(body).includes('archive-hash'), false)
  const stream = await fetch(`${base}/api/library/audio/archive-incomplete`, {
    headers: { cookie, Range: 'bytes=0-3' },
  })
  assert.equal(stream.status, 206)
  assert.equal(await stream.text(), 'RIFF')
  assert.match(stream.headers.get('cache-control'), /private/)
})
