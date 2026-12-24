import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { multiplayer, solo, roomTypes } from '../../shared/catalog.mjs'
import { ClubControls } from './club/ClubContext'
import { ClubIcon } from './club/ClubIcon'
import LobbyVisibilitySetting from './club/LobbyVisibilitySetting'
import { useGameAudioFocus } from './club/club-state'
import { OnlineMembers } from './club/OnlineMembers'
import {
  dailyFiveEventId,
  dailyFiveSavedRunId,
  isFirstAcceptedAction,
} from './game-start-boundaries.mjs'
import { createPlayEventId, reportPlayStart } from './play-counts.mjs'
import './club/online-members.css'
import DrawingGame from './games/DrawingGame'
import RhythmPlus from './games/RhythmPlus'
import CardGame, { CardLobby } from './games/CardGame'
import TrafficSolo, { TrafficLobby, TrafficLive } from './games/TrafficJam'
import AirSolo, { AirLobby, AirLive } from './games/AirHockey'
import CoinSolo, { CoinLobby, CoinLive } from './games/CoinMaze'
import AnimatedNumber from './club/AnimatedNumber'
import SonglessSolo, { SonglessLive, SonglessRoomSetup } from './games/Songless'
import BandleSolo, { BandleLive, BandleLobby, BandleRoomSetup } from './games/Bandle'
import { Snake, Minesweeper } from './games/SoloClassics'

const TileFit = lazy(() => import('./games/TileFit'))
const WordHunt = lazy(() => import('./games/WordHunt'))
const Fermi = lazy(() => import('./games/Fermi'))
const Breakout = lazy(() => import('./games/Breakout'))
const AirHockeyDuel = lazy(() => import('./games/AirHockeyDuel'))

const serverUrl =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? location.origin : 'http://localhost:3001')
const isProduction = import.meta.env.PROD
const openFrontUrl = import.meta.env.VITE_OPENFRONT_URL || 'https://openfront.io'
const openFrontGame = {
  id: 'openfront', name: 'OpenFront', multi: true, solo: true,
  category: 'Strategy', icon: 'flag',
  description: 'Build a nation, expand across the map, and outplay your rivals. OpenFront runs its own game server.',
}
const names = Object.fromEntries(multiplayer.map((game) => [game.id, game.name]))
const readStorage = (storage, key) => {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}
const writeStorage = (storage, key, value) => {
  try {
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, value)
  } catch {
    /* Storage is optional. */
  }
}
const words = [
  'APPLE',
  'BEACH',
  'BRAVE',
  'CLOUD',
  'DREAM',
  'FLAME',
  'GRAPE',
  'HOUSE',
  'LIGHT',
  'MOUSE',
  'OCEAN',
  'PLANT',
  'RIVER',
  'SMILE',
  'STONE',
  'TIGER',
  'TRAIN',
  'WATER',
  'WORLD',
  'ZEBRA',
]

function DailyPuzzle({ onBack }) {
  const [day, setDay] = useState('')
  useEffect(() => {
    const update = () => setDay(new Date().toISOString().slice(0, 10))
    update()
    const timer = setInterval(update, 30_000)
    return () => clearInterval(timer)
  }, [])
  return day ? <DailyPuzzleGame key={day} day={day} onBack={onBack} /> : null
}

