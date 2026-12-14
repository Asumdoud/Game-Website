import { packs } from './cards.js'
import { selectedCardContent } from './games/cards-game.js'
import { originAllowed } from '../shared/origin-rules.mjs'

// Published pack cards only: never physical hand IDs, draw order or live submissions.
export function catalogPage({ ids, query = '', type = 'all', offset = 0 }) {
  if (!Array.isArray(ids) || ids.length > 120 || ids.some((id) => typeof id !== 'string' || !Object.hasOwn(packs, id))) throw Error('Choose valid card packs.')
  if (typeof query !== 'string' || query.length > 200 || !['all', 'black', 'white'].includes(type) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) throw Error('Invalid card search.')
  const selected = [...new Set(ids)], content = selectedCardContent({ enabled: selected }, { requirePlayable: false })
  const needle = query.normalize('NFKC').toLowerCase(), cards = [
    ...content.prompts.map((c) => ({ sourceId: c.sourceId || c.id, text: c.text, type: 'black', pack: c.pack, pick: c.pick, draw: c.draw || 0 })),
    ...content.answers.map((c) => ({ sourceId: c.sourceId, text: c.text, type: 'white', pack: c.pack })),
  ].filter((c) => (type === 'all' || c.type === type) && c.text.normalize('NFKC').toLowerCase().includes(needle)).sort((a, b) => a.text.localeCompare(b.text) || a.type.localeCompare(b.type) || a.sourceId.localeCompare(b.sourceId))
  return { cards: cards.slice(offset, offset + 40), offset, pageSize: 40, total: cards.length, blackCount: content.prompts.length, whiteCount: content.answers.length }
}
export function registerCardCatalog(app, { allowedOrigins = [] } = {}) {
  app.get('/api/cards/catalog', (req, res) => {
    const origin = req.headers.origin
    if (!originAllowed(origin, allowedOrigins)) return res.status(403).json({ error: 'This origin is not allowed.' })
    if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Access-Control-Allow-Credentials', 'true'); res.setHeader('Vary', 'Origin') }
    res.setHeader('Cache-Control', 'private, no-store')
    try {
      if (typeof req.query.packs !== 'string' || req.query.packs.length > 4000 || (req.query.q !== undefined && typeof req.query.q !== 'string')) throw Error('Choose valid card packs.')
      res.json(catalogPage({ ids: req.query.packs.split(','), query: req.query.q || '', type: req.query.type || 'all', offset: Number(req.query.offset || 0) }))
    } catch (error) { res.status(400).json({ error: error.message }) }
  })
}
