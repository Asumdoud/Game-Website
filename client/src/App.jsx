import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { multiplayer, solo, roomTypes } from '../../shared/catalog.mjs'
import { ClubControls } from './club/ClubContext'
import { useGameAudioFocus } from './club/club-state'
import DrawingGame from './games/DrawingGame'
import RhythmPlus from './games/RhythmPlus'
import CardGame, { CardLobby } from './games/CardGame'
import TrafficSolo, { TrafficLobby, TrafficLive } from './games/TrafficJam'
import AirSolo, { AirLobby, AirLive } from './games/AirHockey'
import CoinSolo, { CoinLobby, CoinLive } from './games/CoinMaze'
import AnimatedNumber from './club/AnimatedNumber'
import SonglessSolo, { SonglessLive, SonglessRoomSetup } from './games/Songless'
import { Snake, Minesweeper } from './games/SoloClassics'

const TileFit = lazy(() => import('./games/TileFit'))
const WordHunt = lazy(() => import('./games/WordHunt'))

const serverUrl =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? location.origin : 'http://localhost:3001')
const openFrontUrl = import.meta.env.VITE_OPENFRONT_URL || 'https://openfront.io'
const openFrontGame = {
  id: 'openfront', name: 'OpenFront', multi: true, solo: true,
  category: 'Strategy', icon: '⚑',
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
  const [guesses, setGuesses] = useState(() => {
    try {
      return (() => {
        const saved = JSON.parse(readStorage(localStorage, `daily-${day}`))
        return Array.isArray(saved)
          ? saved.filter((w) => typeof w === 'string' && /^[A-Z]{5}$/.test(w)).slice(0, 6)
          : []
      })()
    } catch {
      return []
    }
  })
  const [guess, setGuess] = useState('')
  const finished = guesses.includes(answer) || guesses.length >= 6
  function submit(event) {
    event.preventDefault()
    if (!/^[A-Z]{5}$/.test(guess) || finished) return
    const next = [...guesses, guess]
    setGuesses(next)
    writeStorage(localStorage, `daily-${day}`, JSON.stringify(next))
    setGuess('')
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
        ← Back to hub
      </button>
      <div className="eyebrow">SOLO · DAILY PUZZLE</div>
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
          {guesses.includes(answer) ? 'Nicely done!' : `Today’s word was ${answer}.`} Come back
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
            placeholder="YOUR GUESS"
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
          <span aria-hidden="true">#</span> room-chat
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
            <span aria-hidden="true">#</span>
            <strong>Welcome to #room-chat</strong>
            <p>This is the start of your private lobby conversation.</p>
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
          aria-label={`Message room-chat`}
          maxLength="240"
          placeholder="Message #room-chat"
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={!connected}
        />
        <button disabled={!connected || !text.trim()} aria-label="Send message">
          ↑
        </button>
      </form>
    </section>
  )
}