function DailyPuzzleGame({ day, onBack }) {
  const answer = words[Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000) % words.length]
  const [savedRun] = useState(() => {
    try {
      return JSON.parse(readStorage(localStorage, `daily-${day}`))
    } catch {
      return null
    }
  })
  const [guesses, setGuesses] = useState(() => {
    const savedGuesses = Array.isArray(savedRun) ? savedRun : savedRun?.guesses
    return Array.isArray(savedGuesses)
      ? savedGuesses.filter((w) => typeof w === 'string' && /^[A-Z]{5}$/.test(w)).slice(0, 6)
      : []
  })
  const [startRunId, setStartRunId] = useState(() => dailyFiveSavedRunId(savedRun))
  const [guess, setGuess] = useState('')
  const finished = guesses.includes(answer) || guesses.length >= 6
  useEffect(() => {
    let saved
    try {
      saved = JSON.parse(readStorage(localStorage, `daily-${day}`))
    } catch {
      saved = null
    }
    const runId = dailyFiveSavedRunId(saved)
    if (runId)
      void reportPlayStart({ gameId: 'puzzle', eventId: dailyFiveEventId(day, runId) })
  }, [day])
  function submit(event) {
    event.preventDefault()
    if (!/^[A-Z]{5}$/.test(guess) || finished) return
    const next = [...guesses, guess]
    const startsRun = isFirstAcceptedAction({
      accepted: true,
      alreadyStarted: guesses.length > 0 || Boolean(startRunId),
    })
    const nextRunId = startsRun ? createPlayEventId() : startRunId
    setGuesses(next)
    if (startsRun) setStartRunId(nextRunId)
    writeStorage(
      localStorage,
      `daily-${day}`,
      JSON.stringify({ guesses: next, ...(nextRunId ? { startRunId: nextRunId } : {}) }),
    )
    setGuess('')
    if (startsRun)
      void reportPlayStart({ gameId: 'puzzle', eventId: dailyFiveEventId(day, nextRunId) })
  }
  function tiles(word) {
    const remaining = answer.split('')
    const result = Array(5).fill('miss')
    word.split('').forEach((letter, i) => {
      if (letter === answer[i]) {
        result[i] = 'correct'
        remaining[i] = null
      }
    })
    word.split('').forEach((letter, i) => {
      if (result[i] === 'correct') return
      const index = remaining.indexOf(letter)
      if (index !== -1) {
        result[i] = 'present'
        remaining[index] = null
      }
    })
    return result
  }
  return (
    <section className="panel puzzle">
      <button className="text-button" onClick={onBack}>
        <ClubIcon name="arrow-right" size={16} className="icon-back" /> Back to hub
      </button>
      <div className="eyebrow">Solo · Daily puzzle</div>
      <h2>Daily Five</h2>
      <p>Find today’s five-letter word in six tries. A new puzzle arrives at midnight UTC.</p>
      <div className="puzzle-grid" aria-label="Your guesses">
        {Array.from({ length: 6 }, (_, row) => {
          const word = guesses[row] || ''
          const states = word ? tiles(word) : []
          return (
            <div className="tile-row" key={row}>
              {Array.from({ length: 5 }, (_, i) => (
                <div className={`tile ${states[i] || ''}`} key={i}>
                  {word[i] || ''}
                </div>
              ))}
            </div>
          )
        })}
      </div>
      {finished ? (
        <p className="notice">
          {guesses.includes(answer) ? 'Nicely done' : `Today’s word was ${answer}.`} Come back
          tomorrow.
        </p>
      ) : (
        <form className="guess-form" onSubmit={submit}>
          <input
            aria-label="Five letter guess"
            maxLength="5"
            value={guess}
            onChange={(event) =>
              setGuess(event.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
            }
            placeholder="Your guess"
          />
          <button className="primary" disabled={guess.length !== 5}>
            Guess
          </button>
        </form>
      )}
      <p className="hint">
        <span className="dot correct" /> Right spot <span className="dot present" /> In the word{' '}
        <span className="dot miss" /> Not in the word
      </p>
    </section>
  )
}

function RoomChat({ room, action, connected }) {
  const [text, setText] = useState('')
  const listRef = useRef(null)
  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
  }, [room.chat?.length])
  return (
    <section className="room-chat" aria-labelledby="room-chat-title">
      <div className="room-chat-heading">
        <h3 id="room-chat-title">
          Room chat
        </h3>
        <span className="room-chat-live">
          <span /> {room.players.filter((player) => player.connected).length} online
        </span>
      </div>
      <div
        className="room-chat-messages"
        ref={listRef}
        aria-live="polite"
        aria-label="Messages in this lobby"
      >
        {room.chat?.length ? (
          room.chat.map((message) => {
            const player = room.players.find((member) => member.id === message.playerId)
            const color = message.color || player?.color || '#64748b'
            const name = player?.name || message.name
            return (
              <div className="room-chat-message" key={message.id}>
                <div className="room-chat-avatar" style={{ background: color }} aria-hidden="true">
                  {name[0]?.toUpperCase()}
                </div>
                <div className="room-chat-body">
                  <div className="room-chat-meta">
                    <strong>{name}</strong>
                    <time dateTime={new Date(message.at).toISOString()}>
                      {new Date(message.at).toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </time>
                  </div>
                  <p>{message.text}</p>
                </div>
              </div>
            )
          })
        ) : (
          <div className="room-chat-empty">
            <strong>Start the conversation</strong>
            <p>Messages in this room stay with this lobby.</p>
          </div>
        )}
      </div>
      <form
        className="room-chat-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim()) return
          action({ type: 'chat', text })
          setText('')
        }}
      >
        <input
          aria-label="Write a room chat message"
          maxLength="240"
          placeholder="Write a message"
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={!connected}
        />
        <button disabled={!connected || !text.trim()} aria-label="Send message">
          <ClubIcon name="send" size={16} />
        </button>
      </form>
    </section>
  )
}

