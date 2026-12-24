import { originAllowed, parseAllowedOrigins } from '../shared/origin-rules.mjs'
import { startTileFit, tileFitAction, tileFitView, tileFitLeave, tileFitTick } from './games/tile-fit.js'
import { startBreakout, breakoutAction, breakoutView, breakoutLeave } from './games/breakout.js'
import { fermiAction, fermiLeave, fermiView, startFermi } from './games/fermi.js'
import { startWordHunt, wordHuntAction, wordHuntView, wordHuntTick, wordHuntLeave } from './games/word-hunt.js'
import express from 'express'
import { startTraffic, trafficAction, trafficView, trafficLeave } from './games/traffic.js'
import { startAir, airAction, airView, airLeave } from './games/air.js'
import { startCoin, coinAction, coinView, coinLeave, coinTick } from './games/coin.js'
import { createAccessGate } from './access.js'
import { createOpenFrontAccess } from './openfront-access.js'
import { registerOpenFrontLaunch } from './openfront-launch.js'
import { registerLibrary } from './library.js'
import {
  bandleCatalog,
  bandleLeave,
  bandleRoomAction,
  bandleRoomView,
  bandleTick,
  clearBandle,
  registerBandle,
  startBandle,
} from './games/bandle.js'
import {
  filterBandleTracks,
  normalizeBandleGroupMode,
  normalizeBandleFilters,
  normalizeBandleMode,
} from '../shared/bandle-rules.mjs'
import { fileURLToPath } from 'node:url'
import { registerMediaRoutes } from './media.js'
import { registerPush } from './push.js'
import { createServer } from 'node:http'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { Server } from 'socket.io'
import { packs } from './cards.js'
import { registerCardCatalog } from './card-catalog.js'
import {
  startCards,
  cardAction,
  cardView,
  cardLeave,
  cardsTick,
  refundTemporaryWagers,
  setCardBots,
  normalizeCardOptions,
  defaultCardOptions,
} from './games/cards-game.js'
import {
  beginSongless,
  songlessJoin,
  songlessTick,
  songlessView,
  songlessAction,
  registerSongless,
  songCatalog,
  initializeExternalSonglessCatalog,
} from './games/songless.js'
import { normalizeSongOptions, filterSongs } from '../shared/songless-rules.mjs'
import { gameShelfSections, roomTypes } from '../shared/catalog.mjs'
import { createPlayCountStore, defaultPlayCountFile } from './play-counts.js'
import { registerPlayCountRoutes } from './play-count-routes.js'
import {
  isDrawing,
  startDrawing,
  drawingView,
  drawingAction,
  drawingTick,
  drawingLeave,
} from './games/drawing.js'

const app = express()
const access = createAccessGate()
const allowedOrigins = parseAllowedOrigins(
  process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://localhost:3001',
)
app.use(createOpenFrontAccess({ access, origins: allowedOrigins, secret: process.env.OPENFRONT_BRIDGE_SECRET }))
app.use(access.middleware)
const gameIds = gameShelfSections.flatMap(({ games }) => games.map(({ id }) => id))
const playCountStore = createPlayCountStore({ file: defaultPlayCountFile(), gameIds })
registerPlayCountRoutes(app, { store: playCountStore, allowedOrigins, gameIds })
const push = registerPush(app, { access, allowedOrigins })
registerOpenFrontLaunch(app, { gameOrigin: process.env.OPENFRONT_PUBLIC_ORIGIN })
const http = createServer(app)
const io = new Server(http, {
  cors: {
    origin: (origin, callback) =>
      callback(null, originAllowed(origin, allowedOrigins) ? origin || true : false),
    methods: ['GET', 'POST'],
  },
  allowRequest: (req, callback) =>
    callback(
      null,
      access.authorized(req) &&
        originAllowed(req.headers.origin, allowedOrigins),
    ),
})
io.use((socket, next) => {
    if (!access.authorized(socket.request)) return next(new Error('Unauthorized'))
    socket.data.sessionKey = access.sessionHandle(socket.request)
    next()
})
const rooms = new Map()
const graceMs = Number(process.env.RECONNECT_GRACE_MS) || 60_000
const joinAttempts = new Map()
const presenceBySession = new Map()
const colors = [
  '#a78bfa',
  '#38bdf8',
  '#fb7185',
  '#fbbf24',
  '#34d399',
  '#f97316',
  '#e879f9',
  '#2dd4bf',
  '#a3e635',
  '#818cf8',
]

