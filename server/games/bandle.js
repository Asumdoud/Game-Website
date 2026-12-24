import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import express from 'express'
import {
  BANDLE_EXCERPT_SECONDS,
  BANDLE_ROLES,
  BANDLE_ROUND_SECONDS,
  advanceStage,
  filterBandleTracks,
  normalizeBandleGroupMode,
  normalizeBandleFilters,
  normalizeBandleMode,
  previousStage,
  roleAtStage,
  rolesAtStage,
  scoreBreakdown,
} from '../../shared/bandle-rules.mjs'
import { sendBuffer } from '../media-response.js'
import { originAllowed } from '../../shared/origin-rules.mjs'
import { renderWavExcerpt } from './audio-render.js'
import { defaultMusicLibrary, safeArchivePath } from './music-library.js'

const defaultArchiveDirectory = process.env.GAME_ARCHIVE_ROOT || ''
const publicId = /^[a-z0-9-]{1,100}$/
const sessionId = () => randomBytes(32).toString('hex')
const clipToken = () => randomBytes(32).toString('hex')
const musicMetadataById = new Map(defaultMusicLibrary.map((track) => [track.id, track]))

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function loadBandleCatalog(archiveDirectory) {
  if (!archiveDirectory) return []
  const manifest = readJson(path.join(archiveDirectory, 'bandle-manifest.json'), { tracks: [] })
  const metadata = readJson(path.join(archiveDirectory, 'archive-manifest.json'), { tracks: [] })
  const metadataById = new Map(metadata.tracks.map((track) => [track.id, track]))
  return manifest.tracks.filter((track) =>
    track && publicId.test(track.id) && typeof track.name === 'string' && typeof track.artist === 'string' &&
    BANDLE_ROLES.every((role) => typeof track.roles?.[role]?.file === 'string') &&
    Number.isFinite(track.timeline?.durationSeconds) && track.timeline.durationSeconds >= BANDLE_EXCERPT_SECONDS,
  ).map((track) => {
    const details = metadataById.get(track.id) || musicMetadataById.get(track.id)
    return {
      ...track,
      genres: Array.isArray(track.genres) && track.genres.length
        ? track.genres
        : Array.isArray(details?.genres) ? details.genres : [],
    }
  })
}

export const bandleCatalog = loadBandleCatalog(defaultArchiveDirectory)
const soloSessions = new Map()
const soloStartSessions = new Map()
const clipGrants = new Map()

function removeSoloSession(id, session) {
  for (const token of Object.values(session.clipKeys || {})) clipGrants.delete(token)
  soloSessions.delete(id)
  if (session.startEventId && soloStartSessions.get(session.startEventId) === id)
    soloStartSessions.delete(session.startEventId)
}

function pruneSoloSessions(now = Date.now()) {
  for (const [id, session] of soloSessions) {
    if (session.expiresAt > now) continue
    removeSoloSession(id, session)
  }
}

function validSoloStartEventId(eventId) {
  return typeof eventId === 'string' &&
    eventId.length >= 1 &&
    eventId.length <= 128 &&
    [...eventId].every((character) => /[A-Za-z0-9._:-]/.test(character))
}

function randomTrack(catalog, random = Math.random, lastTrackId = null) {
  if (!catalog.length) throw Error('No Bandle-ready songs are staged. Complete the private media audit first.')
  const choices = catalog.length > 1 ? catalog.filter((track) => track.id !== lastTrackId) : catalog
  return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))]
}

function emptyProgress() {
  return { stage: 0, maxStage: 0, wrong: [], done: false, result: null }
}

function revokeSlot(slot) {
  for (const token of Object.values(slot?.clipKeys || {})) clipGrants.delete(token)
  if (slot) slot.clipKeys = {}
}

function revokeRoom(room) {
  if (!room?.game?.slots) return
  for (const slot of Object.values(room.game.slots)) revokeSlot(slot)
}