function App() {
  const [nickname, setNickname] = useState(() => readStorage(localStorage, 'nickname') || '')
  const [sessionUsername, setSessionUsername] = useState(null)
  const [onlineUsers, setOnlineUsers] = useState([])
  const [presenceStatus, setPresenceStatus] = useState('connecting')
  const [code, setCode] = useState(
    () =>
      new URLSearchParams(location.search)
        .get('room')
        ?.replace(/[^A-Fa-f0-9]/g, '')
        .slice(0, 6)
        .toUpperCase() || '',
  )
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [pending, setPending] = useState(false)
  const [copied, setCopied] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState('Not connected')
  const [room, setRoom] = useState(null)
  const [page, setPage] = useState('hub')
  const [darkRoomEntered, setDarkRoomEntered] = useState(false)
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(false)
  const [selected, setSelected] = useState(null)
  const [troops, setTroops] = useState(1)
  const [publicRooms, setPublicRooms] = useState([])
  const [publicRoomsLoaded, setPublicRoomsLoaded] = useState(false)
  const socketRef = useRef(null)
  const sessionUsernameRef = useRef(null)
  const restoredSocketIdRef = useRef(null)
  const darkRoomEntryReported = useRef(false)
  useGameAudioFocus(room && page === 'room' ? room.type : page)

  function enterDarkRoom() {
    if (darkRoomEntryReported.current) return
    darkRoomEntryReported.current = true
    setDarkRoomEntered(true)
    void reportPlayStart({ gameId: 'adarkroom', eventId: createPlayEventId() })
  }

  function restoreSavedRoom(connection, verifiedUsername = sessionUsernameRef.current) {
    const canJoin = !isProduction || typeof verifiedUsername === 'string'
    if (!connection.connected || !canJoin || restoredSocketIdRef.current === connection.id) return
    restoredSocketIdRef.current = connection.id
    const saved = readStorage(sessionStorage, 'room')
    if (!saved) return
    try {
      const savedRoom = JSON.parse(saved)
      connection.emit(
        'join',
        {
          ...savedRoom,
          ...(isProduction ? { name: verifiedUsername } : {}),
        },
        (result) => {
          if (result?.error) {
            writeStorage(sessionStorage, 'room', null)
            setRoom(null)
            setError(result.error)
          }
        },
      )
    } catch {
      writeStorage(sessionStorage, 'room', null)
    }
  }

  function socket() {
    if (socketRef.current) return socketRef.current
    const connection = io(serverUrl, { autoConnect: false })
    socketRef.current = connection
    connection.on('presence:update', (presence) => {
      const username =
        typeof presence?.username === 'string' && presence.username.length > 0
          ? presence.username
          : null
      sessionUsernameRef.current = username
      setSessionUsername(username)
      const isSignedIn = username !== null
      setOnlineUsers(
        isSignedIn && Array.isArray(presence.users)
          ? presence.users.filter((user) => typeof user === 'string')
          : [],
      )
      setPresenceStatus(isSignedIn ? 'ready' : 'unsigned')
      restoreSavedRoom(connection, username)
    })
    connection.on('connect', () => {
      setConnected(true)
      setConnectionStatus('Connected')
      setPresenceStatus('connecting')
      setOnlineUsers([])
      restoreSavedRoom(connection)
    })
    connection.on('state', (state) => {
      setRoom(state)
      setPage('room')
    })
    connection.on('disconnect', () => {
      setConnected(false)
      setConnectionStatus('Reconnecting…')
      setOnlineUsers([])
      setPresenceStatus('disconnected')
      sessionUsernameRef.current = null
      setSessionUsername(null)
      restoredSocketIdRef.current = null
    })
    connection.on('connect_error', () => {
      setConnectionStatus('Server unavailable')
      setOnlineUsers([])
      setPresenceStatus('unavailable')
      sessionUsernameRef.current = null
      setSessionUsername(null)
      setError(
        'Cannot reach the game server. Solo games still work. Check your connection and server URL.',
      )
    })
    connection.on('replaced', () => {
      writeStorage(sessionStorage, 'room', null)
      setRoom(null)
      setPage('hub')
      setError('This session was opened in another connection.')
      connection.disconnect()
    })
    connection.connect()
    return connection
  }
  useEffect(() => {
    if (readStorage(sessionStorage, 'room')) socket()
    return () => {
      socketRef.current?.disconnect()
      socketRef.current = null
    }
  }, [])
  useEffect(() => {
    if (page !== 'hub') return
    const connection = socket()
    let active = true
    const refresh = () => {
      connection.timeout(5000).emit('lobbies:list', (timeout, result) => {
        if (!active) return
        setPublicRoomsLoaded(true)
        if (!timeout && !result.error) setPublicRooms(result.rooms)
      })
    }
    connection.on('connect', refresh)
    if (connection.connected) refresh()
    const timer = setInterval(refresh, 5000)
    return () => {
      active = false
      clearInterval(timer)
      connection.off('connect', refresh)
    }
  }, [page])

  function enter(event, data) {
    setError('')
    if (pending) return
    if (isProduction && !sessionUsername) {
      setError('Your club identity is still loading. Please wait before joining a room.')
      return
    }
    const roomName = isProduction ? sessionUsername : nickname.trim()
    if (!roomName) {
      setError('Enter a nickname first.')
      document.getElementById('nickname')?.focus()
      return
    }
    if (event === 'join' && !/^[A-Z0-9]{6}$/.test(data.code || '')) {
      setError('Enter the 6-character room code.')
      return
    }
    if (!isProduction) writeStorage(localStorage, 'nickname', roomName)
    setPending(true)
    setConnectionStatus('Connecting…')
    const connection = socket()
    connection
      .timeout(8000)
      .emit(event, { ...data, name: roomName }, (timeout, result) => {
        setPending(false)
        if (timeout) {
          setError('The server did not respond. Please try again.')
          connection.disconnect()
          socketRef.current = null
          return
        }
        if (result.error) setError(result.error)
        else {
          writeStorage(
            sessionStorage,
            'room',
            JSON.stringify({ code: result.code, token: result.token }),
          )
          setSelected(null)
        }
      })
  }
  function action(data) {
    setError('')
    if (!socketRef.current?.connected) {
      setError('Reconnecting. Please wait before making a move.')
      return
    }
    socketRef.current.timeout(5000).emit('action', data, (timeout, result) => {
      if (timeout)
        setError('The action was not acknowledged. Check the game state before retrying.')
      else if (result.error) setError(result.error)
    })
  }
  async function copyInvite() {
    const url = new URL(location.href)
    url.search = ''
    url.searchParams.set('room', room.code)
    url.hash = ''
    try {
      await navigator.clipboard.writeText(url.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 3000)
    } catch {
      setError(`Copy this invite: ${url.href}`)
    }
  }
  function leave() {
    socketRef.current?.emit('leave')
    writeStorage(sessionStorage, 'room', null)
    socketRef.current?.disconnect()
    socketRef.current = null
    setRoom(null)
    setPage('hub')
    setSelected(null)
    setConnected(false)
    setConnectionStatus('Not connected')
    setOnlineUsers([])
    setPresenceStatus('connecting')
    sessionUsernameRef.current = null
    setSessionUsername(null)
    restoredSocketIdRef.current = null
    setError('')
  }
  const playerName = (id) => room?.players.find((player) => player.id === id)?.name || 'Unknown'
  const host = room?.hostId === room?.me

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to games
      </a>
      <header className="topbar">
        <div className="brand">
          <span className="brand-icon"><ClubIcon name="club-mark" size={20} /></span> AFTERHOURS{' '}
          <span className="brand-sub">/ GAME CLUB</span>
        </div>
        <div className="header-actions">
          <ClubControls />
        </div>
      </header>
      <main id="main-content" key={page}>
        {error && (
          <div className="error" role="alert">
            {error}
            <button onClick={() => setError('')} aria-label="Dismiss error">
              <ClubIcon name="close" size={16} />
            </button>
          </div>
        )}
        {page === 'bandle-setup' ? (
          <BandleRoomSetup
            nickname={nickname}
            onNickname={setNickname}
            fixedIdentity={sessionUsername}
            production={isProduction}
            pending={pending}
            onBack={() => setPage('hub')}
            onCreate={({ audioMode, groupMode, listed, songOptions }) => enter('create', {
              type: 'bandle-multiplayer',
              bandleMode: audioMode,
              songMode: groupMode,
              songOptions,
              listed,
            })}
          />
        ) : page === 'songless-setup' ? (
          <SonglessRoomSetup
            nickname={nickname}
            onNickname={setNickname}
            fixedIdentity={sessionUsername}
            production={isProduction}
            pending={pending}
            onBack={() => setPage('hub')}
            onCreate={(songOptions, listed, songMode) =>
              enter('create', {
                type: 'songless-multiplayer',
                songOptions,
                listed,
                songMode,
              })
            }
            onJoin={(roomCode) => enter('join', { code: roomCode })}
            loadRooms={(done) =>
              socket()
                .timeout(5000)
                .emit('songless:list', (err, result) =>
                  done(
                    err
                      ? {
                          error: 'Could not load rooms. Check your connection.',
                        }
                      : result,
                  ),
                )
            }
          />
        ) : page === 'bandle' ? (
          <section className="bandle-solo-shell">
            <button className="text-button" onClick={() => setPage('hub')}><ClubIcon name="arrow-right" size={16} className="icon-back" /> Back to hub</button>
            <BandleSolo />
          </section>
        ) : page === 'air-hockey-duel' ? (
          <section className="panel solo-panel duel-panel">
            <button className="text-button" onClick={() => setPage('hub')}>
              <ClubIcon name="arrow-right" size={16} className="icon-back" /> Back to hub
            </button>
            <Suspense fallback={<p role="status">Loading Air Hockey Duel…</p>}>
              <AirHockeyDuel />
            </Suspense>
          </section>
        ) : ['snake', 'mines', 'adarkroom', 'rhythm-plus', 'songless', 'traffic-solo', 'air-solo', 'coin-solo', 'hunt-solo', 'tile-solo', 'fermi-solo', 'breakout-solo'].includes(page) ? (
          <section className={`panel solo-panel ${page === 'adarkroom' ? 'full-game' : ''} ${page === 'songless' ? 'songless-shell' : ''}`}>
            <button className="text-button" onClick={() => setPage('hub')}>
              <ClubIcon name="arrow-right" size={16} className="icon-back" /> Back to hub
            </button>
            {page === 'breakout-solo' ? <Suspense fallback={<p role="status">Loading Breakout…</p>}><Breakout /></Suspense> : page === 'fermi-solo' ? <Suspense fallback={<p role="status">Loading Fermi…</p>}><Fermi /></Suspense> : page === 'tile-solo' ? <Suspense fallback={<p role="status">Loading Block Blast…</p>}><TileFit /></Suspense> : page === 'hunt-solo' ? <Suspense fallback={<p role="status">Loading Word Hunt…</p>}><WordHunt /></Suspense> : page === 'coin-solo' ? <CoinSolo /> : page === 'air-solo' ? <AirSolo /> : page === 'traffic-solo' ? <TrafficSolo /> : page === 'songless' ? (
              <SonglessSolo />
            ) : page === 'rhythm-plus' ? (
              <RhythmPlus />
            ) : page === 'snake' ? (
              <Snake />
            ) : page === 'mines' ? (
              <Minesweeper />
            ) : (
              <>
                <h1>A Dark Room</h1>
                <p>
                  Full locally hosted game by doublespeak games and contributors. Progress saves
                  on this device. <a href="/games/adarkroom/LICENSE.md">MPL-2.0 license</a> ·{' '}
                  <a href="/games/adarkroom/README.md">Source information</a>
                </p>
                {darkRoomEntered ? (
                  <iframe
                    data-club-game
                    onLoad={(e) =>
                      e.currentTarget.contentWindow.postMessage(
                        {
                          type: 'afterhours-theme',
                          theme: document.documentElement.dataset.theme,
                        },
                        location.origin,
                      )
                    }
                    title="A Dark Room game"
                    src="/games/adarkroom/index.html?lang=en"
                    className="embedded-game"
                  />
                ) : (
                  <button className="primary" type="button" onClick={enterDarkRoom}>
                    Enter A Dark Room
                  </button>
                )}
              </>
            )}
          </section>
        ) : page === 'puzzle' ? (
          <DailyPuzzle onBack={() => setPage('hub')} />
        ) : room && page === 'room' ? (
          <>
            <div className="room-heading">
              <div>
                <button className="text-button" onClick={leave}>
                  <ClubIcon name="arrow-right" size={16} className="icon-back" /> Leave room
                </button>
                <div className="eyebrow">{room.type === 'cards' && room.cardOptions.mode === 'practice' ? 'Solo practice' : `Multiplayer · ${roomTypes[room.type].category}`}</div>
                <h1>{names[room.type]}</h1>
                <p>
                  {connected
                    ? room.type === 'cards' && room.cardOptions.mode === 'practice' ? 'Your private hand workshop.' : 'Your room is ready for friends.'
                    : 'Connection lost. Reconnecting…'}
                </p>
              </div>
              {!(room.type === 'cards' && room.cardOptions.mode === 'practice') && <div className="room-code">
                <span>Room code</span>
                <strong>{room.code}</strong>
                <small>Share this code with friends</small>
                <button onClick={copyInvite}>{copied ? 'Copied' : 'Copy invite link'}</button>
              </div>}
            </div>
            <div className="room-layout">
              <section className="panel game-panel">
                {room.type === 'breakout' ? <Suspense fallback={<p role="status">Loading Breakout…</p>}><Breakout room={room} action={action} connected={connected} /></Suspense> : room.type === 'fermi' ? <Suspense fallback={<p role="status">Loading Fermi…</p>}><Fermi room={room} action={action} connected={connected} /></Suspense> : room.type === 'tile-fit' ? <Suspense fallback={<p role="status">Loading Block Blast…</p>}><TileFit room={room} action={action} connected={connected} /></Suspense> : room.type === 'word-hunt' ? <Suspense fallback={<p role="status">Loading Word Hunt…</p>}><WordHunt room={room} action={action} connected={connected} /></Suspense> : room.type === 'coin-maze' ? (
                  room.phase === 'lobby' ? <CoinLobby room={room} action={action} connected={connected} /> : <CoinLive room={room} action={action} connected={connected} />
                ) : room.type === 'air-hockey' ? (
                  room.phase === 'lobby' ? <AirLobby room={room} action={action} connected={connected} /> : <AirLive room={room} action={action} connected={connected} />
                ) : room.type === 'traffic' ? (
                  room.phase === 'lobby' ? <TrafficLobby room={room} action={action} connected={connected} /> : <TrafficLive room={room} action={action} connected={connected} />
                ) : room.type === 'bandle-multiplayer' && room.phase === 'lobby' ? (
                  <BandleLobby room={room} action={action} connected={connected} />
                ) : room.phase === 'lobby' && room.type === 'cards' ? (
                  <CardLobby room={room} action={action} connected={connected} />
                ) : room.phase === 'lobby' ? (
                  <>
                    <div className="section-title">
                      <div>
                        <div className="eyebrow">The waiting room</div>
                        <h2>Get everyone in</h2>
                      </div>
                      <span className="pill">
                        {room.players.length} / {roomTypes[room.type].max} players
                      </span>
                    </div>
                    <p>
                      {roomTypes[room.type].description} Requires {roomTypes[room.type].min}–
                      {roomTypes[room.type].max} players. Share the invite, then start when
                      everyone is ready.
                    </p>
                    {['sketch', 'telephone'].includes(room.type) && (
                      <fieldset className="lobby-settings" disabled={!host || !connected}>
                        <legend>Room settings</legend>
                        {room.type === 'sketch' && (
                          <label>
                            Rounds{' '}
                            <select
                              value={room.settings.rounds}
                              onChange={(e) =>
                                action({
                                  type: 'settings',
                                  settings: {
                                    ...room.settings,
                                    rounds: Number(e.target.value),
                                  },
                                })
                              }
                            >
                              {[1, 2, 3, 4, 5].map((n) => (
                                <option key={n}>{n}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label>
                          Seconds per {room.type === 'telephone' ? 'step' : 'drawing'}{' '}
                          <select
                            value={room.settings.seconds}
                            onChange={(e) =>
                              action({
                                type: 'settings',
                                settings: {
                                  ...room.settings,
                                  seconds: Number(e.target.value),
                                },
                              })
                            }
                          >
                            {[15, 30, 60, 90, 120, 180].map((n) => (
                              <option key={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                      </fieldset>
                    )}
                    <button
                      className="primary wide"
                      disabled={!host || !connected}
                      onClick={() => action({ type: 'start' })}
                    >
                      {host ? <>Start game <ClubIcon name="arrow-right" size={16} /></> : 'Waiting for the host'}
                    </button>
                    <p className="hint">{`Requires at least ${roomTypes[room.type].min} players.`}</p>
                  </>
                ) : room.type === 'songless-multiplayer' ? (
                  <SonglessLive room={room} action={action} connected={connected} />
                ) : room.type === 'bandle-multiplayer' ? (
                  <BandleLive room={room} action={action} connected={connected} />
                ) : ['sketch', 'telephone'].includes(room.type) ? (
                  <DrawingGame
                    key={`${room.code}-${room.game.step ?? room.game.turn}-${room.phase === 'lobby'}`}
                    room={room}
                    action={action}
                    connected={connected}
                  />
                ) : room.type === 'cards' ? (
                  <CardGame
                    key={room.game.roundId}
                    room={room}
                    action={action}
                    connected={connected}
                  />
                ) : (
                  <>
                    <div className="section-title">
                      <div>
                        <div className="eyebrow">Live strategy</div>
                        <h2>
                          {room.phase === 'finished'
            ? `${playerName(room.game.winner)} wins`
            : 'Claim the frontier'}
                        </h2>
                      </div>
                      <span className="pill">1 second ticks</span>
                    </div>
                    <p>
                      Select one of your territories, choose an adjacent tile, and send troops.
                      Territories generate one troop per second, up to 100. Defeat every other
                      player to win.
                    </p>
                    <div className="territory-grid">
                      {room.game.territories.map((tile) => {
                        const owner = room.players.find((player) => player.id === tile.owner)
                        return (
                          <button
                            key={tile.id}
                            className={`territory ${selected === tile.id ? 'selected' : ''}`}
                            style={{
                              '--territory-color': owner?.color || '#64748b',
                            }}
                            disabled={room.phase !== 'playing'}
                            onClick={() => {
                              if (selected === null) {
                                if (tile.owner === room.me) setSelected(tile.id)
                                return
                              }
                              if (selected === tile.id) {
                                setSelected(null)
                                return
                              }
                              action({
                                type: 'move',
                                from: selected,
                                to: tile.id,
                                troops: Number(troops),
                              })
                              setSelected(null)
                            }}
                            aria-label={`Territory ${tile.id + 1}, ${owner?.name || 'neutral'}, ${tile.troops} troops`}
                          >
                            <strong>{tile.troops}</strong>
                            <small>{owner?.name || 'Neutral'}</small>
                          </button>
                        )
                      })}
                    </div>
                    <label className="troop-control">
                      Troops to send{' '}
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={troops}
                        onChange={(event) => setTroops(event.target.value)}
                      />
                    </label>
                    <p className="hint">
                      {selected === null
                        ? 'Select your territory to begin.'
                        : 'Now select an adjacent destination.'}
                    </p>
                  </>
                )}
                {host && room.phase !== 'lobby' && room.type !== 'songless-multiplayer' && (
                  <button
                    className="text-button return-lobby"
                    onClick={() => {
                      action({ type: 'lobby' })
                      setSelected(null)
                    }}
                  >
                    End game and return to lobby
                  </button>
                )}
              </section>
              <aside className="panel players-panel">
                <div className="eyebrow">The crew</div>
                <h2>
                  Players <span>{room.players.length}</span>
                </h2>
                <div className="players">
                  {room.players.map((player) => (
                    <div className="player" key={player.id}>
                      <div className="avatar" style={{ background: player.color }}>
                        {player.name[0].toUpperCase()}
                      </div>
                      <div className="player-info">
                        <strong>
                          {player.name} {player.id === room.me && '(you)'}
                        </strong>
                        <small>
                          {player.id === room.hostId ? 'Host · ' : ''}
                          {player.bot
                            ? 'Computer player'
                            : player.connected
                              ? 'Connected'
                              : 'Reconnecting…'}
                        </small>
                      </div>
                      {room.type !== 'strategy' && (
                        <b>
                          <AnimatedNumber value={player.score} />
                        </b>
                      )}
                    </div>
                  ))}
                </div>
                <RoomChat room={room} action={action} connected={connected} />
                <LobbyVisibilitySetting
                  room={room}
                  host={host}
                  connected={connected}
                  action={action}
                />
                <div className="aside-note">
                  Good games are better together. Invite up to {roomTypes[room.type].max}{' '}
                  players.
                </div>
              </aside>
            </div>
          </>
        ) : (
          <>
            <section className="hero">
              <div>
                <div className="eyebrow">Your private game night</div>
                <h1>
                  Pick a game
                  <br />
                  <span>Bring your people</span>
                </h1>
                <p>
                  A private game club for big laughs, friendly rivalries, and one more round.
                </p>
              </div>
              <div className="hero-art" aria-hidden="true">
                <div className="art-card art-one">
                  <ClubIcon name="club-mark" size={34} />
                  <small>
                    GOOD
                    <br />
                    TIMES
                  </small>
                </div>
                <div className="art-card art-two">
                  <ClubIcon name="smile" size={34} />
                  <small>
                    GAME
                    <br />
                    NIGHT
                  </small>
                </div>
              </div>
            </section>
            <section className="join-bar">
              <div>
                <div className="eyebrow">Join the club</div>
                <h2>Make yourself at home</h2>
              </div>
              {!isProduction && (
                <label>
                  Your nickname
                  <input
                    id="nickname"
                    maxLength="20"
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                    placeholder="What should we call you?"
                  />
                </label>
              )}
              <label>
                Have a room code?
                <div className="join-input">
                  <input
                    maxLength="6"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="Room code"
                  />
                  <button
                    disabled={pending || (isProduction && !sessionUsername)}
                    onClick={() => enter('join', { code })}
                  >
                    {pending ? 'Joining…' : <>Join <ClubIcon name="arrow-right" size={16} /></>}
                  </button>
                </div>
              </label>
            </section>
            <div className="club-room-overview">
              <section className="public-lobbies" aria-labelledby="public-lobbies-title">
                <div className="public-lobbies-head">
                  <div>
                    <div className="eyebrow">Open seats</div>
                    <h2 id="public-lobbies-title">Open rooms</h2>
                  </div>
                  <p>Public rooms for signed-in club members</p>
                </div>
                {!publicRoomsLoaded ? (
                  <p className="lobby-directory-status" role="status">
                    Looking for open rooms…
                  </p>
                ) : publicRooms.length ? (
                  <div className="lobby-directory">
                    {publicRooms.map((publicRoom) => {
                      const game = roomTypes[publicRoom.type]
                      return (
                        <article className="public-room-card" key={publicRoom.code}>
                          <div className="public-room-icon" aria-hidden="true">
                            <ClubIcon name={game.id} size={20} />
                          </div>
                          <div className="public-room-copy">
                            <span>
                              {publicRoom.phase === 'lobby' ? 'Waiting for players' : 'Live game'}
                            </span>
                            <h3>{game.name}</h3>
                            <p>
                              Hosted by {publicRoom.host}
                              {publicRoom.mode
                                ? ` · ${publicRoom.mode === 'cooperative' ? 'Co-op' : 'Competitive'}`
                                : ''}
                            </p>
                          </div>
                          <div className="public-room-seats">
                            <strong>
                              {publicRoom.players}/{publicRoom.maxPlayers}
                            </strong>
                            <small>players</small>
                          </div>
                          <button
                            className="primary"
                            disabled={
                              pending ||
                              publicRoom.players >= publicRoom.maxPlayers ||
                              (isProduction && !sessionUsername)
                            }
                            onClick={() => enter('join', { code: publicRoom.code })}
                          >
                            {publicRoom.players >= publicRoom.maxPlayers ? (
                              'Room full'
                            ) : (
                              <>
                                Join lobby <ClubIcon name="arrow-right" size={16} />
                              </>
                            )}
                          </button>
                        </article>
                      )
                    })}
                  </div>
                ) : (
                  <div className="lobby-directory-empty">
                    <ClubIcon name="door-open" size={20} />
                    <p>
                      No public rooms yet. Create a room and make it public so friends can join.
                    </p>
                  </div>
                )}
              </section>
              <OnlineMembers users={onlineUsers} status={presenceStatus} />
            </div>
            <section className="catalog">
              <div className="catalog-head">
                <div>
                  <div className="eyebrow">Pick a game</div>
                  <h2>
                    The game shelf
                  </h2>
                </div>
                <p>Choose a game for tonight</p>
              </div>
              <div className="shelf-tools">
                <label>
                  Search games
                  <input
                    aria-label="Search games"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search"
                  />
                </label>
                <div className="filter-tabs" aria-label="Filter games">
                  {['All', 'Multiplayer', 'Solo'].map((c) => (
                    <button
                      key={c}
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <p role="status">{connectionStatus}</p>
              </div>
              <div className="game-grid expanded-shelf">
                {[...multiplayer.map((g) => ({ ...g, multi: true })), openFrontGame, ...solo]
                  .filter(
                    (g) =>
                      (category === 'All' ||
                        (category === 'Multiplayer' ? !!g.multi : !g.multi || g.solo)) &&
                      `${g.name} ${g.description} ${g.reference || ''}`
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                  )
                  .map((game) => (
                    <article
                      className={`game-card ${game.category === 'Drawing' ? 'blue' : game.multi ? 'purple' : 'orange'}`}
                      key={game.id}
                    >
                      <div className="game-icon" aria-hidden="true"><ClubIcon name={game.id} size={20} /></div>
                      <span className="game-label">
                        {game.category} ·{' '}
                        {game.id === 'openfront' ? 'Solo + multiplayer · separate app' : game.multi ? `${game.min}–${game.max} players` : 'Solo'}
                      </span>
                      <h3>{game.name}</h3>
                      <p>{game.description}</p>
                      {game.reference && (
                        <small className="reference-label">
                          {game.reference === 'Original territory game'
                            ? 'Original territory game'
                            : `Based on ${game.reference} rules · original code`}
                        </small>
                      )}
                      {game.id === 'openfront' ? <>
                        <small className="reference-label">OpenFrontIO fork · AGPL-3.0 · separate from Frontier</small>
                        <a
                          className="game-link"
                          href={openFrontUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            void reportPlayStart({
                              gameId: 'openfront',
                              eventId: createPlayEventId(),
                            })
                          }
                        >
                          {import.meta.env.VITE_OPENFRONT_URL ? 'Play OpenFront fork' : 'Open official OpenFront'} <ClubIcon name="arrow-up-right" size={16} />
                        </a>
                      </> : <button
                        disabled={pending && game.multi}
                        onClick={() => {
                          if (game.id === 'songless-multiplayer') setPage('songless-setup')
                          else if (game.id === 'bandle-multiplayer') setPage('bandle-setup')
                          else if (game.multi) enter('create', { type: game.id })
                          else {
                            setError('')
                            if (game.id === 'adarkroom') {
                              setDarkRoomEntered(false)
                              darkRoomEntryReported.current = false
                            }
                            setPage(game.id)
                          }
                        }}
                      >
                        {game.multi ? 'Create room' : 'Play game'} <ClubIcon name={game.multi ? 'arrow-up-right' : 'arrow-right'} size={16} />
                      </button>}
                    </article>
                  ))}
              </div>
              <p className="shelf-note">
                Pick a game, bring your people, and make a night of it.
              </p>
            </section>
          </>
        )}
      </main>
      <footer>
        <span><ClubIcon name="club-mark" size={16} /> Afterhours Game Club</span>
        <span>Made for playing, not scrolling</span>
      </footer>
    </div>
  )
}

export default App
