import { createReadStream } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseByteRange } from './media-response.js'
import { loadMusicLibrary, resolveMusicPath } from './games/music-library.js'
import { originAllowed } from '../shared/origin-rules.mjs'

async function sendPrivateAudio(req, res, track) {
  let filename
  try {
    filename = resolveMusicPath(track)
    const [root, realFile] = await Promise.all([realpath(track.root), realpath(filename)])
    if (!realFile.startsWith(`${root}${path.sep}`)) return res.status(404).end()
    const details = await stat(realFile)
    if (!details.isFile()) return res.status(404).end()
    const range = parseByteRange(req.headers.range, details.size)
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Content-Type', track.contentType || 'application/octet-stream')
    if (range?.invalid) {
      res.setHeader('Content-Range', `bytes */${details.size}`)
      return res.status(416).end()
    }
    if (range) {
      res.status(206)
      res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${details.size}`)
      res.setHeader('Content-Length', range.end - range.start + 1)
      return createReadStream(realFile, { start: range.start, end: range.end }).pipe(res)
    }
    res.setHeader('Content-Length', details.size)
    return createReadStream(realFile).pipe(res)
  } catch {
    return res.status(404).end()
  }
}

export function registerLibrary(
  app,
  {
    allowedOrigins = [],
    directory = fileURLToPath(new URL('../private-media', import.meta.url)),
    archiveDirectory = process.env.GAME_ARCHIVE_ROOT || '',
  } = {},
) {
  app.use('/api/library', (req, res, next) => {
    const origin = req.headers.origin
    if (!originAllowed(origin, allowedOrigins))
      return res.status(403).json({ error: 'This origin is not allowed.' })
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Cache-Control', 'private, no-store')
    next()
  })
  const library = () => loadMusicLibrary({ privateDirectory: directory, archiveDirectory })
  app.get('/api/library/tracks', (req, res) => {
    const query = String(req.query.q || '').toLowerCase().slice(0, 100)
    const tracks = library()
    res.json({
      tracks: tracks
        .filter((track) => `${track.name} ${track.artist}`.toLowerCase().includes(query))
        .map(({ id, name, artist, duration }) => ({ id, name, artist, duration })),
    })
  })
  app.get('/api/library/audio/:id', async (req, res) => {
    if (!/^[a-z0-9-]{1,100}$/.test(req.params.id)) return res.status(400).end()
    const track = library().find((item) => item.id === req.params.id)
    if (!track) return res.status(404).end()
    return sendPrivateAudio(req, res, track)
  })
  app.get('/api/library/chart/:id', async (req, res) => {
    if (!/^[a-z0-9-]{1,100}$/.test(req.params.id)) return res.status(400).end()
    try {
      const chart = await realpath(path.join(directory, 'charts', `${req.params.id}.json`))
      const root = await realpath(path.join(directory, 'charts'))
      if (!chart.startsWith(`${root}${path.sep}`)) return res.status(404).end()
      res.type('json').send(await readFile(chart, 'utf8'))
    } catch {
      res.status(404).json({ error: 'No chart for this track yet. Record or import one.' })
    }
  })
}