function makeRound({ priorRound = 0, players = [], catalog, random = Math.random, now = Date.now(), previousTrackId = null }) {
  const track = randomTrack(catalog, random, previousTrackId)
  const length = Math.floor(track.timeline.durationSeconds - BANDLE_EXCERPT_SECONDS)
  const offset = length > 0 ? Math.floor(random() * (length + 1)) : 0
  return {
    roundId: randomBytes(20).toString('hex'),
    round: priorRound + 1,
    trackId: track.id,
    track,
    offset,
    duration: BANDLE_EXCERPT_SECONDS,
    startedAt: now,
    deadline: now + BANDLE_ROUND_SECONDS * 1000,
    teamScore: 0,
    team: { ...emptyProgress(), clipKeys: {} },
    slots: Object.fromEntries(players.map((player) => [player.id, { ...emptyProgress(), clipKeys: {} }])),
  }
}

export function startBandle(room, { now = Date.now(), random = Math.random, catalog = bandleCatalog } = {}) {
  normalizeBandleMode(room.bandleMode)
  normalizeBandleGroupMode(room.songMode)
  const matchingTracks = filterBandleTracks(catalog, room.bandleOptions)
  if (!matchingTracks.length) throw Error('No songs match these Bandle filters.')
  revokeRoom(room)
  const oldRound = room.game?.round || 0
  const lastTrackId = room.game?.trackId || null
  room.game = makeRound({ priorRound: oldRound, players: room.players, catalog: matchingTracks, random, now, previousTrackId: lastTrackId })
  room.game.teamScore = room.bandleTeamScore || 0
  room.phase = 'playing'
  return room.game
}

function currentProgress(room, player) {
  return room.songMode === 'cooperative' ? room.game.team : room.game.slots[player.id]
}

function issueClipToken({ kind, ownerId, roomCode, roundId, playerId, trackId, role }) {
  const token = clipToken()
  clipGrants.set(token, { kind, ownerId, roomCode, roundId, playerId, trackId, role })
  return token
}

function clipUrls({ kind, ownerId, room, session, player, progress, track }) {
  const slot = kind === 'solo' ? session : room.game.slots[player.id]
  if (!slot) return {}
  const allowed = room
    ? rolesAtStage(room.bandleMode, progress.stage, progress.maxStage)
    : rolesAtStage(session.mode, progress.stage, progress.maxStage)
  const output = {}
  for (const role of allowed) {
    if (!slot.clipKeys[role]) {
      slot.clipKeys[role] = issueClipToken({
        kind,
        ownerId,
        roomCode: room?.code,
        roundId: room?.game.roundId || session.game.roundId,
        playerId: player?.id,
        trackId: track.id,
        role,
      })
    }
    output[role] = `/api/bandle/clip/${slot.clipKeys[role]}`
  }
  return output
}

function makeView({ kind, ownerId, room, session, player, now = Date.now() }) {
  const game = room?.game || session?.game
  const track = game?.track || (kind === 'room' ? bandleCatalog.find((item) => item.id === game?.trackId) : session?.catalog.find((item) => item.id === game?.trackId))
  if (!game || !track) return null
  const progress = room ? currentProgress(room, player) : session.progress
  const mode = room?.bandleMode || session.mode
  const finished = room ? room.phase === 'reveal' : session.phase === 'reveal'
  const showAnswer = finished || ['correct', 'revealed'].includes(progress.done)
  const result = progress.result
  const displayedScore = result || (progress.done || finished
    ? scoreBreakdown({ solved: false, maxStage: progress.maxStage, wrongCount: progress.wrong.length })
    : null)
  const secondsRemaining = Math.max(0, Math.ceil((game.deadline - now) / 1000))
  const clips = !finished && !progress.done
    ? clipUrls({ kind, ownerId, room, session, player, progress, track })
    : {}
  return {
    roundId: game.roundId,
    round: game.round,
    phase: finished ? 'reveal' : 'playing',
    audioMode: mode,
    groupMode: room?.songMode || 'solo',
    stage: progress.stage,
    maxStage: progress.maxStage,
    revealedRoles: rolesAtStage(mode, progress.stage, progress.maxStage),
    currentRole: mode === 'one-at-a-time' ? roleAtStage(progress.stage) : null,
    wrong: [...progress.wrong],
    done: progress.done,
    startedAt: game.startedAt,
    deadline: game.deadline,
    serverNow: now,
    secondsRemaining,
    duration: BANDLE_EXCERPT_SECONDS,
    score: displayedScore,
    totalScore: kind === 'solo' ? session.totalScore : room.songMode === 'cooperative' ? game.teamScore : player.score,
    answer: showAnswer ? { id: track.id, name: track.name, artist: track.artist } : null,
    clips,
    canAdvance: !finished && progress.stage < BANDLE_ROLES.length - 1,
    canReveal: !finished && !progress.done,
    canPrevious: !finished && mode === 'one-at-a-time' && progress.stage > 0,
  }
}