registerCardCatalog(app, { allowedOrigins })
app.get('/api/cards/packs/:id', (req, res) => {
  const pack = packs[req.params.id]
  if (!pack || !pack.license) return res.status(404).end()
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.id}-card-data.json"`)
  res.json(pack)
})
registerLibrary(app, { allowedOrigins, archiveDirectory: process.env.GAME_ARCHIVE_ROOT || '' })
registerSongless(app, rooms, { allowedOrigins })
registerBandle(app, rooms, {
  allowedOrigins,
  archiveDirectory: process.env.GAME_ARCHIVE_ROOT || '',
  playCounts: playCountStore,
})
registerMediaRoutes(app, { allowedOrigins })
app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))))

app.get('/health', (_req, res) => res.json({ ok: true }))

function code() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let value
  do value = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
  while (rooms.has(value))
  return value
}

function playerFor(socket) {
  const room = rooms.get(socket.data.code)
  const player = room?.players.find(
    (p) => p.id === socket.data.playerId && p.socketId === socket.id,
  )
  return { room, player }
}

function activePresenceNames() {
  return [...presenceBySession.values()]
    .map(({ username }) => username)
    .sort((left, right) =>
      left.localeCompare(right, undefined, { sensitivity: 'base' }),
    )
}

function sendPresence(socket, users = activePresenceNames()) {
  socket.emit('presence:update', {
    username: socket.data.username ?? null,
    users,
  })
}

function broadcastPresence() {
  const users = activePresenceNames()
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.presenceSessionKey)
      sendPresence(socket, users)
  }
}

function addSocketPresence(socket) {
  const sessionKey = socket.data.sessionKey
  const username = access.usernameForSession(sessionKey)
  socket.data.username = username

  if (!access.required) {
    sendPresence(socket, [])
    return
  }
  if (!sessionKey || !username) return

  socket.data.presenceSessionKey = sessionKey
  let presence = presenceBySession.get(sessionKey)
  if (!presence) {
    presence = { username, sockets: new Set() }
    presenceBySession.set(sessionKey, presence)
  }
  presence.sockets.add(socket.id)

  if (presence.sockets.size === 1) broadcastPresence()
  else sendPresence(socket)
}

function removeSocketPresence(socket) {
  const sessionKey = socket.data.presenceSessionKey
  if (!sessionKey) return

  delete socket.data.presenceSessionKey
  const presence = presenceBySession.get(sessionKey)
  if (!presence) return
  presence.sockets.delete(socket.id)
  if (presence.sockets.size) return

  presenceBySession.delete(sessionKey)
  broadcastPresence()
}

function clearRoomSocketData(socket) {
  for (const key of ['code', 'playerId', 'actionWindow', 'actionCount'])
    delete socket.data[key]
}

function nameForSocket(socket, submittedName) {
  const username = access.usernameForSession(socket.data.sessionKey)
  if (username) return username
  if (access.required) return ''
  return typeof submittedName === 'string' ? submittedName.trim().slice(0, 20) : ''
}

function snapshot(room, player) {
  const state = {
    code: room.code,
    type: room.type,
    phase: room.phase,
    hostId: room.hostId,
    me: player.id,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      connected: Boolean(p.socketId) || Boolean(p.bot),
      bot: Boolean(p.bot),
      score: p.score,
      color: p.color,
    })),
    settings: room.settings,
    trafficMode: room.trafficMode,
    trafficBoardSize: room.trafficBoardSize,
    airMode: room.airMode,
    coinMode: room.coinMode,
    huntMode: room.huntMode,
    tileMode: room.tileMode,
    breakoutMode: room.breakoutMode,
    fermiMode: room.fermiMode,
    cardOptions: room.cardOptions,
    songOptions: room.songOptions,
    songMode: room.songMode,
    bandleMode: room.bandleMode,
    bandleOptions: room.bandleOptions,
    listed: room.listed,
    chat: room.chat,
    enabled: room.enabled,
    packs: room.type === 'cards' ? Object.entries(packs).map(([id, pack]) => ({
      id,
      name: pack.name,
      author: pack.author,
      license: pack.license,
      licenseUrl: pack.licenseUrl,
      source: pack.source,
      edition: pack.edition,
      collection: pack.collection,
      promptCount: pack.prompts.length,
      answerCount: pack.answers.length,
      download: pack.license ? `/api/cards/packs/${id}` : null,
    })) : undefined,
  }
  if (room.type === 'cards' && room.game) state.game = cardView(room, player)
  if (room.type === 'tile-fit' && room.game) state.game = tileFitView(room, player)
  if (room.type === 'breakout' && room.game) state.game = breakoutView(room, player)
  if (room.type === 'fermi' && room.game) state.game = fermiView(room, player)
  if (room.type === 'word-hunt' && room.game) state.game = wordHuntView(room, player)
  if (room.type === 'traffic' && room.game) state.game = trafficView(room, player)
  if (room.type === 'air-hockey' && room.game) state.game = airView(room, player)
  if (room.type === 'coin-maze' && room.game) state.game = coinView(room, player)
  if (room.type === 'strategy' && room.game) state.game = room.game
  if (isDrawing(room.type) && room.game) state.game = drawingView(room, player)
  if (room.type === 'songless-multiplayer' && room.game) state.game = songlessView(room, player)
  if (room.type === 'bandle-multiplayer' && room.game) state.game = bandleRoomView(room, player)
  return state
}