function App() {
  const [nickname, setNickname] = useState(() => readStorage(localStorage, 'nickname') || '')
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
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(false)
  const [selected, setSelected] = useState(null)
  const [troops, setTroops] = useState(1)
  const [publicRooms, setPublicRooms] = useState([])
  const [publicRoomsLoaded, setPublicRoomsLoaded] = useState(false)
  const socketRef = useRef(null)
  useGameAudioFocus(room && page === 'room' ? room.type : page)

  function socket() {
    if (socketRef.current) return socketRef.current
    const connection = io(serverUrl, { autoConnect: false })
    socketRef.current = connection
    connection.on('connect', () => {
      setConnected(true)
      setConnectionStatus('Connected')
      const saved = readStorage(sessionStorage, 'room')
      if (saved) {
        try {
          connection.emit('join', JSON.parse(saved), (result) => {
            if (result.error) {
              writeStorage(sessionStorage, 'room', null)
              setRoom(null)
              setError(result.error)
            }
          })
        } catch {
          writeStorage(sessionStorage, 'room', null)
        }
      }
    })
    connection.on('state', (state) => {
      setRoom(state)
      setPage('room')
    })
    connection.on('disconnect', () => {
      setConnected(false)
      setConnectionStatus('Reconnecting…')
    })
    connection.on('connect_error', () => {
      setConnectionStatus('Server unavailable')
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
    if (!nickname.trim()) {
      setError('Enter a nickname first.')
      document.getElementById('nickname')?.focus()
      return
    }
    if (event === 'join' && !/^[A-F0-9]{6}$/.test(data.code || '')) {
      setError('Enter the six-character room code.')
      return
    }
    writeStorage(localStorage, 'nickname', nickname.trim())
    setPending(true)
    setConnectionStatus('Connecting…')
    const connection = socket()
    connection
      .timeout(8000)
      .emit(event, { ...data, name: nickname.trim() }, (timeout, result) => {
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
          <span className="brand-icon">✳</span> AFTERHOURS{' '}
          <span className="brand-sub">/ GAME CLUB</span>
        </div>
        <div className="header-actions">
          <div className="top-right">
            <span className="status-dot" /> MADE FOR YOUR PEOPLE
          </div>
          <ClubControls />
        </div>
      </header>
      <main id="main-content" key={page}>
        {error && (
          <div className="error" role="alert">
            {error}
            <button onClick={() => setError('')} aria-label="Dismiss error">
              ×
            </button>
          </div>
        )}
        {page === 'songless-setup' ? (
          <SonglessRoomSetup
            nickname={nickname}
            onNickname={setNickname}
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
        ) : ['snake', 'mines', 'adarkroom', 'rhythm-plus', 'songless', 'traffic-solo', 'air-solo', 'coin-solo', 'hunt-solo', 'tile-solo'].includes(page) ? (
          <section className={`panel solo-panel ${page === 'adarkroom' ? 'full-game' : ''}`}>
            <button className="text-button" onClick={() => setPage('hub')}>
              ← Back to hub
            </button>
            {page === 'tile-solo' ? <Suspense fallback={<p role="status">Loading Tile Fit…</p>}><TileFit /></Suspense> : page === 'hunt-solo' ? <Suspense fallback={<p role="status">Loading Word Hunt…</p>}><WordHunt /></Suspense> : page === 'coin-solo' ? <CoinSolo /> : page === 'air-solo' ? <AirSolo /> : page === 'traffic-solo' ? <TrafficSolo /> : page === 'songless' ? (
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
                  ← Leave room
                </button>
                <div className="eyebrow">{room.type === 'cards' && room.cardOptions.mode === 'practice' ? 'SOLO · PRACTICE' : `MULTIPLAYER · ${roomTypes[room.type].category.toUpperCase()}`}</div>
                <h1>{names[room.type]}</h1>
                <p>
                  {connected
                    ? room.type === 'cards' && room.cardOptions.mode === 'practice' ? 'Your private hand workshop.' : 'Your room is ready for friends.'
                    : 'Connection lost. Reconnecting…'}
                </p>
              </div>
              {!(room.type === 'cards' && room.cardOptions.mode === 'practice') && <div className="room-code">
                <span>ROOM CODE</span>
                <strong>{room.code}</strong>
                <small>Share this code with friends</small>
                <button onClick={copyInvite}>{copied ? 'Copied!' : 'Copy invite link'}</button>
              </div>}
            </div>
            <div className="room-layout">
              <section className="panel game-panel">
                {room.type === 'tile-fit' ? <Suspense fallback={<p role="status">Loading Tile Fit…</p>}><TileFit room={room} action={action} connected={connected} /></Suspense> : room.type === 'word-hunt' ? <Suspense fallback={<p role="status">Loading Word Hunt…</p>}><WordHunt room={room} action={action} connected={connected} /></Suspense> : room.type === 'coin-maze' ? (
                  room.phase === 'lobby' ? <CoinLobby room={room} action={action} connected={connected} /> : <CoinLive room={room} action={action} connected={connected} />
                ) : room.type === 'air-hockey' ? (
                  room.phase === 'lobby' ? <AirLobby room={room} action={action} connected={connected} /> : <AirLive room={room} action={action} connected={connected} />
                ) : room.type === 'traffic' ? (
                  room.phase === 'lobby' ? <TrafficLobby room={room} action={action} connected={connected} /> : <TrafficLive room={room} action={action} connected={connected} />
                ) : room.phase === 'lobby' && room.type === 'cards' ? (
                  <CardLobby room={room} action={action} connected={connected} />
                ) : room.phase === 'lobby' ? (
                  <>
                    <div className="section-title">
                      <div>
                        <div className="eyebrow">THE WAITING ROOM</div>
                        <h2>Get everyone in.</h2>
                      </div>
                      <span className="pill">
                        {room.players.length} / {roomTypes[room.type].max} PLAYERS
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
                      {host ? 'Start game →' : 'Waiting for the host'}
                    </button>
                    <p className="hint">{`Requires at least ${roomTypes[room.type].min} players.`}</p>
                  </>
                ) : room.type === 'songless-multiplayer' ? (
                  <SonglessLive room={room} action={action} connected={connected} />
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
                        <div className="eyebrow">LIVE STRATEGY</div>
                        <h2>
                          {room.phase === 'finished'
                            ? `${playerName(room.game.winner)} wins!`
                            : 'Claim the frontier.'}
                        </h2>
                      </div>
                      <span className="pill">1 SECOND TICKS</span>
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
                <div className="eyebrow">THE CREW</div>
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
                <div className="aside-note">
                  {(room.phase === 'lobby' || room.type === 'songless-multiplayer') &&
                    !(room.type === 'cards' && room.cardOptions.mode === 'practice') && (
                    <button
                      className={`public-lobby-switch ${room.listed ? 'is-public' : ''}`}
                      type="button"
                      role="switch"
                      aria-checked={room.listed}
                      disabled={!host || !connected}
                      onClick={() => action({ type: 'visibility', listed: !room.listed })}
                    >
                      <span aria-hidden="true"><i /></span>
                      <span>
                        <strong>{room.listed ? 'Public lobby' : 'Private lobby'}</strong>
                        <small>
                          {room.listed
                            ? 'Visible on the home page'
                            : host
                              ? 'Show this room on the home page'
                              : 'Only the host can change visibility'}
                        </small>
                      </span>
                    </button>
                    )}
                </div>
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
                <div className="eyebrow">
                  <span className="status-dot" /> YOUR PRIVATE GAME NIGHT
                </div>
                <h1>
                  Good times.
                  <br />
                  <span>Great company.</span>
                </h1>
                <p>
                  A little corner of the internet for big laughs, friendly rivalries, and one
                  more round.
                </p>
                <div className="hero-tags">
                  <span>✳ &nbsp; PLAY TOGETHER</span>
                  <span>◷ &nbsp; STAY A WHILE</span>
                </div>
              </div>
              <div className="hero-art" aria-hidden="true">
                <div className="art-card art-one">
                  ✳
                  <small>
                    GOOD
                    <br />
                    TIMES
                  </small>
                </div>
                <div className="art-card art-two">
                  ☺
                  <small>
                    GAME
                    <br />
                    NIGHT
                  </small>
                </div>
                <div className="art-spark">✦</div>
              </div>
            </section>
            <section className="join-bar">
              <div>
                <div className="eyebrow">FIRST THINGS FIRST</div>
                <h2>Make yourself at home.</h2>
              </div>
              <label>
                YOUR NICKNAME
                <input
                  id="nickname"
                  maxLength="20"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="What should we call you?"
                />
              </label>
              <label>
                HAVE A ROOM CODE?
                <div className="join-input">
                  <input
                    maxLength="6"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="ENTER CODE"
                  />
                  <button disabled={pending} onClick={() => enter('join', { code })}>
                    {pending ? 'Joining…' : 'Join →'}
                  </button>
                </div>
              </label>
            </section>
            <section className="public-lobbies" aria-labelledby="public-lobbies-title">
              <div className="public-lobbies-head">
                <div>
                  <div className="eyebrow">OPEN SEATS</div>
                  <h2 id="public-lobbies-title">Lobbies happening now<span>.</span></h2>
                </div>
                <p>Public to signed-in club members</p>
              </div>
              {!publicRoomsLoaded ? (
                <p className="lobby-directory-status" role="status">Looking for open rooms…</p>
              ) : publicRooms.length ? (
                <div className="lobby-directory">
                  {publicRooms.map((publicRoom) => {
                    const game = roomTypes[publicRoom.type]
                    return (
                      <article className="public-room-card" key={publicRoom.code}>
                        <div className="public-room-icon" aria-hidden="true">{game.icon}</div>
                        <div className="public-room-copy">
                          <span>{publicRoom.phase === 'lobby' ? 'WAITING FOR PLAYERS' : 'LIVE GAME'}</span>
                          <h3>{game.name}</h3>
                          <p>
                            Hosted by {publicRoom.host}
                            {publicRoom.mode ? ` · ${publicRoom.mode === 'cooperative' ? 'Co-op' : 'Competitive'}` : ''}
                          </p>
                        </div>
                        <div className="public-room-seats">
                          <strong>{publicRoom.players}/{publicRoom.maxPlayers}</strong>
                          <small>players</small>
                        </div>
                        <button
                          className="primary"
                          disabled={pending || publicRoom.players >= publicRoom.maxPlayers}
                          onClick={() => enter('join', { code: publicRoom.code })}
                        >
                          {publicRoom.players >= publicRoom.maxPlayers ? 'Room full' : 'Join lobby →'}
                        </button>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="lobby-directory-empty">
                  <span aria-hidden="true">◎</span>
                  <p>No public rooms right now. Create one and turn on Public lobby so friends can join from here.</p>
                </div>
              )}
            </section>
            <section className="catalog">
              <div className="catalog-head">
                <div>
                  <div className="eyebrow">PICK YOUR PLAY</div>
                  <h2>
                    The game shelf<span>.</span>
                  </h2>
                </div>
                <p>Something for every kind of night.</p>
              </div>
              <div className="shelf-tools">
                <label>
                  Find your next game
                  <input
                    aria-label="Search games"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search games or references…"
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
                      <div className="game-icon" aria-hidden="true">
                        {game.icon}
                      </div>
                      <span className="game-label">
                        {game.category.toUpperCase()} ·{' '}
                        {game.id === 'openfront' ? 'SOLO + MULTIPLAYER · SEPARATE APP' : game.multi ? `${game.min}–${game.max} PLAYERS` : 'SOLO'}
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
                        <a className="game-link" href={openFrontUrl} target="_blank" rel="noopener noreferrer">
                          {import.meta.env.VITE_OPENFRONT_URL ? 'Play OpenFront fork' : 'Open official OpenFront'} <span>↗</span>
                        </a>
                      </> : <button
                        disabled={pending && game.multi}
                        onClick={() => {
                          if (game.id === 'songless-multiplayer') setPage('songless-setup')
                          else if (game.multi) enter('create', { type: game.id })
                          else {
                            setError('')
                            setPage(game.id)
                          }
                        }}
                      >
                        {game.multi ? 'Create room' : 'Play game'} <span>↗</span>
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
        <span>✳ AFTERHOURS GAME CLUB</span>
        <span>MADE FOR PLAYING, NOT SCROLLING.</span>
      </footer>
    </div>
  )
}

export default App
