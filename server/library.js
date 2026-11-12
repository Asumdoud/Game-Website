import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
export function registerLibrary(
  app,
  {
    allowedOrigins = [],
    directory = fileURLToPath(new URL('../private-media', import.meta.url)),
  } = {},
) {
  app.use('/api/library', (req, res, next) => {
    const origin = req.headers.origin
    if (origin && !allowedOrigins.includes(origin))
      return res.status(403).json({ error: 'This origin is not allowed.' })
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Cache-Control', 'private, no-store')
    next()
  })
  async function manifest() {
    try {
      return JSON.parse(await readFile(path.join(directory, 'manifest.json'), 'utf8')).tracks || []
    } catch {
      return []
    }
  }
  app.get('/api/library/tracks', async (req, res) => {
    const query = String(req.query.q || '')
        .toLowerCase()
        .slice(0, 100),
      tracks = await manifest()
    res.json({
      tracks: tracks
        .filter((t) => `${t.name} ${t.artist}`.toLowerCase().includes(query))
        .map(({ id, name, artist, duration }) => ({ id, name, artist, duration })),
    })
  })
  app.get('/api/library/audio/:id', async (req, res) => {
    if (!/^[a-z0-9-]{1,100}$/.test(req.params.id)) return res.status(400).end()
    const track = (await manifest()).find((t) => t.id === req.params.id)
    if (!track || path.basename(track.file) !== track.file) return res.status(404).end()
    res.sendFile(
      track.file,
      { root: path.join(directory, 'audio'), cacheControl: false },
      (error) => {
        if (error && !res.headersSent) res.status(404).end()
      },
    )
  })
  app.get('/api/library/chart/:id', async (req, res) => {
    if (!/^[a-z0-9-]{1,100}$/.test(req.params.id)) return res.status(400).end()
    try {
      res
        .type('json')
        .send(await readFile(path.join(directory, 'charts', req.params.id + '.json'), 'utf8'))
    } catch {
      res.status(404).json({ error: 'No chart for this track yet. Record or import one.' })
    }
  })
}