function broadcast(room) {
  for (const player of room.players) {
    if (player.socketId) io.to(player.socketId).emit('state', snapshot(room, player))
  }
}

function removePlayer(room, player) {
  clearTimeout(player.timer)
  const index = room.players.indexOf(player)
  if (index < 0) return
  if (room.type === 'bandle-multiplayer' && room.game) bandleLeave(room, player)
  room.players.splice(index, 1)
  if (room.type === 'songless-multiplayer' && room.game) delete room.game.slots[player.id]
  if (!room.players.some((p) => !p.bot)) {
    rooms.delete(room.code)
    return
  }
  if (room.hostId === player.id)
    room.hostId = (room.players.find((p) => p.socketId) || room.players.find((p) => !p.bot)).id
  if (room.type === 'cards' && room.game) cardLeave(room, player)
  if (room.type === 'tile-fit' && room.game) tileFitLeave(room, player)
  if (room.type === 'breakout' && room.game) breakoutLeave(room, player)
  if (room.type === 'word-hunt' && room.game) wordHuntLeave(room, player)
  if (room.type === 'traffic' && room.game) trafficLeave(room, player)
  if (room.type === 'air-hockey' && room.game) airLeave(room, player)
  if (room.type === 'coin-maze' && room.game) coinLeave(room, player)
  if (room.type === 'fermi' && room.game) fermiLeave(room, player)
  if (room.type === 'strategy' && room.game) {
    for (const territory of room.game.territories) {
      if (territory.owner === player.id) {
        territory.owner = null
        territory.troops = 5
      }
    }
    checkStrategyWinner(room)
  }
  if (isDrawing(room.type) && room.game) drawingLeave(room, player)
  broadcast(room)
}

function checkStrategyWinner(room) {
  if (room.phase !== 'playing') return
  const owners = new Set(room.game.territories.map((t) => t.owner).filter(Boolean))
  if (owners.size === 1) {
    room.game.winner = [...owners][0]
    room.phase = 'finished'
  }
}

function join(socket, room, player) {
  clearTimeout(player.timer)
  if (player.socketId && player.socketId !== socket.id) {
    const old = io.sockets.sockets.get(player.socketId)
    if (old) {
      clearRoomSocketData(old)
      old.leave(room.code)
      old.emit('replaced')
    }
  }
  player.socketId = socket.id
  if (!room.players.some((p) => p.id === room.hostId && p.socketId)) room.hostId = player.id
  socket.data = { ...socket.data, code: room.code, playerId: player.id }
  socket.join(room.code)
}

function joinAttemptKey(socket) {
  return access.sessionHandle(socket.request) || socket.handshake.address || 'unknown'
}

function allowJoinAttempt(socket) {
  const key = joinAttemptKey(socket)
  const now = Date.now()
  for (const [entryKey, entry] of joinAttempts) {
    if (now - entry.since >= 60_000) joinAttempts.delete(entryKey)
  }
  const previous = joinAttempts.get(key)
  const entry = previous && now - previous.since < 60_000 ? previous : { since: now, count: 0 }
  if (entry.count >= 30) return false
  entry.count++
  joinAttempts.set(key, entry)
  return true
}

function respond(callback, result) {
  if (typeof callback === 'function') callback(result)
}

function recordStartedSession(room) {
  try {
    playCountStore.record(room.type, randomUUID())
  } catch (error) {
    console.error(`Failed to record multiplayer play count for ${room.type}:`, error)
  }
}

function listedRooms(type) {
  return [...rooms.values()]
    .filter(
      (room) =>
        room.listed &&
        (!type || room.type === type) &&
        (room.phase === 'lobby' || room.type === 'songless-multiplayer') &&
        room.players.some((player) => player.socketId),
    )
    .map((room) => ({
      code: room.code,
      type: room.type,
      host: room.players.find((player) => player.id === room.hostId)?.name || 'Host',
      players: room.players.length,
      maxPlayers: roomTypes[room.type].max,
      phase: room.phase,
      options: room.songOptions,
      mode: room.songMode,
    }))
    .sort((a, b) => b.players - a.players || a.type.localeCompare(b.type))
}

