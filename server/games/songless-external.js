import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const CORPUS_PAGE_URL = 'https://playdaily.org/songless'
const FALLBACK_CORPUS_URL = 'https://playdaily.org/songless/corpus.v9dc83610d909.json'
const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search'

export const EXTERNAL_GENRE_LABELS = Object.freeze({
  alt: 'Alternative',
  rock: 'Rock',
  pop: 'Pop',
  hiphop: 'Hip-Hop',
  rnb: 'R&B',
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

export const SONGLESS_GENRES = Object.freeze([
  'Pop',
  'Hip-Hop',
  'Alternative',
  'Rock',
  'Dance',
  'R&B',
  'Country',
  'Other',
])

const GENRE_PATTERNS = [
  ['Hip-Hop', /hip|rap|trap/],
  ['R&B', /r&b|rnb|soul|funk/],
  ['Country', /country|bluegrass/],
  ['Dance', /dance|disco|house|edm|electro|techno|club/],
  ['Alternative', /alt|indie|grunge|new wave|emo/],
  ['Rock', /rock|metal|punk/],
  ['Pop', /pop/],
]

export function bucketGenres(genres = []) {
  const buckets = new Set()
  for (const genre of genres) {
    const text = String(genre).toLowerCase()
    for (const [bucket, pattern] of GENRE_PATTERNS) if (pattern.test(text)) buckets.add(bucket)
  }
  return SONGLESS_GENRES.filter((genre) => buckets.has(genre))
}

export function loadBundledSonglessCatalog(
  file = new URL('./data/songless-corpus.json.gz', import.meta.url),
) {
  return mapExternalSonglessCorpus(JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')))
}

export function loadHardSonglessCatalog(
  file = new URL('./data/songless-hard-corpus.json.gz', import.meta.url),
) {
  const corpus = JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'))
  if (!Array.isArray(corpus.tracks)) throw Error('Invalid hard-mode Songless catalog.')
  return corpus.tracks.map((track) => ({
    id: `itunes:${track.id}`,
    name: track.name,
    artist: track.artist,
    year: Number.isInteger(track.year) ? track.year : null,
    genres: bucketGenres([track.genre]),
    cleanVerified: track.explicit === 'notExplicit' || track.explicit === 'cleaned',
    hit: false,
    difficulty: 5,
    hardModeEligible: true,
    hardModeOnly: true,
    artworkUrl: track.artworkUrl,
    previewUrl: track.previewUrl,
    source: 'external',
  }))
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
