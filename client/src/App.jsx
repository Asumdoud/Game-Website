import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'

const serverUrl = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001'
const openFrontUrl = import.meta.env.VITE_OPENFRONT_URL || 'https://openfront.io'
const names = { cards: 'Wild Cards' }
const words = ['APPLE', 'BEACH', 'BRAVE', 'CLOUD', 'DREAM', 'FLAME', 'GRAPE', 'HOUSE', 'LIGHT', 'MOUSE', 'OCEAN', 'PLANT', 'RIVER', 'SMILE', 'STONE', 'TIGER', 'TRAIN', 'WATER', 'WORLD', 'ZEBRA']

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
    try { return JSON.parse(localStorage.getItem(`daily-${day}`)) || [] } catch { return [] }
  })
  const [guess, setGuess] = useState('')
  const finished = guesses.includes(answer) || guesses.length >= 6
  function submit(event) {
    event.preventDefault()
    if (!/^[A-Z]{5}$/.test(guess) || finished) return
    const next = [...guesses, guess]
    setGuesses(next)
    localStorage.setItem(`daily-${day}`, JSON.stringify(next))
    setGuess('')
  }
  function tiles(word) {
    const remaining = answer.split('')
    const result = Array(5).fill('miss')
    word.split('').forEach((letter, i) => {
      if (letter === answer[i]) { result[i] = 'correct'; remaining[i] = null }
    })
    word.split('').forEach((letter, i) => {
      if (result[i] === 'correct') return
      const index = remaining.indexOf(letter)
      if (index !== -1) { result[i] = 'present'; remaining[index] = null }
    })
    return result
  }
  return <section className="panel puzzle">
    <button className="text-button" onClick={onBack}>← Back to hub</button>
    <div className="eyebrow">SOLO · DAILY PUZZLE</div>
    <h2>Daily Five</h2>
    <p>Find today’s five-letter word in six tries. A new puzzle arrives at midnight UTC.</p>
    <div className="puzzle-grid" aria-label="Your guesses">
      {Array.from({ length: 6 }, (_, row) => {
        const word = guesses[row] || ''
        const states = word ? tiles(word) : []
        return <div className="tile-row" key={row}>{Array.from({ length: 5 }, (_, i) =>
          <div className={`tile ${states[i] || ''}`} key={i}>{word[i] || ''}</div>)}</div>
      })}
    </div>
    {finished ? <p className="notice">{guesses.includes(answer) ? 'Nicely done!' : `Today’s word was ${answer}.`} Come back tomorrow.</p> :
      <form className="guess-form" onSubmit={submit}>
        <input aria-label="Five letter guess" maxLength="5" value={guess} onChange={event => setGuess(event.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} placeholder="YOUR GUESS" />
        <button className="primary" disabled={guess.length !== 5}>Guess</button>
      </form>}
    <p className="hint"><span className="dot correct" /> Right spot <span className="dot present" /> In the word <span className="dot miss" /> Not in the word</p>
  </section>
}

