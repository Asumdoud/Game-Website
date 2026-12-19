import { randomBytes, randomInt } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import {
  clipLength,
  clipPoints,
  speedBonus,
  filterSongs,
  normalizeSongOptions,
  shuffled,
} from '../../shared/songless-rules.mjs'
import { sendBuffer } from '../media-response.js'
import { originAllowed } from '../../shared/origin-rules.mjs'
import { defaultMusicLibrary, resolveMusicPath } from './music-library.js'
import { renderWavExcerpt } from './audio-render.js'
import {
  bucketGenres,
  fetchExternalSonglessCatalog,
  loadBundledSonglessCatalog,
  loadHardSonglessCatalog,
  normalizeCatalogText,
  refreshExternalPreview,
} from './songless-external.js'
const key = () => randomBytes(24).toString('hex')
const rng = () => randomInt(0, 2 ** 32) / 2 ** 32
const localCatalog = defaultMusicLibrary.map(({ id, name, artist, year, genres, cleanVerified, hit, difficulty, hardModeEligible }) => ({
  id, name, artist, year, genres: bucketGenres(genres), cleanVerified, hit, difficulty,
  hardModeEligible: hardModeEligible === true,
}))
const withoutHardMode = () => localCatalog.map((track) => ({ ...track, hardModeEligible: false }))
export let songCatalog = withoutHardMode()
let sourcesById = new Map(defaultMusicLibrary.map((track) => [track.id, track]))
const externalPreviewCache = new Map()

export async function initializeExternalSonglessCatalog(options = {}) {
  try {
    let externalTracks
    try {
      externalTracks = await fetchExternalSonglessCatalog(options)
    } catch (error) {
      console.warn(`Live Songless catalog unavailable (${error.message}); using bundled snapshot.`)
      externalTracks = loadBundledSonglessCatalog()
    }
    const artworkBySong = new Map(
      externalTracks.map((track) => [
        `${normalizeCatalogText(track.name)}:${normalizeCatalogText(track.artist)}`,
        track.artworkUrl,
      ]),
    )
    const seen = new Set(
      localCatalog.map((track) => `${normalizeCatalogText(track.name)}:${normalizeCatalogText(track.artist)}`),
    )
    const uniqueExternal = externalTracks.filter((track) => {
      const pair = `${normalizeCatalogText(track.name)}:${normalizeCatalogText(track.artist)}`
      if (seen.has(pair)) return false
      seen.add(pair)
      return true
    })
    let hardTracks = []
    try {
      hardTracks = loadHardSonglessCatalog().filter((track) => {
        const pair = `${normalizeCatalogText(track.name)}:${normalizeCatalogText(track.artist)}`
        if (seen.has(pair)) return false
        seen.add(pair)
        return true
      })
    } catch (error) {
      console.error(`Songless hard-mode catalog unavailable: ${error.message}`)
    }
    if (hardTracks.length) {
      const countArtists = (tracks) =>
        new Set(tracks.map((track) => normalizeCatalogText(track.artist))).size
      const standard = [...localCatalog, ...uniqueExternal]
      const hard = [
        ...localCatalog.filter((track) => track.hardModeEligible),
        ...uniqueExternal.filter((track) => track.difficulty === 5 && track.streams > 0),
        ...hardTracks,
      ].filter((track) => track.year == null || (track.year >= 1980 && track.year <= 2026))
      if (countArtists(hard) <= countArtists(standard)) {
        console.error('Songless hard-mode catalog has too few artists; hard mode is unavailable.')
        hardTracks = []
      }
    }
    songCatalog = [
      ...localCatalog.map((track) => ({
        ...track,
        hardModeEligible: hardTracks.length > 0 && track.hardModeEligible,
        artworkUrl: artworkBySong.get(`${normalizeCatalogText(track.name)}:${normalizeCatalogText(track.artist)}`) || '',
      })),
      ...uniqueExternal.map((track) => ({
        id: track.id,
        name: track.name,
        artist: track.artist,
        year: track.year,
        genres: track.genres,
        cleanVerified: track.cleanVerified,
        hit: track.hit,
        difficulty: track.difficulty,
        hardModeEligible: hardTracks.length > 0 && track.difficulty === 5 && track.streams > 0,
        artworkUrl: track.artworkUrl,
      })),
      ...hardTracks.map(({ id, name, artist, year, genres, cleanVerified, hit, difficulty, hardModeEligible, hardModeOnly, artworkUrl }) => ({
        id, name, artist, year, genres, cleanVerified, hit, difficulty, hardModeEligible, hardModeOnly, artworkUrl,
      })),
    ]
    sourcesById = new Map([
      ...defaultMusicLibrary.map((track) => [track.id, track]),
      ...uniqueExternal.map((track) => [track.id, track]),
      ...hardTracks.map((track) => [track.id, track]),
    ])
    return songCatalog.length
  } catch (error) {
    console.error(`Songless external catalog failed: ${error.message}`)
    songCatalog = withoutHardMode()
    sourcesById = new Map(defaultMusicLibrary.map((track) => [track.id, track]))
    return localCatalog.length
  }
}

