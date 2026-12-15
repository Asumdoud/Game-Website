import { Readable } from 'node:stream'
import { originAllowed } from '../shared/origin-rules.mjs'
export function registerMediaRoutes(
  app,
  { allowedOrigins = [], url = process.env.JELLYFIN_URL, key = process.env.JELLYFIN_API_KEY } = {},
) {
  let base
  try {
    const parsed = new URL(url)
    if (['http:', 'https:'].includes(parsed.protocol)) base = parsed.href.replace(/\/$/, '')
  } catch {}
  const headers = () => ({ 'X-Emby-Token': key })
  app.use('/api/media', (req, res, next) => {
    const origin = req.headers.origin
    if (!originAllowed(origin, allowedOrigins))
      return res.status(403).json({ error: 'This origin is not allowed.' })
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Cache-Control', 'private, no-store')
    if (!base || !key)
      return res
        .status(503)
        .json({ error: 'Jellyfin isn’t connected yet. Add local audio files to start listening.' })
    next()
  })
  app.get('/api/media/tracks', async (req, res) => {
    try {
      const target = new URL(`${base}/Items`)
      target.search = new URLSearchParams({
        Recursive: 'true',
        IncludeItemTypes: 'Audio',
        Fields: 'Artists,Album,RunTimeTicks',
        Limit: '200',
        SortBy: 'SortName',
        SortOrder: 'Ascending',
        SearchTerm: String(req.query.q || '').slice(0, 100),
      }).toString()
      const response = await fetch(target, {
        headers: headers(),
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok)
        return res.status(502).json({ error: 'Jellyfin did not accept the library connection.' })
      const data = await response.json()
      res.json({
        tracks: (data.Items || []).map((t) => ({
          id: t.Id,
          name: t.Name,
          artist: (t.Artists || []).join(', '),
          album: t.Album || '',
          duration: (t.RunTimeTicks || 0) / 10000000,
        })),
      })
    } catch {
      res.status(502).json({ error: 'Could not reach your Jellyfin library. Try again shortly.' })
    }
  })
  app.get('/api/media/stream/:id', async (req, res) => {
    if (!/^[a-f0-9-]{32,36}$/i.test(req.params.id))
      return res.status(400).json({ error: 'Invalid track.' })
    const abort = new AbortController()
    res.on('close', () => abort.abort())
    try {
      const requestHeaders = headers()
      if (req.headers.range) requestHeaders.Range = req.headers.range
      const response = await fetch(
        `${base}/Audio/${encodeURIComponent(req.params.id)}/stream?static=true`,
        { headers: requestHeaders, signal: abort.signal },
      )
      if (!response.ok) {
        res.status(response.status === 404 ? 404 : 502).end()
        return
      }
      for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const value = response.headers.get(name)
        if (value) res.setHeader(name, value)
      }
      res.status(response.status)
      Readable.fromWeb(response.body)
        .on('error', () => res.destroy())
        .pipe(res)
    } catch {
      if (!res.headersSent && !abort.signal.aborted) res.status(502).end()
      else res.end()
    }
  })
}