export function bandleRoomView(room, player, now = Date.now()) {
  return makeView({ kind: 'room', ownerId: room.code, room, player, now })
}

function scoreProgress(progress, player, room) {
  const { game, songMode: groupMode } = room
  const result = scoreBreakdown({ solved: true, maxStage: progress.maxStage, wrongCount: progress.wrong.length })
  progress.done = 'correct'
  progress.result = result
  if (groupMode === 'cooperative') {
    game.teamScore += result.total
    room.bandleTeamScore = game.teamScore
  }
  else player.score += result.total
}

function finishRoomRound(room) {
  room.phase = 'reveal'
  revokeRoom(room)
}

export function bandleRoomAction(room, player, data, now = Date.now(), catalog = bandleCatalog) {
  if (!room.game) throw Error('Start the game before acting.')
  if (data.type === 'next') {
    if (room.phase !== 'reveal' || room.hostId !== player.id) throw Error('Only the host can start the next round.')
    return startBandle(room, { now, catalog })
  }
  if (room.phase !== 'playing') throw Error('Start the game before acting.')
  const game = room.game
  if (now >= game.deadline) {
    finishRoomRound(room)
    return
  }
  const progress = currentProgress(room, player)
  if (!progress) throw Error('Your Bandle seat is not active.')
  if (progress.done) throw Error('Your answer is already locked.')
  if (data.type === 'reveal') {
    progress.done = 'revealed'
    revokeSlot(room.game.slots[player.id])
    if (room.songMode === 'cooperative' || room.players.every((member) => room.game.slots[member.id]?.done))
      finishRoomRound(room)
    return
  }
  if (data.type === 'advance' || data.type === 'skip') {
    const next = advanceStage(progress)
    if (next.ended) {
      if (room.songMode === 'cooperative') {
        progress.done = 'skipped'
        revokeSlot(room.game.slots[player.id])
        finishRoomRound(room)
      }
      else {
        progress.done = 'skipped'
        revokeSlot(room.game.slots[player.id])
        if (room.players.every((member) => room.game.slots[member.id]?.done)) finishRoomRound(room)
      }
    } else {
      progress.stage = next.stage
      progress.maxStage = next.maxStage
    }
    return
  }
  if (data.type === 'previous') {
    if (room.bandleMode !== 'one-at-a-time') throw Error('Previous is only available in one instrument at a time mode.')
    Object.assign(progress, previousStage(progress))
    return
  }
  if (data.type !== 'guess' || !publicId.test(data.trackId || '') || !catalog.some((track) => track.id === data.trackId))
    throw Error('Choose a song from the list.')
  if (progress.wrong.includes(data.trackId)) throw Error('You already tried that song.')
  if (data.trackId !== game.trackId) {
    progress.wrong.push(data.trackId)
    return
  }
  scoreProgress(progress, player, room)
  revokeSlot(room.game.slots[player.id])
  if (room.songMode === 'cooperative' || room.players.every((member) => room.game.slots[member.id]?.done))
    finishRoomRound(room)
}

export function bandleTick(room, now = Date.now()) {
  if (room.type !== 'bandle-multiplayer' || room.phase !== 'playing' || !room.game || now < room.game.deadline)
    return false
  room.phase = 'reveal'
  revokeRoom(room)
  return true
}

export function bandleLeave(room, player) {
  if (!room.game?.slots?.[player.id]) return
  revokeSlot(room.game.slots[player.id])
  delete room.game.slots[player.id]
  if (room.songMode === 'competitive' && room.phase === 'playing' && room.players.every((member) => room.game.slots[member.id]?.done)) {
    room.phase = 'reveal'
    revokeRoom(room)
  }
}

export function clearBandle(room) {
  revokeRoom(room)
  room.game = null
}

function soloView(session, now = Date.now()) {
  return makeView({ kind: 'solo', ownerId: session.id, session, now })
}