io.on('connection', (socket) => {
  addSocketPresence(socket)
  if (socket.data.sessionKey && ![...io.sockets.sockets.values()].some(
    (other) => other.id !== socket.id && other.data.sessionKey === socket.data.sessionKey,
  )) push.notify({ title: 'Someone is online', body: 'A friend just opened Afterhours.' }, socket.data.sessionKey)
  socket.on('lobbies:list', (callback) => respond(callback, { rooms: listedRooms() }))
  socket.on('songless:list', (callback) =>
    respond(callback, { rooms: listedRooms('songless-multiplayer') }),
  )
  socket.on('create', (data, callback) => {
    if (playerFor(socket).player)
      return respond(callback, { error: 'Leave your current room first.' })
    const name = nameForSocket(socket, data?.name)
    if (!name || !Object.hasOwn(roomTypes, data?.type || ''))
      return respond(callback, {
        error: 'Choose a game and enter a nickname.',
      })
    if (data.type === 'fermi' && data.listed === true)
      return respond(callback, { error: 'Fermi rooms are private.' })
    let songOptions
    let bandleMode
    let bandleGroupMode
    let bandleOptions
    if (data.type === 'songless-multiplayer') {
      if (
        data.songMode !== undefined &&
        !['competitive', 'cooperative'].includes(data.songMode)
      )
        return respond(callback, { error: 'Choose competitive or cooperative play.' })
      try {
        songOptions = normalizeSongOptions(data.songOptions)
        if (!filterSongs(songCatalog, songOptions).length)
          throw Error(
            'No matching songs. Broaden the filters; clean recordings are not verified yet.',
          )
      } catch (error) {
        return respond(callback, { error: error.message })
      }
      if (data.listed === true) {
        const existing = [...rooms.values()].find(
          (r) =>
            r.type === data.type &&
            r.listed &&
            r.songMode === (data.songMode || 'competitive') &&
            r.players.length < 50 &&
            JSON.stringify(r.songOptions) === JSON.stringify(songOptions),
        )
        if (existing) {
          const player = {
            id: randomUUID(),
            token: randomBytes(24).toString('hex'),
            name,
            score: 0,
            hand: [],
            color: colors[existing.players.length % colors.length],
          }
          existing.players.push(player)
          join(socket, existing, player)
          songlessJoin(existing, player)
          respond(callback, { code: existing.code, token: player.token })
          broadcast(existing)
          return
        }
      }
    }
    if (data.type === 'bandle-multiplayer') {
      if (!bandleCatalog.length)
        return respond(callback, { error: 'No Bandle-ready songs are staged on this server.' })
      try {
        bandleMode = normalizeBandleMode(data.bandleMode || 'layered')
        bandleGroupMode = normalizeBandleGroupMode(data.songMode || 'competitive')
        bandleOptions = normalizeBandleFilters(data.songOptions)
        if (!filterBandleTracks(bandleCatalog, bandleOptions).length)
          throw Error('No Bandle-ready songs match these filters.')
      } catch (error) {
        return respond(callback, { error: error.message })
      }
    }
    const room = {
      code: code(),
      type: data.type,
      phase: 'lobby',
      players: [],
      chat: [],
      enabled: data.type === 'cards' ? ['pyx-live-2'] : ['core'],
      cardOptions: data.type === 'cards' ? defaultCardOptions() : undefined,
      trafficMode: data.type === 'traffic' ? 'competitive' : undefined,
      trafficBoardSize: data.type === 'traffic' ? 6 : undefined,
      airMode: data.type === 'air-hockey' ? 'competitive' : undefined,
      coinMode: data.type === 'coin-maze' ? 'competitive' : undefined,
      huntMode: data.type === 'word-hunt' ? 'competitive' : undefined,
      tileMode: data.type === 'tile-fit' ? 'competitive' : undefined,
      breakoutMode: data.type === 'breakout' ? 'competitive' : undefined,
      fermiMode: data.type === 'fermi' ? 'competitive' : undefined,
      game: null,
      settings: { rounds: 3, seconds: 60, target: 7 },
      songOptions,
      songMode:
        data.type === 'songless-multiplayer' ? data.songMode || 'competitive' : bandleGroupMode,
      bandleMode,
      bandleOptions,
      bandleTeamScore: 0,
      listed: data.listed === true,
    }
    const player = {
      id: randomUUID(),
      token: randomBytes(24).toString('hex'),
      name,
      score: 0,
      hand: [],
      color: colors[0],
    }
    room.hostId = player.id
    room.players.push(player)
    rooms.set(room.code, room)
    join(socket, room, player)
    if (room.type === 'songless-multiplayer') {
      beginSongless(room)
      recordStartedSession(room)
    }
    push.notify({ title: 'A room was created', body: `${name} started ${roomTypes[room.type].name || 'a game'}.` }, socket.data.sessionKey)
    respond(callback, { code: room.code, token: player.token })
    broadcast(room)
  })

  socket.on('join', (data, callback) => {
    if (playerFor(socket).player)
      return respond(callback, { error: 'Leave your current room first.' })
    const name = nameForSocket(socket, data?.name)
    if (access.required && !name)
      return respond(callback, { error: 'Enter a nickname.' })
    const suppliedToken = typeof data?.token === 'string' ? data.token : ''
    if (!suppliedToken && !allowJoinAttempt(socket))
      return respond(callback, { error: 'Too many join attempts. Try again in a minute.' })
    const room = rooms.get(typeof data?.code === 'string' ? data.code.trim().toUpperCase() : '')
    if (!room) return respond(callback, { error: 'Room not found.' })
    let player =
      suppliedToken && room.players.find((p) => p.token === suppliedToken)
    if (!player) {
      if (!name) return respond(callback, { error: 'Enter a nickname.' })
      if (room.type === 'cards' && room.cardOptions.mode === 'practice')
        return respond(callback, {
          error: 'Practice is a solo workshop. Create another table to play together.',
        })
      if (room.phase !== 'lobby' && room.type !== 'songless-multiplayer')
        return respond(callback, { error: 'This game has already started.' })
      if (room.players.length >= roomTypes[room.type].max)
        return respond(callback, { error: 'This room is full.' })
      player = {
        id: randomUUID(),
        token: randomBytes(24).toString('hex'),
        name,
        score: 0,
        hand: [],
        color:
          colors.find((color) => !room.players.some((p) => p.color === color)) ||
          colors[room.players.length % colors.length],
      }
      room.players.push(player)
    } else if (name) player.name = name
    join(socket, room, player)
    if (room.type === 'songless-multiplayer') songlessJoin(room, player)
    respond(callback, { code: room.code, token: player.token })
    broadcast(room)
  })

  socket.on('leave', (callback) => {
    const { room, player } = playerFor(socket)
    if (!player) return
    socket.leave(room.code)
    clearRoomSocketData(socket)
    removePlayer(room, player)
    respond(callback, { ok: true })
  })

  socket.on('action', (data, callback) => {
    const { room, player } = playerFor(socket)
    const fail = (message) => respond(callback, { error: message })
    if (!player || !data || typeof data !== 'object') return fail('Join a room first.')
    const now = Date.now()
    if (!socket.data.actionWindow || now - socket.data.actionWindow > 1000) {
      socket.data.actionWindow = now
      socket.data.actionCount = 0
    }
    if (++socket.data.actionCount > 80) return fail('Slow down for a moment.')
    const startedFromLobby = data.type === 'start' && room.phase === 'lobby'
    if (data.type === 'chat' || data.type === 'reaction') {
      const reaction = data.type === 'reaction'
      const text = reaction
        ? data.reaction
        : typeof data.text === 'string'
          ? data.text.trim().slice(0, 240)
          : ''
      const prohibited = /\b(fuck|shit|cunt|nigger|faggot)\b/i
      if (!text) return fail('Write a message first.')
      if (reaction && !['👏', '🔥', '🎵', '😅'].includes(text))
        return fail('Choose a reaction.')
      if (prohibited.test(text)) return fail('Keep the room chat friendly.')
      if (
        room.type === 'songless-multiplayer' &&
        room.phase === 'playing' &&
        room.game?.trackId
      ) {
        const answer = songCatalog.find((track) => track.id === room.game.trackId)
        const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
        if (answer && normalize(text).includes(normalize(answer.name)))
          return fail('Save the song title for the reveal.')
      }
      if (room.type === 'bandle-multiplayer' && room.phase === 'playing' && room.game?.trackId) {
        const answer = bandleCatalog.find((track) => track.id === room.game.trackId)
        const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
        if (answer && [answer.name, answer.artist].some((value) => normalize(text).includes(normalize(value))))
          return fail('Save the song and artist for the reveal.')
      }
      room.chat.push({
        id: randomUUID(),
        playerId: player.id,
        name: player.name,
        color: player.color,
        text,
        at: now,
      })
      room.chat = room.chat.slice(-80)
      if (!reaction) push.notify({ title: `Message from ${player.name}`, body: text }, socket.data.sessionKey)
    } else if (
      data.type === 'visibility' &&
      room.hostId === player.id &&
      (room.phase === 'lobby' || room.type === 'songless-multiplayer')
    ) {
      if (typeof data.listed !== 'boolean') return fail('Choose whether this lobby is public.')
      if (room.type === 'fermi' && data.listed)
        return fail('Fermi rooms are private.')
      if (data.listed && room.type === 'cards' && room.cardOptions.mode === 'practice')
        return fail('Practice tables are solo and cannot be listed.')
      room.listed = data.listed
    } else if (room.type === 'fermi' && data.type === 'fermi-options' && room.phase === 'lobby' && room.hostId === player.id) {
      if (!['competitive', 'cooperative'].includes(data.mode))
        return fail('Choose competitive or cooperative mode.')
      room.fermiMode = data.mode
    } else if (
      room.type === 'fermi' &&
      room.game &&
      ['fermi-submit', 'fermi-next'].includes(data.type)
    ) {
      try { fermiAction(room, player, data) } catch (error) { return fail(error.message) }
    } else if (room.type === 'tile-fit' && data.type === 'tile-options' && room.phase === 'lobby' && room.hostId === player.id) {
      if (!['competitive', 'cooperative'].includes(data.mode)) return fail('Choose score race or cooperative mode.')
      room.tileMode = data.mode
    } else if (room.type === 'breakout' && data.type === 'breakout-options' && room.phase === 'lobby' && room.hostId === player.id) {
      if (!['competitive', 'cooperative'].includes(data.mode)) return fail('Choose race or co-op mode.')
      room.breakoutMode = data.mode
    } else if (room.type === 'breakout' && room.game && room.phase === 'playing') {
      try { breakoutAction(room, player, data) } catch (error) { return fail(error.message) }
    } else if (room.type === 'tile-fit' && room.game && !['lobby', 'start'].includes(data.type)) {
      try { tileFitAction(room, player, data, now) } catch (error) { return fail(error.message) }
    } else if (room.type === 'word-hunt' && data.type === 'hunt-options' && room.phase === 'lobby' && room.hostId === player.id) {
      if (!['competitive', 'cooperative'].includes(data.mode)) return fail('Choose race or cooperative mode.')
      room.huntMode = data.mode
    } else if (room.type === 'word-hunt' && room.game && !['lobby', 'start'].includes(data.type)) {
      if (wordHuntTick(room, now)) broadcast(room)
      try { wordHuntAction(room, player, data, now) } catch (error) { return fail(error.message) }
    } else if (room.type === 'coin-maze' && data.type === 'coin-options' && room.phase === 'lobby' && room.hostId === player.id) {
      if (!['competitive', 'cooperative'].includes(data.mode)) return fail('Choose race or cooperative mode.')
      room.coinMode = data.mode
    } else if (room.type === 'coin-maze' && room.game && !['lobby', 'start'].includes(data.type)) {
      if (coinTick(room, now)) broadcast(room)
      try { coinAction(room, player, data, now) } catch (error) { return fail(error.message) }
    } else if (room.type === 'air-hockey' && data.type === 'air-options' && room.phase === 'lobby' && room.hostId === player.id) {
      if (!['competitive', 'cooperative'].includes(data.mode)) return fail('Choose race or cooperative mode.')
      room.airMode = data.mode
    } else if (room.type === 'air-hockey' && room.game && !['lobby', 'start'].includes(data.type)) {
      try { airAction(room, player, data, now) } catch (error) { return fail(error.message) }
    } else if (room.type === 'traffic' && data.type === 'traffic-options' && room.phase === 'lobby' && room.hostId === player.id) {
      if (data.mode !== undefined) {
        if (!['competitive', 'cooperative'].includes(data.mode)) return fail('Choose race or cooperative mode.')
        room.trafficMode = data.mode
      }
      if (data.boardSize !== undefined) {
        if (![6, 7, 8].includes(data.boardSize)) return fail('Choose a 6×6, 7×7, or 8×8 board.')
        room.trafficBoardSize = data.boardSize
      }
    } else if (room.type === 'traffic' && room.game && !['lobby', 'start'].includes(data.type)) {
      try { trafficAction(room, player, data, now) } catch (error) { return fail(error.message) }
    } else if (room.type === 'songless-multiplayer') {
      if (songlessTick(room, now)) broadcast(room)
      try {
        if (data.type === 'restart' && room.hostId === player.id) {
          beginSongless(room, now)
          room.players.forEach((p) => {
            p.score = 0
          })
        } else songlessAction(room, player, data, now)
      } catch (error) {
        return fail(error.message)
      }
    } else if (room.type === 'bandle-multiplayer') {
      if (data.type === 'bandle-settings' && room.phase === 'lobby' && room.hostId === player.id) {
        try {
          if (data.bandleMode !== undefined) room.bandleMode = normalizeBandleMode(data.bandleMode)
          if (data.groupMode !== undefined) room.songMode = normalizeBandleGroupMode(data.groupMode)
          if (data.bandleMode === undefined && data.groupMode === undefined)
            throw Error('Choose an audio or group mode.')
        } catch (error) {
          return fail(error.message)
        }
      } else if (data.type === 'start' && room.phase === 'lobby' && room.hostId === player.id) {
        if (room.players.length < roomTypes[room.type].min)
          return fail(`At least ${roomTypes[room.type].min} players are needed.`)
        if (room.players.some((member) => !member.socketId))
          return fail('Wait for players to reconnect or leave before starting.')
        room.players.forEach((member) => { member.score = 0 })
        room.bandleTeamScore = 0
        try { startBandle(room, { now }) } catch (error) { return fail(error.message) }
      } else if (data.type === 'lobby' && room.hostId === player.id && room.phase !== 'lobby') {
        clearBandle(room)
        room.phase = 'lobby'
      } else {
        if (bandleTick(room, now)) {
          respond(callback, { ok: true })
          broadcast(room)
          return
        }
        try { bandleRoomAction(room, player, data, now) } catch (error) { return fail(error.message) }
      }
    } else if (
      room.type === 'cards' &&
      room.phase === 'lobby' &&
      room.hostId === player.id &&
      ['card-options', 'card-bots'].includes(data.type)
    ) {
      try {
        if (data.type === 'card-bots') setCardBots(room, data.count)
        else {
          const next = normalizeCardOptions(data.options)
          if (next.mode === 'practice' && room.players.filter((p) => !p.bot).length !== 1)
            throw Error('Practice is solo. Start a separate table for your workshop.')
          room.cardOptions = next
          if (next.mode === 'practice') {
            setCardBots(room, 0)
            room.listed = false
          }
        }
      } catch (error) {
        return fail(error.message)
      }
    } else if (
      room.type === 'cards' &&
      room.game &&
      !['start', 'lobby', 'packs'].includes(data.type)
    ) {
      try {
        cardAction(room, player, data)
      } catch (error) {
        return fail(error.message)
      }
    } else if (
      data.type === 'settings' &&
      room.type !== 'cards' &&
      room.phase === 'lobby' &&
      room.hostId === player.id
    ) {
      const next = data.settings
      if (
        !next ||
        !Number.isInteger(next.rounds) ||
        next.rounds < 1 ||
        next.rounds > 5 ||
        !Number.isInteger(next.seconds) ||
        next.seconds < 15 ||
        next.seconds > 180 ||
        !Number.isInteger(next.target) ||
        next.target < 1 ||
        next.target > 30
      )
        return fail('Invalid lobby settings.')
      room.settings = {
        rounds: next.rounds,
        seconds: next.seconds,
        target: next.target,
      }
    } else if (isDrawing(room.type) && room.game && !['start', 'lobby'].includes(data.type)) {
      try {
        drawingAction(room, player, data)
      } catch (error) {
        return fail(error.message)
      }
    } else if (
      data.type === 'packs' &&
      room.type === 'cards' &&
      room.phase === 'lobby' &&
      room.hostId === player.id
    ) {
      if (
        !Array.isArray(data.enabled) ||
        !data.enabled.length ||
        data.enabled.some((key) => !Object.hasOwn(packs, key))
      )
        return fail('Select at least one valid pack.')
      room.enabled = [...new Set(data.enabled)]
    } else if (data.type === 'start' && room.phase === 'lobby' && room.hostId === player.id) {
      if (room.players.some((p) => !p.bot && !p.socketId))
        return fail('Wait for players to reconnect or leave before starting.')
      if (room.type === 'tile-fit') {
        try { startTileFit(room, now) } catch (error) { return fail(error.message) }
      } else if (room.type === 'breakout') {
        startBreakout(room)
      } else if (room.type === 'fermi') {
        try { startFermi(room) } catch (error) { return fail(error.message) }
      } else if (room.type === 'word-hunt') {
        try { startWordHunt(room, now) } catch (error) { return fail(error.message) }
      } else if (room.type === 'coin-maze') {
        try { startCoin(room) } catch (error) { return fail(error.message) }
      } else if (room.type === 'air-hockey') {
        try { startAir(room) } catch (error) { return fail(error.message) }
      } else if (room.type === 'traffic') {
        try { startTraffic(room) } catch (error) { return fail(error.message) }
      } else if (isDrawing(room.type)) {
        if (room.players.length < roomTypes[room.type].min)
          return fail(`At least ${roomTypes[room.type].min} players are needed.`)
        room.players.forEach((p) => {
          p.score = 0
        })
        startDrawing(room)
      } else if (room.type === 'cards') {
        try {
          startCards(room)
        } catch (error) {
          return fail(error.message)
        }
      } else {
        if (room.players.length < 2) return fail('At least 2 players are needed.')
        room.game = {
          territories: Array.from({ length: 20 }, (_, id) => ({
            id,
            owner: room.players[id]?.id || null,
            troops: id < room.players.length ? 20 : 5,
          })),
          winner: null,
        }
        room.phase = 'playing'
      }
    } else if (data.type === 'move' && room.type === 'strategy' && room.phase === 'playing') {
      const from = room.game.territories.find((t) => t.id === data.from)
      const to = room.game.territories.find((t) => t.id === data.to)
      if (
        !from ||
        !to ||
        from.owner !== player.id ||
        !Number.isInteger(data.troops) ||
        data.troops < 1 ||
        data.troops >= from.troops
      )
        return fail('Invalid troop movement.')
      const adjacent =
        (Math.abs(from.id - to.id) === 1 &&
          Math.floor(from.id / 5) === Math.floor(to.id / 5)) ||
        Math.abs(from.id - to.id) === 5
      if (!adjacent) return fail('Choose an adjacent territory.')
      from.troops -= data.troops
      if (to.owner === player.id) to.troops += data.troops
      else if (data.troops > to.troops) {
        to.owner = player.id
        to.troops = data.troops - to.troops
      } else to.troops -= data.troops
      checkStrategyWinner(room)
    } else if (data.type === 'lobby' && room.hostId === player.id && room.phase !== 'lobby') {
      if (room.type === 'cards') refundTemporaryWagers(room)
      room.phase = 'lobby'
      room.game = null
    } else return fail('That action is not available.')
    if (startedFromLobby && room.phase !== 'lobby') recordStartedSession(room)
    respond(callback, { ok: true })
    broadcast(room)
  })

  socket.on('disconnect', () => {
    removeSocketPresence(socket)
    const { room, player } = playerFor(socket)
    if (!player) return
    player.socketId = null
    if (room.hostId === player.id)
      room.hostId = (room.players.find((p) => p.socketId) || player).id
    player.timer = setTimeout(() => removePlayer(room, player), graceMs)
    broadcast(room)
  })
})

