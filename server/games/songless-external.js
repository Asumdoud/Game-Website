const CORPUS_PAGE_URL = 'https://playdaily.org/songless'
const FALLBACK_CORPUS_URL = 'https://playdaily.org/songless/corpus.v9dc83610d909.json'
const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search'

export const EXTERNAL_GENRE_LABELS = Object.freeze({
  alt: 'Alternative',
  rock: 'Rock',
  pop: 'Pop',
  hiphop: 'Hip-Hop/Rap',
  rnb: 'R&B/Soul',
  dance: 'Dance',
  country: 'Country',
})

export function normalizeCatalogText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

export function externalDifficulty(streams) {
  if (!Number.isFinite(streams)) return 5
  if (streams >= 1000000000) return 1
  if (streams >= 700000000) return 2
  if (streams >= 500000000) return 3
  if (streams >= 350000000) return 4
  return 5
}

function externalGenres(key) {
  return [EXTERNAL_GENRE_LABELS[key] || 'Other']
}

export function mapExternalSonglessCorpus(corpus) {
  if (!corpus || !Array.isArray(corpus.tracks)) throw Error('Invalid external Songless catalog.')
  return corpus.tracks
    .filter((track) => track && track.i && track.t && track.a)
    .map((track) => {
      const streams = Number.isFinite(track.r) ? track.r : 0
      const genres = externalGenres(track.k)
      return {
        id: `external:${track.i}`,
        name: String(track.t),
        artist: String(track.a),
        year: Number.isInteger(track.y) ? track.y : null,
        genres,
        cleanVerified: track.e === 0,
        hit: streams >= 700000000,
        difficulty: externalDifficulty(streams),
        explicit: track.e === 1,
        streams,
        artworkUrl: typeof track.c === 'string' ? track.c : '',
        source: 'external',
        previewUrl: typeof track.u === 'string' ? track.u : '',
        catalogId: String(track.i),
      }
    })
}

export async function fetchExternalSonglessCatalog({
  fetchImpl = globalThis.fetch,
  timeoutMs = 6000,
  url,
} = {}) {
  if (typeof fetchImpl !== 'function') throw Error('No fetch implementation available.')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    if (!url) url = await discoverExternalSonglessCorpusUrl({ fetchImpl, timeoutMs })
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { 'accept': 'application/json' },
    })
    if (!response.ok) throw Error(`External Songless catalog returned ${response.status}.`)
    return mapExternalSonglessCorpus(await response.json())
  } finally {
    clearTimeout(timer)
  }
}

export async function discoverExternalSonglessCorpusUrl({
  fetchImpl = globalThis.fetch,
  timeoutMs = 6000,
  pageUrl = CORPUS_PAGE_URL,
} = {}) {
  if (typeof fetchImpl !== 'function') return FALLBACK_CORPUS_URL
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(pageUrl, {
      signal: controller.signal,
      headers: { 'accept': 'text/html' },
    })
    if (!response.ok) return FALLBACK_CORPUS_URL
    const html = await response.text()
    const match = html.match(/\/songless\/corpus\.[^"' <]+\.json/)
    if (!match) return FALLBACK_CORPUS_URL
    return new URL(match[0], pageUrl).toString()
  } catch {
    return FALLBACK_CORPUS_URL
  } finally {
    clearTimeout(timer)
  }
}

export async function refreshExternalPreview(track, fetchImpl = globalThis.fetch) {
  if (!track?.name || !track?.artist) return ''
  const term = `${track.name} ${track.artist}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const response = await fetchImpl(
      `${ITUNES_SEARCH_URL}?term=${encodeURIComponent(term)}&media=music&entity=song&limit=50`,
      { signal: controller.signal, headers: { 'accept': 'application/json' } },
    )
    if (!response.ok) return ''
    const body = await response.json()
    const title = normalizeCatalogText(track.name)
    const artist = normalizeCatalogText(track.artist)
    const match = body.results?.find(
      (item) =>
        normalizeCatalogText(item.trackName) === title &&
        normalizeCatalogText(item.artistName) === artist &&
        typeof item.previewUrl === 'string',
    )
    return match?.previewUrl || ''
  } catch {
    return ''
  } finally {
    clearTimeout(timer)
  }
}