function startSoloRound(session, now = Date.now()) {
  for (const token of Object.values(session.clipKeys || {})) clipGrants.delete(token)
  session.clipKeys = {}
  const previousTrackId = session.game?.trackId || null
  session.game = makeRound({ priorRound: session.game?.round || 0, catalog: session.catalog, now, previousTrackId })
  session.progress = { ...emptyProgress(), clipKeys: session.clipKeys || {} }
  session.clipKeys = session.progress.clipKeys
  session.phase = 'playing'
}

function endSolo(session) {
  session.phase = 'reveal'
  for (const token of Object.values(session.clipKeys || {})) clipGrants.delete(token)
  session.clipKeys = {}
}

function soloAction(session, data, now = Date.now()) {
  if (session.expiresAt <= now) throw Error('This Bandle session expired. Start a new round.')
  if (session.phase === 'playing' && now >= session.game.deadline) {
    endSolo(session)
    return soloView(session, now)
  }
  if (data.type === 'next') {
    if (session.phase !== 'reveal') throw Error('Finish this round before starting another.')
    startSoloRound(session, now)
    return soloView(session, now)
  }
  if (session.phase !== 'playing') throw Error('Start another round to keep playing.')
  const progress = session.progress
  if (progress.done) throw Error('Your answer is already locked.')
  if (data.type === 'reveal') {
    progress.done = 'revealed'
    endSolo(session)
  } else if (data.type === 'advance' || data.type === 'skip') {
    const next = advanceStage(progress)
    if (next.ended) endSolo(session)
    else {
      progress.stage = next.stage
      progress.maxStage = next.maxStage
    }
  } else if (data.type === 'previous') {
    if (session.mode !== 'one-at-a-time') throw Error('Previous is only available in one instrument at a time mode.')
    Object.assign(progress, previousStage(progress))
  } else if (data.type === 'guess' && publicId.test(data.trackId || '') && session.catalog.some((track) => track.id === data.trackId)) {
    if (progress.wrong.includes(data.trackId)) throw Error('You already tried that song.')
    if (data.trackId !== session.game.trackId) progress.wrong.push(data.trackId)
    else {
      const result = scoreBreakdown({ solved: true, maxStage: progress.maxStage, wrongCount: progress.wrong.length })
      progress.done = 'correct'
      progress.result = result
      session.totalScore += result.total
      session.phase = 'reveal'
      for (const token of Object.values(session.clipKeys || {})) clipGrants.delete(token)
      session.clipKeys = {}
    }
  } else throw Error('That action is not available.')
  return soloView(session, now)
}

async function renderBandleClip(track, role, rootDirectory) {
  const entry = track.roles[role]
  if (!entry || !BANDLE_ROLES.includes(role)) throw Error('Stem not found.')
  const filename = safeArchivePath(rootDirectory, entry.file)
  const [root, resolved] = await Promise.all([realpath(rootDirectory), realpath(filename)])
  if (!resolved.startsWith(`${root}${path.sep}`)) throw Error('Stem not found.')
  const details = await stat(resolved)
  if (!details.isFile()) throw Error('Stem not found.')
  return renderWavExcerpt(resolved, BANDLE_EXCERPT_SECONDS, track.offset || 0, 48000)
}

function findClipGrant(token, rooms, catalog) {
  const grant = clipGrants.get(token)
  if (!grant) return null
  const track = catalog.find((item) => item.id === grant.trackId)
  if (!track) return null
  if (grant.kind === 'solo') {
    const session = soloSessions.get(grant.ownerId)
    if (!session || session.expiresAt <= Date.now() || session.phase !== 'playing' || session.game.roundId !== grant.roundId || session.progress.done) {
      clipGrants.delete(token)
      return null
    }
    if (!rolesAtStage(session.mode, session.progress.stage, session.progress.maxStage).includes(grant.role)) return null
    return { track: { ...track, offset: session.game.offset }, role: grant.role }
  }
  const room = rooms.get(grant.roomCode)
  if (!room || room.phase !== 'playing' || room.game?.roundId !== grant.roundId || !room.players.some((p) => p.id === grant.playerId)) return null
  const player = room.players.find((item) => item.id === grant.playerId)
  const progress = currentProgress(room, player)
  if (!progress || progress.done) {
    clipGrants.delete(token)
    return null
  }
  if (!rolesAtStage(room.bandleMode, progress.stage, progress.maxStage).includes(grant.role)) return null
  return { track: { ...track, offset: room.game.offset }, role: grant.role }
}

