import AnimatedNumber from '../club/AnimatedNumber'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createPlayEventId, reportPlayStart } from '../play-counts.mjs'
import './songless-ui.css'
import {
  clampSonglessUnlockTarget,
  shouldAutoplaySonglessTransition,
  songlessPlayIntent,
  songlessPositionToSeconds,
} from './songless-scrub.mjs'
import {
  DEFAULT_SONG_OPTIONS,
  STAGES,
  clipPoints,
  createSoloRun,
  filterSongs,
  rankSongMatches,
  restoreSoloRun,
  soloAction,
  soloScore,
} from '../../../shared/songless-rules.mjs'
const server =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? location.origin : 'http://localhost:3001')
const storageKey = 'afterhours-songless-v1'
function saved(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}
function matchingTrackCount(tracks, options) {
  if (!tracks.length) return null
  try {
    return filterSongs(tracks, options).length
  } catch {
    return null
  }
}
function useCatalog() {
  const [tracks, setTracks] = useState([]),
    [error, setError] = useState('')
  useEffect(() => {
    let live = true
    fetch(server + '/api/songless/catalog', { credentials: 'include' })
      .then((r) => {
        if (!r.ok)
          throw Error('Cannot load club music. Check the server and your club sign-in.')
        return r.json()
      })
      .then((d) => {
        if (live) setTracks(d.tracks)
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
    return () => {
      live = false
    }
  }, [])
  return { tracks, error }
}
const GENRE_CHIPS = ['Pop', 'Hip-Hop', 'Alternative', 'Rock', 'Dance', 'R&B', 'Country']
const MIN_YEAR = 1980
const MAX_YEAR = 2026
const MAX_ARTISTS = 60
function poolWithout(tracks, value, drop) {
  try {
    return filterSongs(tracks, { ...value, ...drop })
  } catch {
    return []
  }
}
export function SongOptions({ tracks, value, onChange }) {
  const [artistQuery, setArtistQuery] = useState('')
  const normalFilters = useRef({ artists: [], hitsOnly: true })
  const genrePool = poolWithout(tracks, value, { genres: [] }),
    artistPool = poolWithout(tracks, value, { artists: [] })
  const genreCounts = new Map(),
    artistCounts = new Map()
  for (const t of genrePool) for (const g of t.genres) genreCounts.set(g, (genreCounts.get(g) || 0) + 1)
  for (const t of artistPool) artistCounts.set(t.artist, (artistCounts.get(t.artist) || 0) + 1)
  const needle = artistQuery.trim().toLowerCase()
  const ranked = [...artistCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const visible = ranked
    .filter(([name]) => !needle || name.toLowerCase().includes(needle))
    .slice(0, needle ? 60 : 40)
  const artistTotal = new Set(tracks.map((t) => t.artist)).size
  const matchingCount = matchingTrackCount(tracks, value)
  const toggle = (list, item, max = Infinity) =>
    list.includes(item) ? list.filter((v) => v !== item) : list.length < max ? [...list, item] : list
  let matchingMessage
  if (matchingCount === null)
    matchingMessage = tracks.length ? 'Check the year range.' : 'Loading the music catalog…'
  else if (matchingCount === 0) matchingMessage = 'No songs match these options.'
  else matchingMessage = `${matchingCount.toLocaleString()} songs in the pool`
  const summary = `${value.genres.length ? value.genres.join(', ') : 'All genres'} · ${
    value.hardMode ? 'Hard mode' : value.artists.length ? `${value.artists.length} artist${value.artists.length === 1 ? '' : 's'}` : 'All artists'
  }`
  return (
    <details className="sl-options" open>
      <summary>
        <span>
          <strong>Run options</strong>
          <small>{summary}</small>
        </span>
      </summary>
      <p className="sl-label">Difficulty</p>
      <div className="sl-chips">
        <button
          type="button"
          aria-pressed={value.hardMode}
          onClick={() => {
            if (!value.hardMode) {
              normalFilters.current = { artists: value.artists, hitsOnly: value.hitsOnly }
              onChange({ ...value, hardMode: true, artists: [], hitsOnly: false })
            } else onChange({ ...value, hardMode: false, ...normalFilters.current })
          }}
        >
          Hard mode
        </button>
      </div>
      {value.hardMode && (
        <p className="sl-fine">Hard mode adds artists outside the standard catalog and uses title-only answer search.</p>
      )}
      <p className="sl-label">Genre</p>
      <div className="sl-chips" role="group" aria-label="Genres">
        <button
          type="button"
          aria-pressed={!value.genres.length}
          onClick={() => onChange({ ...value, genres: [] })}
        >
          All genres
        </button>
        {GENRE_CHIPS.map((genre) => (
          <button
            type="button"
            key={genre}
            aria-pressed={value.genres.includes(genre)}
            onClick={() => onChange({ ...value, genres: toggle(value.genres, genre) })}
          >
            {genre} <small>{genreCounts.get(genre) || 0}</small>
          </button>
        ))}
      </div>
      {!value.hardMode && (
        <>
          <p className="sl-label">Artists</p>
          <input
            className="sl-artist-search"
            aria-label="Search artists"
            placeholder={`Search ${artistTotal.toLocaleString()} artists`}
            value={artistQuery}
            onChange={(e) => setArtistQuery(e.target.value)}
          />
          <div className="sl-chips">
            <button
              type="button"
              aria-pressed={!value.artists.length}
              onClick={() => onChange({ ...value, artists: [] })}
            >
              All artists
            </button>
          </div>
          <ul className="sl-artists" aria-label="Artists">
            {visible.map(([name, count]) => (
              <li key={name}>
                <button
                  type="button"
                  aria-pressed={value.artists.includes(name)}
                  onClick={() => onChange({ ...value, artists: toggle(value.artists, name, MAX_ARTISTS) })}
                >
                  <span>{name}</span>
                  <small>{count}</small>
                </button>
              </li>
            ))}
            {!visible.length && <li className="sl-empty">No artists found.</li>}
          </ul>
        </>
      )}
      <p className="sl-label">Era</p>
      <div className="sl-era">
        <span>{value.yearFrom}</span>
        <span>{value.yearFrom === MIN_YEAR && value.yearTo === MAX_YEAR ? 'All years' : 'Selected years'}</span>
        <span>{value.yearTo}</span>
      </div>
      <div className="sl-sliders">
        <input
          aria-label="Earliest year"
          type="range"
          min={MIN_YEAR}
          max={MAX_YEAR}
          value={value.yearFrom}
          onChange={(e) =>
            onChange({ ...value, yearFrom: Math.min(Number(e.target.value), value.yearTo) })
          }
        />
        <input
          aria-label="Latest year"
          type="range"
          min={MIN_YEAR}
          max={MAX_YEAR}
          value={value.yearTo}
          onChange={(e) =>
            onChange({ ...value, yearTo: Math.max(Number(e.target.value), value.yearFrom) })
          }
        />
      </div>
      <p className="sl-label">Content</p>
      <div className="sl-chips">
        {!value.hardMode && (
          <button
            type="button"
            aria-pressed={value.hitsOnly}
            onClick={() => onChange({ ...value, hitsOnly: !value.hitsOnly })}
          >
            Hits only
          </button>
        )}
        <button
          type="button"
          aria-pressed={!value.cleanOnly}
          onClick={() => onChange({ ...value, cleanOnly: !value.cleanOnly })}
        >
          Explicit allowed
        </button>
      </div>
      <p className="sl-count" role="status">
        {value.hardMode && !tracks.some((track) => track.hardModeEligible)
          ? 'Hard mode is unavailable because its expanded catalog could not be loaded.'
          : matchingMessage}
      </p>
      <p className="sl-fine">
        {tracks.length.toLocaleString()} songs across Pop, Hip-Hop, Alternative, Rock, Dance, R&B,
        Country and Other. Previews courtesy of{' '}
        <a href="https://music.apple.com/" target="_blank" rel="noreferrer">
          Apple Music
        </a>
        . {!value.hardMode && 'Hits only keeps songs with 700M+ streams.'}
      </p>
      <button type="button" className="sl-link" onClick={() => onChange({ ...DEFAULT_SONG_OPTIONS })}>
        Reset options
      </button>
    </details>
  )
}
export function SonglessRoomSetup({
  onCreate,
  onJoin,
  onBack,
  loadRooms,
  pending,
  nickname,
  onNickname,
  fixedIdentity,
  production = false,
}) {
  const { tracks, error } = useCatalog(),
    [options, setOptions] = useState({ ...DEFAULT_SONG_OPTIONS }),
    [listed, setListed] = useState(false),
    [mode, setMode] = useState('competitive'),
    [rooms, setRooms] = useState([]),
    [message, setMessage] = useState('')
  function refresh() {
    loadRooms((result) => {
      if (result.error) setMessage(result.error)
      else {
        setRooms(result.rooms)
        setMessage(result.rooms.length ? '' : 'No listed rooms yet. Create one for the club.')
      }
    })
  }
  const count = matchingTrackCount(tracks, options)
  return (
    <section className="panel solo-panel songless-setup">
      <button className="text-button" onClick={onBack}>
        ← Back to hub
      </button>
      <div className="eyebrow">SONGLESS LIVE · 1–50 FRIENDS</div>
      <h1>The room keeps the beat.</h1>
      <p>
        Every song gives the room 20 seconds. Answers reveal and the next round starts
        automatically. Private rooms stay off the club list.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {production ? (
        <p className="fixed-room-identity" role={fixedIdentity ? undefined : 'status'}>
          {fixedIdentity ? (
            <>
              Playing as <strong>{fixedIdentity}</strong>
            </>
          ) : (
            'Checking your club identity…'
          )}
        </p>
      ) : (
        <label className="song-nickname" htmlFor="nickname">
          Your nickname
          <input
            id="nickname"
            maxLength="20"
            placeholder="What should we call you?"
            value={nickname}
            onChange={(e) => onNickname(e.target.value)}
          />
        </label>
      )}
      <SongOptions tracks={tracks} value={options} onChange={setOptions} />
      <div className="song-mode-picker" role="group" aria-label="Music room mode">
        <button aria-pressed={mode === 'competitive'} onClick={() => setMode('competitive')}>
          Competitive · race your friends
        </button>
        <button aria-pressed={mode === 'cooperative'} onClick={() => setMode('cooperative')}>
          Co-op · name it together
        </button>
      </div>
      <p>
        {mode === 'cooperative'
          ? 'Shared clip unlocks, wrong guesses and team score. Anyone can solve or skip for the whole team.'
          : 'Individual clip lengths, guesses and scores.'}
      </p>
      <label>
        <input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} />
        List this room for signed-in club members
      </label>
      <p className="hint">
        Listed rooms with the same filters merge. The whole club remains behind the site login.
      </p>
      <button
        className="primary"
        disabled={pending || !count || (production && !fixedIdentity)}
        onClick={() => {
          if (production && !fixedIdentity) {
            setMessage('Your club identity is still loading.')
            return
          }
          onCreate(options, listed, mode)
        }}
      >
        Create music room →
      </button>
      <div className="song-room-list">
        <h2>Around the club</h2>
        <button onClick={refresh} disabled={pending}>
          Refresh listed music rooms
        </button>
        {message && <p role="status">{message}</p>}
        {rooms.map((r) => (
          <div key={r.code}>
            <span>
              {r.code} · {r.players}/50 friends · {r.mode} ·{' '}
              {r.options.hardMode ? 'Hard mode' : r.options.artists.join(', ') || 'All artists'}
            </span>
            <button
              disabled={pending || r.players >= 50 || (production && !fixedIdentity)}
              onClick={() => onJoin(r.code)}
            >
              Join {r.code}
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
function useExcerptAudio(url, identity, phase, duration = 30, correctReveal = false) {
  const context = useRef(null),
    source = useRef(null),
    generation = useRef(0),
    abort = useRef(null),
    audioPrimed = useRef(false),
    [playing, setPlaying] = useState(false),
    [error, setError] = useState(''),
    [enabled, setEnabled] = useState(false),
    [elapsed, setElapsed] = useState(0),
    startedAt = useRef(0)
  function stopPlayback() {
    generation.current++
    abort.current?.abort()
    if (source.current) {
      source.current.onended = () => {
        if (!source.current) setPlaying(false)
      }
      source.current.stop()
    }
    source.current = null
  }
  function stop() {
    stopPlayback()
    setPlaying(false)
  }
  function prime() {
    try {
      context.current ||= new AudioContext()
      const resume = context.current.resume()
      audioPrimed.current = true
      resume.catch(() => {
        audioPrimed.current = false
      })
    } catch {
      audioPrimed.current = false
    }
  }
  async function play(playUrl = url, playDuration = duration, onStart) {
    stopPlayback()
    const version = generation.current
    try {
      context.current ||= new AudioContext()
      await context.current.resume()
      if (version !== generation.current) return
      setEnabled(true)
      setError('')
      const controller = new AbortController()
      abort.current = controller
      const response = await fetch(playUrl, {
        credentials: 'include',
        signal: controller.signal,
      })
      if (!response.ok)
        throw Error('The clip could not load. Check the connection and your club sign-in.')
      const buffer = await context.current.decodeAudioData(await response.arrayBuffer())
      if (version !== generation.current) return
      const node = context.current.createBufferSource(),
        gain = context.current.createGain()
      node.buffer = buffer
      node.connect(gain)
      gain.connect(context.current.destination)
      source.current = node
      node.onended = () => {
        if (version === generation.current) {
          source.current = null
          setPlaying(false)
        }
      }
      node.start(0, 0, Math.min(playDuration, buffer.duration))
      startedAt.current = context.current.currentTime
      setElapsed(0)
      setPlaying(true)
      onStart?.()
    } catch (e) {
      if (e.name !== 'AbortError' && version === generation.current) {
        setError(e.message)
        setPlaying(false)
      }
    }
  }
  const onTransition = useEffectEvent(() => {
    stopPlayback()
    if (
      shouldAutoplaySonglessTransition({
        audioEnabled: enabled,
        audioPrimed: audioPrimed.current,
        correctReveal,
        hasClip: Boolean(url),
        hidden: document.hidden,
      })
    ) {
      play()
    }
  })
  const onHide = useEffectEvent(() => {
    if (document.hidden) stop()
  })
  const onCleanup = useEffectEvent(() => {
    generation.current++
    abort.current?.abort()
    source.current?.stop()
    context.current?.close()
  })
  const transitionKey = correctReveal ? 'correct-reveal' : phase
  useEffect(() => {
    // Cancel obsolete transitions before starting a decode/autoplay after a rapid round change.
    const task = setTimeout(() => onTransition(), 0)
    return () => clearTimeout(task)
  }, [identity, transitionKey])
  useEffect(() => {
    const hide = () => onHide()
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      onCleanup()
    }
  }, [])
  useEffect(() => {
    if (!playing) return
    let frame
    const tick = () => {
      if (context.current) setElapsed(Math.min(duration, context.current.currentTime - startedAt.current))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, duration])
  return { playing, error, play, prime, stop, elapsed }
}
function waveformBars(seed, count = 240) {
  let state = 2166136261
  for (const char of String(seed)) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0
  return Array.from({ length: count }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return 18 + (state / 2 ** 32) * 62
  })
}
const toPosition = (seconds) => Math.log(Math.max(seconds, 0.1) / 0.1) / Math.log(300)
function SongRound({
  game,
  phase,
  dispatch,
  disabled = false,
  live = false,
  clockLabel,
  stage,
  audio,
  cooperative = false,
  stageIndex = null,
  score = null,
  position = '',
  onBack,
}) {
  const [query, setQuery] = useState(''),
    [draftSelection, setDraftSelection] = useState(() => ({
      roundId: game.roundId,
      seconds: game.unlocked,
    })),
    [message, setMessage] = useState('')
  const playAfterUnlock = useRef(null)
  const reveal = phase === 'reveal' || game.done,
    canGuess = phase === 'playing' && !game.done && (!live || game.eligible) && !disabled
  const draft = draftSelection.roundId === game.roundId ? draftSelection.seconds : game.unlocked
  const currentDraft = clampSonglessUnlockTarget(draft, game.unlocked)
  const playIntent = songlessPlayIntent({
    playing: audio.playing,
    selectedSeconds: reveal ? game.unlocked : currentDraft,
    unlockedSeconds: game.unlocked,
  })
  const matches = rankSongMatches(game.catalog, query, 30, game.hardMode)
  const bars = useMemo(
    () => waveformBars(game.roundId).map((height, i) => <i key={i} style={{ height: height + '%' }} />),
    [game.roundId],
  )
  function setDraft(seconds) {
    setDraftSelection({ roundId: game.roundId, seconds })
  }
  const resumeAfterUnlock = useEffectEvent(() => {
    const pending = playAfterUnlock.current
    if (!pending) return
    if (pending.roundId !== game.roundId || phase !== 'playing' || game.done) {
      playAfterUnlock.current = null
      return
    }
    if (game.unlocked + 1e-6 < pending.seconds) return
    playAfterUnlock.current = null
    audio.play()
  })
  useEffect(() => {
    resumeAfterUnlock()
  }, [game.roundId, game.unlocked, phase, game.done])
  function unlock(seconds, shouldPlay = false) {
    audio.stop()
    setDraft(seconds)
    playAfterUnlock.current = shouldPlay ? { roundId: game.roundId, seconds } : null
    dispatch({ type: 'unlock', seconds, roundId: game.roundId })
  }
  function choose(trackId) {
    audio.stop()
    audio.prime()
    dispatch({ type: 'guess', trackId, roundId: game.roundId })
    setQuery('')
    setMessage('')
  }
  const amount = Math.max(0, clipPoints(game.unlocked) - (live ? 0 : 500 * game.wrong.length))
  const label = (n) => n.toFixed(2) + 's'
  function togglePlayback() {
    const intent = songlessPlayIntent({
      playing: audio.playing,
      selectedSeconds: reveal ? game.unlocked : currentDraft,
      unlockedSeconds: game.unlocked,
    })
    if (intent.type === 'pause') audio.stop()
    else if (intent.type === 'unlock-and-play') unlock(intent.seconds, true)
    else audio.play()
  }
  return (
    <div className="sl-round" data-stage={stageIndex ?? Math.max(0, STAGES.indexOf(stage))}>
      {stageIndex !== null ? (
        <ol className="sl-stages" aria-label="Difficulty stages">
          {STAGES.map((name, i) => (
            <li key={name} aria-current={i === stageIndex ? 'step' : undefined} data-done={i < stageIndex}>
              <span />
              {name}
            </li>
          ))}
        </ol>
      ) : (
        <div className="sl-live-bar">
          <span>{stage}</span>
          {clockLabel && (
            <span className="sl-timer" role="timer" aria-label="Song round time remaining">
              {clockLabel}
            </span>
          )}
        </div>
      )}
      {score !== null && (
        <div className="sl-topline">
          <span className="sl-score">
            <AnimatedNumber value={score} /> <small>/ 50,000</small>
          </span>
          <span className="sl-position">{position}</span>
          {onBack && (
            <button type="button" className="sl-pill" onClick={onBack}>
              ← Back
            </button>
          )}
        </div>
      )}
      {live && phase === 'playing' && !game.eligible && (
        <p className="sl-note">
          Warm-up song. Fewer than 10 seconds remained when you joined. Listen now; your score
          starts next song.
        </p>
      )}
      {game.hardMode && !reveal && <p className="sl-fine">Hard mode · title-only search</p>}
      {reveal ? (
        <div className="sl-reveal">
          <span>{game.done === 'skipped' ? 'The answer was' : phase === 'countdown' ? '' : 'It was'}</span>
          <div className="sl-answer">
            {game.answer?.artworkUrl && (
              <img className="sl-cover" src={game.answer.artworkUrl} alt="" referrerPolicy="no-referrer" />
            )}
            <div>
              <h2>{game.answer?.name}</h2>
              <p>{game.answer?.artist}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="sl-worth">
          <span>{phase === 'countdown' ? 'Get your ears ready' : 'Worth now'}</span>
          <strong>{amount.toLocaleString()}</strong>
        </div>
      )}
      <div className={'sl-wave ' + (audio.playing ? 'is-playing' : '')}>
        <div className="sl-bars" aria-hidden="true">
          {bars}
        </div>
        <div
          className="sl-bars sl-bars-open"
          aria-hidden="true"
          style={{ clipPath: `inset(0 ${(1 - (reveal ? 1 : toPosition(currentDraft))) * 100}% 0 0)` }}
        >
          {bars}
        </div>
        {audio.playing && (
          <span
            className="sl-progress"
            aria-hidden="true"
            style={{ left: toPosition(audio.elapsed) * 100 + '%' }}
          />
        )}
        {!reveal && (
          <>
            <span className="sl-playhead" style={{ left: toPosition(currentDraft) * 100 + '%' }} />
            <b className="sl-length" style={{ left: `clamp(28px, ${toPosition(currentDraft) * 100}%, calc(100% - 28px))` }}>
              {label(currentDraft)}
            </b>
            <input
              className="sl-scrub"
              aria-label="Select clip length to unlock"
              aria-valuetext={
                currentDraft - game.unlocked > 1e-6
                  ? label(currentDraft) + '; press Play to unlock'
                  : label(game.unlocked) + ' already unlocked'
              }
              type="range"
              min="0"
              max="1000"
              step="1"
              value={toPosition(currentDraft) * 1000}
              disabled={!canGuess}
              onChange={(e) =>
                setDraft(clampSonglessUnlockTarget(songlessPositionToSeconds(Number(e.target.value) / 1000), game.unlocked))
              }
            />
          </>
        )}
        <span className="sl-end">30s</span>
      </div>
      {audio.error && (
        <p className="sl-error" role="alert">
          {audio.error}
        </p>
      )}
      {!reveal && (
        <div className="sl-presets" role="group" aria-label="Clip length">
          {[0.1, 0.5, 1, 3].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={currentDraft === n}
              disabled={!canGuess || n < game.unlocked}
              onClick={() => unlock(n)}
            >
              {n.toFixed(n < 1 ? 2 : 1)}s
            </button>
          ))}
        </div>
      )}
      <div className="sl-actions">
        <button
          type="button"
          className="sl-play"
          disabled={!game.clip || disabled}
          onClick={togglePlayback}
        >
          <span aria-hidden="true">{audio.playing ? '❚❚' : '▶'}</span>
          {audio.playing
            ? 'Pause'
            : reveal
              ? 'Play answer'
              : playIntent.type === 'unlock-and-play'
                ? `Play to unlock ${label(currentDraft)}`
                : `Play ${label(game.unlocked)}`}
        </button>
        {!reveal && (
          <>
            <button
              type="button"
              className="sl-pill sl-more"
              aria-label="Hear 1s more, continuing from where the last clip stopped"
              disabled={!canGuess || game.unlocked >= 30}
              onClick={() => unlock(Math.min(30, game.unlocked + 1))}
            >
              + 1s
            </button>
            <button
              type="button"
              className="sl-pill sl-skip"
              aria-label={cooperative ? 'Skip this song for the whole team' : 'Skip this song'}
              disabled={!canGuess}
              onClick={() => {
                audio.stop()
                dispatch({ type: 'skip', roundId: game.roundId })
              }}
            >
              ⏭
            </button>
          </>
        )}
      </div>
      {phase === 'playing' && !reveal && (
        <div className="sl-search">
          <input
            aria-label={game.hardMode ? 'Search song titles' : 'Search songs'}
            role="combobox"
            aria-expanded={matches.length > 0}
            aria-controls="sl-results"
            autoComplete="off"
            disabled={!canGuess}
            placeholder={game.hardMode ? 'Search song titles…' : 'Search songs…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && canGuess) {
                const first = matches[0]
                if (first && !game.wrong.includes(first.id)) {
                  e.preventDefault()
                  choose(first.id)
                }
              }
            }}
          />
          {query && (
            <ul id="sl-results" role="listbox" aria-label="Song search results">
              {matches.map((t) => (
                <li key={t.id} role="option" aria-selected="false">
                  <button
                    type="button"
                    disabled={!canGuess || game.wrong.includes(t.id)}
                    onClick={() => choose(t.id)}
                  >
                    {t.artworkUrl && <img className="sl-cover" src={t.artworkUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                    <span className="sl-result-text">
                      <b>{t.name}</b>
                      <span>
                        {t.artist}
                        {game.wrong.includes(t.id) ? ' · Already tried' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {!matches.length && <li className="sl-empty">No matching song.</li>}
            </ul>
          )}
        </div>
      )}
      {(message || game.wrong.length > 0 || game.done) && (
        <p role="status" className="sl-note">
          {message ||
            (game.done === 'correct'
              ? cooperative
                ? 'Your team named it!'
                : 'You named it!'
              : game.done === 'skipped'
                ? 'Song skipped.'
                : `${game.wrong.length} wrong guess${game.wrong.length === 1 ? '' : 'es'} · −${500 * game.wrong.length} points.`)}
          {game.done && live
            ? ` This round: ${game.delta >= 0 ? '+' : ''}${game.delta.toLocaleString()} points.`
            : ''}
        </p>
      )}
      {live && (
        <p className="sl-fine">
          20 seconds to guess, 6 to reveal. Audio needs one Play click before automatic rounds
          can play; hidden tabs stay silent.
        </p>
      )}
    </div>
  )
}
function audioURL(game, phase) {
  if (!game?.clip) return null
  return (
    server +
    game.clip +
    (game.clip.includes('?') ? '&' : '?') +
    'v=' +
    game.unlocked +
    (phase === 'reveal' || game.done ? '&reveal=1' : '')
  )
}
export default function SonglessSolo() {
  const { tracks, error } = useCatalog()
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : tracks.length ? (
    <SonglessSoloReady tracks={tracks} />
  ) : (
    <p role="status">Loading club recordings…</p>
  )
}
function SonglessSoloReady({ tracks }) {
  const [run, setRun] = useState(() => restoreSoloRun(saved(storageKey), tracks)),
    [options, setOptions] = useState(
      () => restoreSoloRun(saved(storageKey), tracks)?.settings || { ...DEFAULT_SONG_OPTIONS },
    ),
    [message, setMessage] = useState(''),
    [best, setBest] = useState(() => ({
      normal: Number.isFinite(saved('songless-best')) ? saved('songless-best') : 0,
      hard: Number.isFinite(saved('songless-hard-best')) ? saved('songless-hard-best') : 0,
    })),
    [showOptions, setShowOptions] = useState(false)
  const matchingCount = matchingTrackCount(tracks, options)
  function update(next) {
    setRun(next)
    save(storageKey, next)
    const mode = next?.settings.hardMode ? 'hard' : 'normal'
    if (next?.phase === 'finished' && soloScore(next) > best[mode]) {
      setBest({ ...best, [mode]: soloScore(next) })
      save(mode === 'hard' ? 'songless-hard-best' : 'songless-best', soloScore(next))
    }
  }
  function start() {
    try {
      const nextRun = createSoloRun(tracks, options)
      const eventId = createPlayEventId()
      update(nextRun)
      setShowOptions(false)
      setMessage('')
      void reportPlayStart({ gameId: 'songless', eventId })
    } catch (e) {
      setMessage(e.message)
    }
  }
  function dispatch(data) {
    try {
      const next = soloAction(run, data, tracks)
      update(next)
      setMessage('')
    } catch (e) {
      setMessage(e.message)
    }
  }
  const settings = run?.settings,
    pool = useMemo(() => (settings ? filterSongs(tracks, settings) : []), [tracks, settings])
  const song = run && tracks.find((t) => t.id === run.plan[run.index]),
    reveal = run && run.phase !== 'playing'
  const game =
    run && song
      ? {
          roundId: run.plan.join(',') + ':' + run.index,
          trackId: song.id,
          unlocked: run.unlocked,
          wrong: run.wrong,
          done: reveal ? (run.results.at(-1).skipped ? 'skipped' : 'correct') : false,
          answer: reveal ? song : null,
          catalog: pool,
          hardMode: run.settings.hardMode,
          clip: `/api/songless/solo/${song.id}?seconds=${reveal ? 30 : run.unlocked}`,
        }
      : null
  const audio = useExcerptAudio(
    !showOptions && run?.phase !== 'finished' ? audioURL(game, run?.phase) : null,
    game?.roundId,
    showOptions ? 'options' : run?.phase,
    reveal ? 30 : run?.unlocked || 0.1,
    game?.done === 'correct',
  )
  const onStart = !run || showOptions
  return (
    <div className="songless-game sl" data-stage={onStart ? undefined : run.index}>
      {message && (
        <p role="alert" className="sl-error">
          {message}
        </p>
      )}
      {onStart ? (
        <div className="sl-start">
          <h1>Guess the Song</h1>
          <p className="sl-sub">Hear as little as you dare, then name the track.</p>
          <button type="button" className="sl-play sl-solo" onClick={start} disabled={!matchingCount}>
            <span aria-hidden="true">▶</span>Play solo
          </button>
          <p className="sl-pool">
            {matchingCount === null ? '…' : matchingCount.toLocaleString()} songs in the pool
          </p>
          <SongOptions tracks={tracks} value={options} onChange={setOptions} />
          {run && (
            <button type="button" className="sl-link" onClick={() => setShowOptions(false)}>
              Keep current run
            </button>
          )}
          {best[options.hardMode ? 'hard' : 'normal'] > 0 && (
            <p className="sl-fine">
              Best {options.hardMode ? 'hard ' : ''}run {best[options.hardMode ? 'hard' : 'normal'].toLocaleString()} / 50,000
            </p>
          )}
        </div>
      ) : run.phase === 'finished' ? (
        <div className="sl-summary">
          <h2>That’s your five.</h2>
          <p className="sl-final">
            <AnimatedNumber value={soloScore(run)} /> <small>/ 50,000</small>
          </p>
          <ol>
            {run.results.map((r, i) => (
              <li key={i}>
                <b>{tracks.find((t) => t.id === r.trackId)?.name}</b>
                <span>
                  {r.skipped ? 'Skipped' : `${r.unlocked}s · ${r.wrong} wrong`} ·{' '}
                  {r.points.toLocaleString()}
                </span>
              </li>
            ))}
          </ol>
          <button type="button" className="sl-play" onClick={start}>
            <span aria-hidden="true">▶</span>Play another run
          </button>
          <button type="button" className="sl-link" onClick={() => setShowOptions(true)}>
            Run options
          </button>
        </div>
      ) : (
        <>
          <SongRound
            key={game.roundId}
            game={game}
            audio={audio}
            phase={run.phase}
            dispatch={dispatch}
            stageIndex={run.index}
            score={soloScore(run)}
            position={`${run.index + 1} / 5`}
            onBack={() => {
              setOptions(run.settings)
              setShowOptions(true)
            }}
          />
          {reveal && (
            <div className="sl-next">
              <p>{run.results.at(-1).points.toLocaleString()} points for this song.</p>
              <button type="button" className="sl-play" onClick={() => dispatch({ type: 'next' })}>
                {run.index === 4 ? 'See run results' : 'Next song →'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function SonglessLive({ room, action, connected }) {
  const g = room.game,
    [clock, setClock] = useState(() => ({ now: Date.now(), offset: g.serverNow - Date.now() })),
    [rename, setRename] = useState('')
  const offset = useRef(0)
  useEffect(() => {
    offset.current = g.serverNow - Date.now()
  }, [g.serverNow])
  useEffect(() => {
    const timer = setInterval(() => setClock({ now: Date.now(), offset: offset.current }), 100)
    return () => clearInterval(timer)
  }, [])
  const audio = useExcerptAudio(
    audioURL(g, room.phase),
    g.roundId,
    room.phase,
    room.phase === 'reveal' || g.done ? 30 : g.unlocked,
    g.done === 'correct',
  )
  const seconds = Math.max(0, Math.ceil((g.deadline - clock.now - clock.offset) / 1000))
  return (
    <>
      {g.mode === 'cooperative' && (
        <div className="song-team-score">
          <span>ONE TEAM · SHARED SCORE</span>
          <strong>
            <AnimatedNumber value={g.teamScore} />
          </strong>
          <p>Unlocks and guesses are shared. Crew scores show each person’s contributions.</p>
        </div>
      )}
      <SongRound
        cooperative={g.mode === 'cooperative'}
        key={g.roundId || 'countdown'}
        game={g}
        audio={audio}
        phase={room.phase}
        dispatch={action}
        disabled={!connected}
        live
        clockLabel={`${seconds}s`}
        stage={`LIVE SONG ${g.round || 1} · ${room.phase === 'countdown' ? 'STARTING SOON' : room.phase === 'reveal' ? 'THE REVEAL' : 'NAME THAT TUNE'}`}
      />
      <div className="song-live-footer">
        <p>
          {g.mode === 'cooperative'
            ? g.done === 'correct'
              ? 'Your team named it'
              : 'Work together to name the song'
            : `${g.solved.length} / ${room.players.length} named this song`}{' '}
          · {room.listed ? 'Listed for the club' : 'Private invite room'}
        </p>
        <details>
          <summary>Change display name</summary>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault()
              action({ type: 'rename', name: rename })
              setRename('')
            }}
          >
            <input
              aria-label="New music display name"
              value={rename}
              maxLength="20"
              onChange={(e) => setRename(e.target.value)}
            />
            <button disabled={!connected || !rename.trim()}>Change name</button>
          </form>
        </details>
        {room.hostId === room.me && (
          <button
            className="text-button"
            disabled={!connected}
            onClick={() => action({ type: 'restart' })}
          >
            Restart room and reset scores
          </button>
        )}
      </div>
    </>
  )
}