function App() {
  const [nickname, setNickname] = useState(() => localStorage.getItem('nickname') || '')
  const [code, setCode] = useState('')
  const [room, setRoom] = useState(null)
  const [page, setPage] = useState('hub')
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(false)
  const socketRef = useRef(null)

  function socket() {
    if (socketRef.current) return socketRef.current
    const connection = io(serverUrl, { autoConnect: false })
    socketRef.current = connection
    connection.on('connect', () => {
      setConnected(true)
      const saved = sessionStorage.getItem('room')
      if (saved) {
        try {
          connection.emit('join', JSON.parse(saved), result => {
            if (result.error) { sessionStorage.removeItem('room'); setRoom(null); setError(result.error) }
          })
        } catch { sessionStorage.removeItem('room') }
      }
    })
    connection.on('state', state => { setRoom(state); setPage('room') })
    connection.on('disconnect', () => setConnected(false))
    connection.on('connect_error', () => setError('Cannot reach the game server. Check your connection and server URL.'))
    connection.on('replaced', () => {
      sessionStorage.removeItem('room')
      setRoom(null)
      setPage('hub')
      setError('This session was opened in another connection.')
      connection.disconnect()
    })
    connection.connect()
    return connection
  }
  useEffect(() => {
    if (sessionStorage.getItem('room')) socket()
    return () => { socketRef.current?.disconnect(); socketRef.current = null }
  }, [])

  function enter(event, data) {
    setError('')
    if (!nickname.trim()) { setError('Enter a nickname first.'); return }
    localStorage.setItem('nickname', nickname.trim())
    socket().emit(event, { ...data, name: nickname.trim() }, result => {
      if (result.error) setError(result.error)
      else sessionStorage.setItem('room', JSON.stringify({ code: result.code, token: result.token }))
    })
  }
  function action(data) {
    setError('')
    socketRef.current?.emit('action', data, result => { if (result.error) setError(result.error) })
  }
  function leave() {
    socketRef.current?.emit('leave')
    sessionStorage.removeItem('room')
    socketRef.current?.disconnect()
    socketRef.current = null
    setRoom(null)
    setPage('hub')
    setError('')
  }
  const playerName = id => room?.players.find(player => player.id === id)?.name || 'Unknown'
  const host = room?.hostId === room?.me

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-icon">✳</span> AFTERHOURS <span className="brand-sub">/ GAME CLUB</span></div><div className="top-right"><span className="status-dot" /> MADE FOR YOUR PEOPLE</div></header>
    <main>
      {error && <div className="error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
      {page === 'puzzle' ? <DailyPuzzle onBack={() => setPage('hub')} /> : room && page === 'room' ? <>
        <div className="room-heading">
          <div><button className="text-button" onClick={leave}>← Leave room</button><div className="eyebrow">MULTIPLAYER · PARTY</div><h1>{names[room.type]}</h1><p>{connected ? 'Your room is ready for friends.' : 'Connection lost. Reconnecting…'}</p></div>
          <div className="room-code"><span>ROOM CODE</span><strong>{room.code}</strong><small>Share this code with friends</small></div>
        </div>
        <div className="room-layout">
          <section className="panel game-panel">
            {room.phase === 'lobby' ? <>
              <div className="section-title"><div><div className="eyebrow">THE WAITING ROOM</div><h2>Get everyone in.</h2></div><span className="pill">{room.players.length} / 10 PLAYERS</span></div>
              <p>Share the room code, then start when your crew is ready.</p>
              {room.type === 'cards' && <div className="pack-list"><h3>Card packs</h3><p>Choose the decks for this session. At least one pack is required.</p>
                {room.packs.map(pack => <label className="pack" key={pack.id}><span><strong>{pack.name}</strong><small>Original community-friendly cards</small></span><input type="checkbox" checked={room.enabled.includes(pack.id)} disabled={!host} onChange={() => action({ type: 'packs', enabled: room.enabled.includes(pack.id) ? room.enabled.filter(id => id !== pack.id) : [...room.enabled, pack.id] })} /></label>)}
              </div>}
              <button className="primary wide" disabled={!host || !connected} onClick={() => action({ type: 'start' })}>{host ? 'Start game →' : 'Waiting for the host'}</button>
              <p className="hint">{room.type === 'cards' ? 'Requires at least 3 players.' : 'Requires at least 2 players.'}</p>
            </> : <>
              <div className="section-title"><div><div className="eyebrow">CARD CZAR · {playerName(room.game.czarId).toUpperCase()}</div><h2>{room.phase === 'result' ? 'Round complete' : room.phase === 'judge' ? 'Time to judge' : 'Make it memorable.'}</h2></div><span className="pill">{room.game.submittedCount} / {room.players.length - 1} SUBMITTED</span></div>
              <div className="prompt-card"><span>THE PROMPT ✳</span><strong>{room.game.prompt}</strong></div>
              {room.phase === 'submit' && (room.me === room.game.czarId ? <p className="notice">You’re the Card Czar. Wait for everyone to submit.</p> : room.game.submitted ? <p className="notice">Your card is in. Waiting for the others…</p> : <><h3>Pick a card from your hand</h3><div className="cards-grid">{room.game.hand.map(card => <button className="answer-card" key={card.id} onClick={() => action({ type: 'submit', cardId: card.id })}>{card.text}<span>✳</span></button>)}</div></>)}
              {room.phase === 'judge' && <><h3>{room.me === room.game.czarId ? 'Choose your favorite' : 'The Card Czar is choosing…'}</h3><div className="cards-grid">{room.game.submissions.map(card => <button className="answer-card" key={card.id} disabled={room.me !== room.game.czarId} onClick={() => action({ type: 'judge', submissionId: card.id })}>{card.text}<span>✳</span></button>)}</div></>}
              {room.phase === 'result' && <><p className="notice">{room.game.winner ? `${playerName(room.game.winner.playerId)} wins with “${room.game.winner.text}”` : 'The winning player left the room.'}</p>{host && <button className="primary" onClick={() => action({ type: 'next' })}>Next round →</button>}</>}
            </>}
            {host && room.phase !== 'lobby' && <button className="text-button return-lobby" onClick={() => action({ type: 'lobby' })}>End game and return to lobby</button>}
          </section>
          <aside className="panel players-panel"><div className="eyebrow">THE CREW</div><h2>Players <span>{room.players.length}</span></h2><div className="players">{room.players.map(player => <div className="player" key={player.id}><div className="avatar" style={{ background: player.color }}>{player.name[0].toUpperCase()}</div><div className="player-info"><strong>{player.name} {player.id === room.me && '(you)'}</strong><small>{player.id === room.hostId ? 'Host · ' : ''}{player.connected ? 'Connected' : 'Reconnecting…'}</small></div><b>{player.score}</b></div>)}</div><div className="aside-note">Good games are better together. Invite up to 10 players.</div></aside>
        </div>
      </> : <>
        <section className="hero"><div><div className="eyebrow"><span className="status-dot" /> YOUR PRIVATE GAME NIGHT</div><h1>Good times.<br /><span>Great company.</span></h1><p>A little corner of the internet for big laughs, friendly rivalries, and one more round.</p><div className="hero-tags"><span>✳ &nbsp; PLAY TOGETHER</span><span>◷ &nbsp; STAY A WHILE</span></div></div><div className="hero-art" aria-hidden="true"><div className="art-card art-one">✳<small>GOOD<br />TIMES</small></div><div className="art-card art-two">☺<small>GAME<br />NIGHT</small></div><div className="art-spark">✦</div></div></section>
        <section className="join-bar"><div><div className="eyebrow">FIRST THINGS FIRST</div><h2>Make yourself at home.</h2></div><label>YOUR NICKNAME<input maxLength="20" value={nickname} onChange={event => setNickname(event.target.value)} placeholder="What should we call you?" /></label><label>HAVE A ROOM CODE?<div className="join-input"><input maxLength="6" value={code} onChange={event => setCode(event.target.value.toUpperCase())} placeholder="ENTER CODE" /><button onClick={() => enter('join', { code })}>Join →</button></div></label></section>
        <section className="catalog"><div className="catalog-head"><div><div className="eyebrow">PICK YOUR PLAY</div><h2>The game shelf<span>.</span></h2></div><p>Something for every kind of night.</p></div>
          <div className="category"><span>MULTIPLAYER</span><small>BETTER TOGETHER</small></div>
          <div className="game-grid"><article className="game-card purple"><div className="game-icon">✳</div><span className="game-label">PARTY GAME · 3–10 PLAYERS</span><h3>Wild Cards</h3><p>Ridiculous prompts, unexpected answers, and a judge with questionable taste.</p><button onClick={() => enter('create', { type: 'cards' })}>Create room <span>↗</span></button></article>
            <article className="game-card blue"><div className="game-icon">⚑</div><span className="game-label">OPENFRONT FORK · REAL-TIME STRATEGY</span><h3>Frontier</h3><p>Expand across the map, build your nation, and outplay your rivals. Forked from OpenFrontIO.</p><a className="game-link" href={openFrontUrl} target="_blank" rel="noopener noreferrer">Play OpenFront <span>↗</span></a></article></div>
          <div className="category"><span>SOLO PLAY</span><small>A LITTLE ME TIME</small></div>
          <div className="game-grid"><article className="game-card orange"><div className="game-icon">▦</div><span className="game-label">DAILY PUZZLE · SINGLE PLAYER</span><h3>Daily Five</h3><p>One word, six guesses. A fresh little challenge every day.</p><button onClick={() => { setError(''); setPage('puzzle') }}>Play today’s puzzle <span>↗</span></button></article><article className="coming-card"><div>✦</div><h3>More good things ahead.</h3><p>This shelf has room to grow. Stay tuned for more games.</p></article></div>
        </section>
      </>}
    </main><footer><span>✳ AFTERHOURS GAME CLUB</span><span>MADE FOR PLAYING, NOT SCROLLING.</span></footer>
  </div>
}

export default App