export function registerBandle(app, rooms, {
  allowedOrigins = [],
  archiveDirectory = defaultArchiveDirectory,
  catalog = loadBandleCatalog(archiveDirectory),
  playCounts = null,
} = {}) {
  app.use('/api/bandle', express.json({ limit: '16kb', type: 'application/json' }))
  app.use('/api/bandle', (req, res, next) => {
    const origin = req.headers.origin
    if (!originAllowed(origin, allowedOrigins)) return res.status(403).end()
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range')
      return res.status(204).end()
    }
    res.setHeader('Cache-Control', 'private, no-store')
    next()
  })
  const trackIndex = new Map(catalog.map((track) => [track.id, track]))
  app.get('/api/bandle/catalog', (_req, res) => {
    pruneSoloSessions()
    res.json({ tracks: catalog.map(({ id, name, artist, genres }) => ({ id, name, artist, genres: genres || [] })) })
  })
  const recordSoloStart = (eventId) => {
    if (!playCounts) return false
    try {
      playCounts.record('bandle', eventId)
      return true
    } catch (error) {
      console.error('Failed to record Bandle solo start play count:', error)
      return false
    }
  }
  app.post('/api/bandle/solo/start', (req, res) => {
    try {
      pruneSoloSessions()
      const eventId = req.body?.eventId
      if (!validSoloStartEventId(eventId))
        throw Error('Choose a valid Bandle start event ID.')
      const activeId = soloStartSessions.get(eventId)
      const activeSession = activeId ? soloSessions.get(activeId) : null
      if (activeSession && activeSession.expiresAt > Date.now()) {
        const playCountRecorded = recordSoloStart(eventId)
        return res.json({ sessionId: activeSession.id, ...soloView(activeSession), playCountRecorded })
      }
      if (activeId) soloStartSessions.delete(eventId)

      const mode = normalizeBandleMode(req.body?.mode)
      const songOptions = normalizeBandleFilters(req.body?.songOptions)
      const matchingTracks = filterBandleTracks(catalog, songOptions)
      if (!matchingTracks.length) throw Error('No songs match these Bandle filters.')
      const id = sessionId()
      const session = {
        id,
        mode,
        catalog: matchingTracks,
        phase: 'playing',
        totalScore: 0,
        expiresAt: Date.now() + 2 * 60 * 60 * 1000,
        clipKeys: {},
        startEventId: eventId,
      }
      startSoloRound(session)
      soloSessions.set(id, session)
      soloStartSessions.set(eventId, id)
      const playCountRecorded = recordSoloStart(eventId)
      return res.json({ sessionId: id, ...soloView(session), playCountRecorded })
    } catch (error) {
      return res.status(error.message.startsWith('No Bandle-ready') ? 503 : 400).json({ error: error.message })
    }
  })
  app.get('/api/bandle/solo/:id', (req, res) => {
    const session = soloSessions.get(req.params.id)
    if (!session || session.expiresAt <= Date.now()) {
      if (session) removeSoloSession(session.id, session)
      return res.status(404).end()
    }
    if (session.phase === 'playing' && Date.now() >= session.game.deadline) endSolo(session)
    return res.json(soloView(session))
  })
  app.post('/api/bandle/solo/:id/action', (req, res) => {
    const session = soloSessions.get(req.params.id)
    if (!session || session.expiresAt <= Date.now()) {
      if (session) removeSoloSession(session.id, session)
      return res.status(404).end()
    }
    try {
      return res.json(soloAction(session, req.body || {}))
    } catch (error) {
      return res.status(400).json({ error: error.message })
    }
  })
  app.get('/api/bandle/clip/:token', async (req, res) => {
    if (!/^[a-f0-9]{64}$/.test(req.params.token)) return res.status(404).end()
    const grant = findClipGrant(req.params.token, rooms, catalog)
    if (!grant) return res.status(404).end()
    try {
      const audio = await renderBandleClip(grant.track, grant.role, archiveDirectory)
      return sendBuffer(req, res, audio, 'audio/wav')
    } catch {
      return res.status(404).end()
    }
  })
  app.use('/api/bandle', (error, _req, res, _next) => {
    res.status(400).json({ error: error?.type === 'entity.too.large' ? 'Request is too large.' : 'Invalid Bandle request.' })
  })
  return { catalog: trackIndex }
}
