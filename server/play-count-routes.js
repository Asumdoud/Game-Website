import express from 'express'
import { originAllowed } from '../shared/origin-rules.mjs'

export function registerPlayCountRoutes(app, { store, allowedOrigins, gameIds }) {
  const json = express.json({ limit: '2kb', type: 'application/json' })
  app.use('/api/play-counts', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store')
    const origin = req.get('origin')
    if (origin && !originAllowed(origin, allowedOrigins)) return res.status(403).end()
    if (req.method === 'POST' && !origin) return res.status(403).end()
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      return res.status(204).end()
    }
    next()
  })
  app.get('/api/play-counts', (_req, res) => {
    try { return res.json({ counts: store.getAll() }) }
    catch { return res.status(503).json({ error: 'Play counts are unavailable.' }) }
  })
  app.post('/api/play-counts/:gameId/start', json, (req, res) => {
    if (!gameIds.includes(req.params.gameId))
      return res.status(400).json({ error: 'Unknown game ID.' })
    if (
      typeof req.body?.eventId !== 'string' ||
      !/^[A-Za-z0-9._:-]{1,128}$/.test(req.body.eventId)
    )
      return res.status(400).json({ error: 'Invalid event ID.' })
    try { return res.json(store.record(req.params.gameId, req.body.eventId)) }
    catch {
      return res.status(503).json({ error: 'Play counts are unavailable.' })
    }
  })
  app.use('/api/play-counts', (error, _req, res, _next) =>
    res.status(400).json({ error: 'Invalid play-count request.' }),
  )
}