access.onSessionRevoked((sessionKey) => {
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.sessionKey === sessionKey) socket.disconnect(true)
  }
})

let lastStrategyTick = 0
const tick = setInterval(() => {
  const now = Date.now()
  const strategyDue = now - lastStrategyTick >= 1000
  if (strategyDue) lastStrategyTick = now
  for (const room of rooms.values()) {
    if (room.type === 'tile-fit' && tileFitTick(room, now)) broadcast(room)
    if (room.type === 'word-hunt' && wordHuntTick(room, now)) broadcast(room)
    if (room.type === 'coin-maze' && coinTick(room, now)) broadcast(room)
    if (room.type === 'cards' && room.game && cardsTick(room, now)) broadcast(room)
    if (room.type === 'songless-multiplayer' && songlessTick(room, now)) broadcast(room)
    if (room.type === 'bandle-multiplayer' && bandleTick(room, now)) broadcast(room)
    if (isDrawing(room.type) && room.game && drawingTick(room, now)) broadcast(room)
    if (!strategyDue || room.type !== 'strategy' || room.phase !== 'playing') continue
    for (const territory of room.game.territories) {
      if (territory.owner) territory.troops = Math.min(territory.troops + 1, 100)
    }
    broadcast(room)
  }
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.sessionKey && !access.activeSession(socket.data.sessionKey))
      socket.disconnect(true)
  }
}, 100)
tick.unref()

const port = Number(process.env.PORT) || 3001
const host =
  process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')
if (process.env.SONGLESS_EXTERNAL_CATALOG !== '0')
  await initializeExternalSonglessCatalog()
http.listen(port, host, () => console.log(`Game server listening on ${host}:${port}`))
