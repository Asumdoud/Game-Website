import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { registerMediaRoutes } from './media.js'
import { formatTime, usesExclusiveAudio } from '../shared/media-rules.mjs'
async function listen(app) {
  const server = app.listen(0)
  await new Promise((r) => server.once('listening', r))
  return { server, url: `http://127.0.0.1:${server.address().port}` }
}
test('media proxy filters origins, hides credentials, passes range streams and validates ids', async (t) => {
  const id = '1234567890abcdef1234567890abcdef',
    secret = 'test-only-key',
    upstream = express()
  upstream.use((req, res, next) => {
    assert.equal(req.headers['x-emby-token'], secret)
    next()
  })
  upstream.get('/Items', (req, res) =>
    res.json({
      Items: [
        {
          Id: id,
          Name: 'Test track',
          Artists: ['Tester'],
          Album: 'Fixtures',
          RunTimeTicks: 25000000,
          Path: '/private/music.wav',
        },
      ],
    }),
  )
  upstream.get('/Audio/:id/stream', (req, res) => {
    assert.equal(req.headers.range, 'bytes=0-3')
    res
      .status(206)
      .set({
        'Content-Type': 'audio/wav',
        'Content-Range': 'bytes 0-3/8',
        'Accept-Ranges': 'bytes',
      })
      .send(Buffer.from('RIFF'))
  })
  const up = await listen(upstream)
  t.after(() => up.server.closeAllConnections())
  t.after(() => up.server.close())
  const app = express()
  registerMediaRoutes(app, { allowedOrigins: ['http://localhost:5173'], url: up.url, key: secret })
  const api = await listen(app)
  t.after(() => api.server.closeAllConnections())
  t.after(() => api.server.close())
  assert.equal(
    (
      await fetch(api.url + '/api/media/tracks', {
        headers: { Origin: 'https://unapproved.example' },
      })
    ).status,
    403,
  )
  const response = await fetch(api.url + '/api/media/tracks?q=Test', {
    headers: { Origin: 'http://localhost:5173' },
  })
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  const body = await response.json()
  assert.equal(body.tracks[0].duration, 2.5)
  assert.equal(body.tracks[0].Path, undefined)
  assert.ok(!JSON.stringify(body).includes(secret))
  const stream = await fetch(api.url + '/api/media/stream/' + id, {
    headers: { Range: 'bytes=0-3' },
  })
  assert.equal(stream.status, 206)
  assert.equal(await stream.text(), 'RIFF')
  assert.equal(stream.headers.get('content-range'), 'bytes 0-3/8')
  assert.equal((await fetch(api.url + '/api/media/stream/not-a-track')).status, 400)
})
test('unconfigured Jellyfin gives a useful error and audio games reserve their sound', async (t) => {
  const app = express()
  registerMediaRoutes(app, {})
  const api = await listen(app)
  t.after(() => api.server.closeAllConnections())
  t.after(() => api.server.close())
  assert.equal((await fetch(api.url + '/api/media/tracks')).status, 503)
  for (const id of ['songless', 'songless-multiplayer', 'bandle', 'layered', 'rhythm-plus'])
    assert.equal(usesExclusiveAudio(id), true)
  assert.equal(usesExclusiveAudio('snake'), false)
  assert.equal(
    usesExclusiveAudio('future-rhythm', [{ id: 'future-rhythm', audioFocus: 'exclusive' }]),
    true,
  )
  assert.equal(formatTime(75), '1:15')
  assert.equal(formatTime(Infinity), '0:00')
})