async function fetchPreviewBuffer(track) {
  const cached = externalPreviewCache.get(track.id)
  if (cached && cached.expires > Date.now()) return cached.buffer
  let url = track.previewUrl
  let response
  if (url) {
    try {
      response = await fetch(url, { headers: { 'accept': 'audio/*' } })
      if (!response.ok) response = null
    } catch {
      response = null
    }
  }
  if (!response) {
    url = await refreshExternalPreview(track)
    if (!url) throw Error('Preview unavailable.')
    track.previewUrl = url
    response = await fetch(url, { headers: { 'accept': 'audio/*' } })
  }
  if (!response.ok) throw Error('Preview unavailable.')
  const buffer = Buffer.from(await response.arrayBuffer())
  if (!buffer.length) throw Error('Preview unavailable.')
  if (externalPreviewCache.size >= 64) {
    const oldest = externalPreviewCache.keys().next().value
    externalPreviewCache.delete(oldest)
  }
  externalPreviewCache.set(track.id, { buffer, expires: Date.now() + 30 * 60 * 1000 })
  return buffer
}
export const SONG_MS = 20000,
  REVEAL_MS = 6000,
  COUNTDOWN_MS = 3000
const emptyTeam = () => ({ unlocked: 0.1, wrong: [], done: false, delta: 0 })
function pcm(id) {
  const wav = readFileSync(new URL(`../../private-media/songless/${id}.wav`, import.meta.url))
  let position = 12
  while (position + 8 <= wav.length) {
    const size = wav.readUInt32LE(position + 4)
    if (wav.toString('ascii', position, position + 4) === 'data')
      return wav.subarray(position + 8, position + 8 + size)
    position += 8 + size + (size % 2)
  }
  throw Error('Missing audio data.')
}
const samples = new Map()
for (const track of songCatalog) {
  const file = new URL(`../../private-media/songless/${track.id}.wav`, import.meta.url)
  if (existsSync(file)) {
    try { samples.set(track.id, pcm(track.id)) } catch {}
  }
}
export function prefixWav(id, seconds) {
  const data = samples.get(id)
  if (!data) throw Error('Recording not found.')
  const size = Math.round(clipLength(seconds) * 22050) * 2,
    head = Buffer.alloc(44)
  head.write('RIFF')
  head.writeUInt32LE(36 + size, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(22050, 24)
  head.writeUInt32LE(44100, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(size, 40)
  return Buffer.concat([head, data.subarray(0, size)])
}
export async function renderSonglessTrack(track, seconds) {
  const duration = clipLength(seconds)
  if (!track?.id) throw Error('Recording not found.')
  if (track.source === 'external') return fetchPreviewBuffer(track)
  if (samples.has(track.id)) return prefixWav(track.id, duration)
  return renderWavExcerpt(resolveMusicPath(track), duration, 0, 22050)
}
export async function renderSonglessWav(id, seconds) {
  const track = sourcesById.get(id)
  if (!track) throw Error('Recording not found.')
  return renderSonglessTrack(track, seconds)
}
export function beginSongless(room, now = Date.now(), random = rng) {
  const options = normalizeSongOptions(room.songOptions),
    pool = filterSongs(songCatalog, options)
  if (!pool.length)
    throw Error(
      'No songs match these options. Broaden the filters; clean recordings are not verified yet.',
    )
  room.songOptions = options
  room.game = {
    pool: pool.map((t) => t.id),
    queue: [],
    round: 0,
    slots: {},
    messages: [],
    team: emptyTeam(),
    teamScore: 0,
    random,
  }
  room.phase = 'countdown'
  room.game.deadline = now + COUNTDOWN_MS
  room.players.forEach((p) => songlessJoin(room, p, now))
}
export function songlessJoin(room, player, now = Date.now()) {
  if (!room.game.slots[player.id])
    room.game.slots[player.id] = {
      key: key(),
      unlocked: 0.1,
      wrong: [],
      done: false,
      eligible: room.phase === 'playing' && room.game.deadline - now >= 10000,
      delta: 0,
    }
}
function nextSong(room, now) {
  const g = room.game
  if (!g.queue.length) {
    g.queue = shuffled(g.pool, g.random)
    if (g.queue.length > 1 && g.queue[0] === g.trackId)
      [g.queue[0], g.queue[1]] = [g.queue[1], g.queue[0]]
  }
  g.trackId = g.queue.shift()
  g.round++
  g.roundId = key()
  g.startedAt = now
  g.deadline = now + SONG_MS
  g.slots = {}
  g.team = emptyTeam()
  room.phase = 'playing'
  room.players.forEach((p) => songlessJoin(room, p, now))
}
export function songlessTick(room, now = Date.now()) {
  const g = room.game
  if (!g || now < g.deadline) return false
  if (room.phase === 'playing') {
    room.phase = 'reveal'
    g.deadline = now + REVEAL_MS
  } else nextSong(room, now)
  return true
}
const answer = (room) => songCatalog.find((t) => t.id === room.game.trackId)
export function songlessView(room, player, now = Date.now()) {
  const g = room.game,
    slot = g.slots[player.id],
    s = room.songMode === 'cooperative' ? g.team : slot
  const shown = room.phase === 'reveal' || s?.done
  return {
    round: g.round,
    roundId: g.roundId || null,
    deadline: g.deadline,
    startedAt: g.startedAt,
    serverNow: now,
    unlocked: s?.unlocked || 0.1,
    wrong: s?.wrong || [],
    done: s?.done || false,
    eligible: slot?.eligible || false,
    delta: s?.delta || 0,
    clip: slot && g.trackId ? `/api/songless/clip/${slot.key}` : null,
    mode: room.songMode || 'competitive',
    hardMode: room.songOptions.hardMode,
    teamScore: g.teamScore,
    answer: shown ? answer(room) : null,
    solved: room.players.filter((p) => g.slots[p.id]?.done === 'correct').map((p) => p.id),
    messages: g.messages.slice(-40),
    catalog: filterSongs(songCatalog, room.songOptions)
      .map(({ id, name, artist, artworkUrl }) => ({ id, name, artist, artworkUrl })),
  }
}
const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const prohibited = /\b(fuck|shit|cunt|nigger|faggot)\b/i
export function songlessAction(room, player, data, now = Date.now()) {
  const g = room.game,
    slot = g.slots[player.id],
    coop = room.songMode === 'cooperative',
    s = coop ? g.team : slot
  if (data.type === 'chat') {
    const text = typeof data.text === 'string' ? data.text.trim().slice(0, 180) : ''
    if (!text) throw Error('Write a message first.')
    if (prohibited.test(text)) throw Error('Keep the club chat friendly.')
    if (room.phase === 'playing' && normalize(text).includes(normalize(answer(room).name)))
      throw Error('Save the song title for the reveal.')
    g.messages.push({ name: player.name, text })
    g.messages = g.messages.slice(-40)
    return
  }
  if (data.type === 'reaction') {
    if (!['👏', '🔥', '🎵', '😅'].includes(data.reaction)) throw Error('Choose a reaction.')
    g.messages.push({ name: player.name, text: data.reaction })
    g.messages = g.messages.slice(-40)
    return
  }
  if (data.type === 'rename') {
    const name = typeof data.name === 'string' ? data.name.trim().slice(0, 20) : ''
    if (!name || prohibited.test(name)) throw Error('Choose a friendly display name.')
    player.name = name
    return
  }
  if (room.phase !== 'playing' || now >= g.deadline || data.roundId !== g.roundId)
    throw Error('That song has ended. Wait for the next round.')
  if (!slot?.eligible) throw Error('This is a warm-up. Your score starts next song.')
  if (s.done) throw Error('Your answer is locked for this song.')
  if (data.type === 'unlock') {
    s.unlocked = Math.max(s.unlocked, clipLength(data.seconds))
    return
  }
  if (data.type === 'skip') {
    s.done = 'skipped'
    return
  }
  if (data.type !== 'guess' || !songCatalog.some((t) => t.id === data.trackId))
    throw Error('Select a song from the results.')
  if (s.wrong.includes(data.trackId)) throw Error('You already tried that song.')
  if (data.trackId === g.trackId) {
    const points = clipPoints(s.unlocked) + speedBonus((now - g.startedAt) / 1000)
    player.score += points
    if (coop) {
      g.teamScore += points
      slot.done = 'correct'
    }
    s.delta += points
    s.done = 'correct'
  } else {
    s.wrong.push(data.trackId)
    player.score -= 500
    if (coop) g.teamScore -= 500
    s.delta -= 500
  }
}
export function registerSongless(app, rooms, { allowedOrigins = [] } = {}) {
  app.use('/api/songless', (req, res, next) => {
    const origin = req.headers.origin
    if (!originAllowed(origin, allowedOrigins)) return res.status(403).end()
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Cache-Control', 'private, no-store')
    next()
  })
  app.get('/api/songless/catalog', (_req, res) => res.json({ tracks: songCatalog }))
  app.get('/api/songless/solo/:id', async (req, res) => {
    try {
      const track = sourcesById.get(req.params.id)
      if (!track) return res.status(404).end()
      const seconds = Number(req.query.seconds)
      const data = await renderSonglessWav(req.params.id, seconds)
      const contentType = track.source === 'external' ? 'audio/mp4' : 'audio/wav'
      sendBuffer(req, res, data, contentType)
    } catch {
      res.status(400).json({ error: 'Invalid song or clip length.' })
    }
  })
  app.get('/api/songless/clip/:key', async (req, res) => {
    for (const room of rooms.values()) {
      if (room.type !== 'songless-multiplayer' || !room.game) continue
      const g = room.game,
        slot = Object.values(g.slots).find((s) => s.key === req.params.key),
        s = room.songMode === 'cooperative' ? g.team : slot
      if (!slot || !g.trackId) continue
      const seconds = room.phase === 'reveal' || s.done ? 30 : s.unlocked
      // Query strings cannot request more than this player's authoritative unlock.
      try {
        const track = sourcesById.get(g.trackId)
        const data = await renderSonglessWav(g.trackId, seconds)
        return sendBuffer(req, res, data, track?.source === 'external' ? 'audio/mp4' : 'audio/wav')
      } catch {
        return res.status(404).end()
      }
    }
    res.status(404).end()
  })
}
