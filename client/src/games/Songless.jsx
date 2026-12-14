import AnimatedNumber from '../club/AnimatedNumber'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { MusicFilterGroup } from './MusicFilters'
import './music-filters.css'
import {
  DEFAULT_SONG_OPTIONS,
  STAGES,
  clipPoints,
  createSoloRun,
  filterSongs,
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
export function SongOptions({ tracks, value, onChange }) {
  const artists = [...new Set(tracks.map((t) => t.artist))].sort(),
    genres = [...new Set(tracks.flatMap((t) => t.genres))].sort()
  const matchingCount = matchingTrackCount(tracks, value)
  let matchingMessage
  if (matchingCount === null)
    matchingMessage = tracks.length
      ? 'Check the year range to see matching recordings.'
      : 'Loading the music catalog…'
  else if (matchingCount === 0) matchingMessage = 'No recordings match these filters.'
  else matchingMessage = `${matchingCount} matching recording${matchingCount === 1 ? '' : 's'}`
  return (
    <fieldset className="song-options">
      <legend>Choose your music</legend>
      <MusicFilterGroup
        label="Genres"
        allLabel="All genres"
        items={genres}
        selected={value.genres}
        onChange={(genres) => onChange({ ...value, genres })}
      />
      <MusicFilterGroup
        label="Artists"
        allLabel="All artists"
        items={artists}
        selected={value.artists}
        onChange={(artists) => onChange({ ...value, artists })}
      />
      <p className="music-filter-hint">
        Any selected artist or genre can match. Artist, genre, year, and content filters all apply
        together. Choose an All button to clear that filter; removing its last selection also
        returns it to All.
      </p>
      <div className="song-years">
        <label>
          From year
          <input
            aria-label="Songs from year"
            type="number"
            min="1900"
            max="2100"
            value={value.yearFrom}
            onChange={(e) => onChange({ ...value, yearFrom: Number(e.target.value) })}
          />
        </label>
        <label>
          To year
          <input
            aria-label="Songs to year"
            type="number"
            min="1900"
            max="2100"
            value={value.yearTo}
            onChange={(e) => onChange({ ...value, yearTo: Number(e.target.value) })}
          />
        </label>
      </div>
      <div className="song-decades" role="group" aria-label="Choose a release decade">
        <button
          type="button"
          aria-pressed={value.yearFrom === 1980 && value.yearTo === 1989}
          onClick={() => onChange({ ...value, yearFrom: 1980, yearTo: 1989 })}
        >
          1980s
        </button>
        <button
          type="button"
          aria-pressed={value.yearFrom === 1990 && value.yearTo === 1999}
          onClick={() => onChange({ ...value, yearFrom: 1990, yearTo: 1999 })}
        >
          1990s
        </button>
        <button
          type="button"
          aria-pressed={value.yearFrom === 2000 && value.yearTo === 2009}
          onClick={() => onChange({ ...value, yearFrom: 2000, yearTo: 2009 })}
        >
          2000s
        </button>
        <button
          type="button"
          aria-pressed={value.yearFrom === 2010 && value.yearTo === 2019}
          onClick={() => onChange({ ...value, yearFrom: 2010, yearTo: 2019 })}
        >
          2010s
        </button>
        <button
          type="button"
          aria-pressed={value.yearFrom === 2020 && value.yearTo === 2026}
          onClick={() => onChange({ ...value, yearFrom: 2020, yearTo: 2026 })}
        >
          2020s
        </button>
        <button
          type="button"
          aria-pressed={value.yearFrom === 1980 && value.yearTo === 2026}
          onClick={() => onChange({ ...value, yearFrom: 1980, yearTo: 2026 })}
        >
          All years
        </button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={value.hitsOnly}
          onChange={(e) => onChange({ ...value, hitsOnly: e.target.checked })}
        />
        Curated hits only
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.includeUnknownYear}
          onChange={(e) => onChange({ ...value, includeUnknownYear: e.target.checked })}
        />
        Include tracks with unknown year
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.includeUnknownGenres}
          onChange={(e) => onChange({ ...value, includeUnknownGenres: e.target.checked })}
        />
        Include tracks with unknown genre
      </label>
      <label>
        <input
          type="checkbox"
          checked={value.cleanOnly}
          onChange={(e) => onChange({ ...value, cleanOnly: e.target.checked })}
        />
        Clean only · exclude unverified recordings
      </label>
      <p className="hint">
        {tracks.length >= 1000
          ? `${tracks.length.toLocaleString()} tracks in the combined club and streamed preview catalog. `
          : 'The club tracks and audited archive originals are included. '}
        The Play Daily lineup covers Pop, Hip-Hop/Rap, Alternative, Rock, R&B/Soul, Dance,
        Country and Other. Hit-only remains available as an optional filter.
        Club recordings stay preferred. External previews are streamed through the server; previews
        courtesy of <a href="https://music.apple.com/" target="_blank" rel="noreferrer">Apple Music</a>.
        Archive year and genre tags may be missing, and only curated tracks are marked as hits.
        Clean status is unverified unless a recording has been checked.
      </p>
      <p className="music-filter-count" role="status">{matchingMessage}</p>
      <button type="button" onClick={() => onChange({ ...DEFAULT_SONG_OPTIONS })}>
        Reset music filters
      </button>
    </fieldset>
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
        disabled={pending || !count}
        onClick={() => onCreate(options, listed, mode)}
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
              {r.options.artists.join(', ') || 'All artists'}
            </span>
            <button disabled={pending || r.players >= 50} onClick={() => onJoin(r.code)}>
              Join {r.code}
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
function useExcerptAudio(url, identity, phase, duration = 30) {
  const context = useRef(null),
    source = useRef(null),
    generation = useRef(0),
    abort = useRef(null),
    gainNode = useRef(null),
    [playing, setPlaying] = useState(false),
    [error, setError] = useState(''),
    [enabled, setEnabled] = useState(false),
    [volume, setVolume] = useState(0.7)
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
  async function play() {
    stopPlayback()
    const version = generation.current
    try {
      context.current ||= new AudioContext()
      await context.current.resume()
      setEnabled(true)
      setError('')
      const controller = new AbortController()
      abort.current = controller
      const response = await fetch(url, {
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
      gain.gain.value = volume
      gainNode.current = gain
      node.connect(gain)
      gain.connect(context.current.destination)
      source.current = node
      node.onended = () => {
        if (version === generation.current) {
          source.current = null
          setPlaying(false)
        }
      }
      node.start(0, 0, Math.min(duration, buffer.duration))
      setPlaying(true)
    } catch (e) {
      if (e.name !== 'AbortError' && version === generation.current) {
        setError(e.message)
        setPlaying(false)
      }
    }
  }
  const onTransition = useEffectEvent(() => {
    stopPlayback()
    if (enabled && url && !document.hidden) play()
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
  useEffect(() => {
    // Cancel obsolete transitions before starting a decode/autoplay after a rapid round change.
    const task = setTimeout(() => onTransition(), 0)
    return () => clearTimeout(task)
  }, [identity, phase])
  useEffect(() => {
    const hide = () => onHide()
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      onCleanup()
    }
  }, [])
  function changeVolume(value) {
    setVolume(value)
    if (gainNode.current) gainNode.current.gain.value = value
  }
  return { playing, error, play, stop, volume, setVolume: changeVolume }
}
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
}) {
  const [query, setQuery] = useState(''),
    [selected, setSelected] = useState(''),
    [draft, setDraft] = useState(game.unlocked),
    [message, setMessage] = useState('')
  const reveal = phase === 'reveal' || game.done,
    canGuess = phase === 'playing' && !game.done && (!live || game.eligible) && !disabled
  const currentDraft = Math.max(draft, game.unlocked)
  const matches = query.trim()
    ? game.catalog
        .filter((t) => (t.name + ' ' + t.artist).toLowerCase().includes(query.toLowerCase()))
        .slice(0, 20)
    : []
  function unlock(seconds) {
    audio.stop()
    dispatch({ type: 'unlock', seconds, roundId: game.roundId })
  }
  function guess(e) {
    e.preventDefault()
    if (!selected) {
      setMessage('Choose a song from the results first.')
      return
    }
    audio.stop()
    dispatch({ type: 'guess', trackId: selected, roundId: game.roundId })
    setQuery('')
    setSelected('')
    setMessage('')
  }
  const amount = Math.max(0, clipPoints(game.unlocked) - (live ? 0 : 500 * game.wrong.length))
  return (
    <div className="song-round">
      <div className="song-round-heading">
        <div>
          <div className="eyebrow">{stage || 'SAME SONG · SHARED CLOCK'}</div>
          <h2>
            {phase === 'countdown'
              ? 'Get your ears ready.'
              : reveal
                ? game.answer?.name
                : 'How little do you need?'}
          </h2>
          {reveal && <p>{game.answer?.artist}</p>}
        </div>
        {clockLabel && (
          <span className="pill" role="timer" aria-label="Song round time remaining">
            {clockLabel}
          </span>
        )}
      </div>
      {live && phase === 'playing' && !game.eligible && (
        <p className="notice">
          Warm-up song. Fewer than 10 seconds remained when you joined. Listen now; your score
          starts next song.
        </p>
      )}
      <div className={'song-console ' + (audio.playing ? 'is-playing' : '')}>
        <div className="song-record" aria-hidden="true">
          <span>♪</span>
        </div>
        <div className="song-transport">
          <div className="eyebrow">{reveal ? 'THE REVEAL' : 'YOUR LISTENING WINDOW'}</div>
          <strong>
            {reveal ? '30' : game.unlocked.toFixed(1)}
            <small>seconds</small>
          </strong>
          <button
            className="primary"
            disabled={!game.clip || disabled}
            onClick={() => (audio.playing ? audio.stop() : audio.play())}
          >
            {audio.playing ? 'Pause clip' : reveal ? 'Play answer clip' : 'Play clip'}
          </button>
          <label>
            Clip volume
            <input
              aria-label="Song clip volume"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={audio.volume}
              onChange={(e) => audio.setVolume(Number(e.target.value))}
            />
          </label>
        </div>
      </div>
      {audio.error && (
        <p className="error" role="alert">
          {audio.error}
        </p>
      )}
      {phase === 'playing' && !reveal && (
        <>
          <div className="song-unlock">
            <label>
              Unlock more audio · {currentDraft.toFixed(1)}s
              <input
                aria-label="Unlock song audio"
                type="range"
                min="0"
                max="1000"
                step="1"
                value={(Math.log(currentDraft / 0.1) / Math.log(300)) * 1000}
                disabled={!canGuess}
                onChange={(e) =>
                  setDraft(
                    Math.max(
                      game.unlocked,
                      Math.round(0.1 * Math.pow(300, Number(e.target.value) / 1000) * 10) / 10,
                    ),
                  )
                }
                onPointerUp={() => unlock(currentDraft)}
                onKeyUp={() => unlock(currentDraft)}
                onBlur={() => {
                  if (currentDraft > game.unlocked) unlock(currentDraft)
                }}
              />
            </label>
            <div className="song-presets">
              {[0.1, 0.5, 1, 3].map((n) => (
                <button
                  key={n}
                  disabled={!canGuess || n <= game.unlocked}
                  onClick={() => unlock(n)}
                >
                  {n}s
                </button>
              ))}
              <button
                disabled={!canGuess || game.unlocked >= 30}
                onClick={() => unlock(Math.min(30, Math.round((game.unlocked + 1) * 10) / 10))}
              >
                +1s
              </button>
              <button disabled={!canGuess || game.unlocked === 30} onClick={() => unlock(30)}>
                30s
              </button>
            </div>
            <p>
              <b>{amount.toLocaleString()}</b> points available
              {live ? ' + up to 2,500 for speed' : ''} · wrong guess −500
            </p>
          </div>
          <form className="song-guess" onSubmit={guess}>
            <label htmlFor="song-search">Name the recording</label>
            <input
              id="song-search"
              autoComplete="off"
              disabled={!canGuess}
              placeholder="Search a title or artist…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setSelected('')
              }}
              aria-describedby="song-search-help"
            />
            <p id="song-search-help" className="hint">
              Search, choose a result, then submit. Wrong answers keep the song going.
            </p>
            <div className="song-results" role="group" aria-label="Song search results">
              {matches.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  aria-pressed={selected === t.id}
                  disabled={!canGuess || game.wrong.includes(t.id)}
                  onClick={() => {
                    setSelected(t.id)
                    setMessage('')
                  }}
                >
                  <b>{t.name}</b>
                  <span>
                    {t.artist}
                    {game.wrong.includes(t.id) ? ' · Already tried' : ''}
                  </span>
                </button>
              ))}
              {query && !matches.length && <p>No matching club recording.</p>}
            </div>
            <div className="game-controls">
              <button className="primary" disabled={!canGuess || !selected}>
                Submit guess
              </button>
              <button
                type="button"
                disabled={!canGuess}
                onClick={() => {
                  audio.stop()
                  dispatch({ type: 'skip', roundId: game.roundId })
                }}
              >
                {cooperative ? 'Skip for the whole team' : 'Skip song'}
              </button>
            </div>
          </form>
        </>
      )}
      {(message || game.wrong.length > 0 || game.done) && (
        <p role="status" className="notice">
          {message ||
            (game.done === 'correct'
              ? (cooperative ? 'Your team named it!' : 'You named it!')
              : game.done === 'skipped'
                ? 'Song skipped.'
                : `${game.wrong.length} wrong guess${game.wrong.length === 1 ? '' : 'es'} · ${500 * game.wrong.length} points in penalties.`)}
          {game.done && live
            ? ` This round: ${game.delta >= 0 ? '+' : ''}${game.delta.toLocaleString()} points.`
            : ''}
        </p>
      )}
      {live && (
        <p className="hint">
          Rounds run continuously: 20 seconds to guess, 6 seconds to reveal. Audio needs one
          Play click before automatic rounds can play; hidden tabs stay silent. Background music
          is paused.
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
    [best, setBest] = useState(() =>
      Number.isFinite(saved('songless-best')) ? saved('songless-best') : 0,
    ),
    [showOptions, setShowOptions] = useState(false)
  const matchingCount = matchingTrackCount(tracks, options)
  function update(next) {
    setRun(next)
    save(storageKey, next)
    if (next?.phase === 'finished' && soloScore(next) > best) {
      setBest(soloScore(next))
      save('songless-best', soloScore(next))
    }
  }
  function start() {
    try {
      update(createSoloRun(tracks, options))
      setShowOptions(false)
      setMessage('')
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
  const song = run && tracks.find((t) => t.id === run.plan[run.index]),
    reveal = run && run.phase !== 'playing'
  const game =
    run && song
      ? {
          roundId: run.plan.join(',') + ':' + run.index,
          unlocked: run.unlocked,
          wrong: run.wrong,
          done: reveal ? (run.results.at(-1).skipped ? 'skipped' : 'correct') : false,
          answer: reveal ? song : null,
          catalog: tracks,
          clip: `/api/songless/solo/${song.id}?seconds=${reveal ? 30 : run.unlocked}`,
        }
      : null
  const audio = useExcerptAudio(
    !showOptions && run?.phase !== 'finished' ? audioURL(game, run?.phase) : null,
    game?.roundId,
    showOptions ? 'options' : run?.phase,
    reveal ? 30 : run?.unlocked || 0.1,
  )
  return (
    <div className="songless-game">
      <div className="eyebrow">SONGLESS · FIVE SONGS, ONE RUN</div>
      <h1>Trust your first listen.</h1>
      <p>
        Start at 0.1 seconds. Unlock more to hear more; every wrong guess costs 500. Skip for
        zero. Your run saves on this device, with no daily limit.
      </p>
      {message && (
        <p role="alert" className="error">
          {message}
        </p>
      )}
      {run && (
        <div className="song-run-stats">
          <strong>
            <AnimatedNumber value={soloScore(run)} />
            <small> / 50,000</small>
          </strong>
          <span>Song {run.index + 1} / 5</span>
          <span>Best {best.toLocaleString()}</span>
        </div>
      )}
      {!run || showOptions ? (
        <>
          <SongOptions tracks={tracks} value={options} onChange={setOptions} />
          <button className="primary" onClick={start} disabled={!matchingCount}>
            Start five-song run →
          </button>
          {run && <button onClick={() => setShowOptions(false)}>Keep current run</button>}
        </>
      ) : run.phase === 'finished' ? (
        <div className="song-summary">
          <h2>That’s your five.</h2>
          <p>
            <AnimatedNumber value={soloScore(run)} /> / 50,000 points
          </p>
          <ol>
            {run.results.map((r, i) => (
              <li key={i}>
                <b>{tracks.find((t) => t.id === r.trackId)?.name}</b>
                <span>
                  {r.skipped ? 'Skipped' : `${r.unlocked}s · ${r.wrong} wrong`} ·{' '}
                  {r.points.toLocaleString()} points
                </span>
              </li>
            ))}
          </ol>
          <button className="primary" onClick={start}>
            Play another run →
          </button>
          <button onClick={() => setShowOptions(true)}>Run options</button>
        </div>
      ) : (
        <>
          <SongRound
            key={game.roundId}
            game={game}
            audio={audio}
            phase={run.phase}
            dispatch={dispatch}
            stage={`SONG ${run.index + 1} / 5 · ${STAGES[run.index]}`}
          />
          {reveal && (
            <div className="song-reveal-next">
              <p>{run.results.at(-1).points.toLocaleString()} points for this song.</p>
              <button className="primary" onClick={() => dispatch({ type: 'next' })}>
                {run.index === 4 ? 'See run results' : 'Next song →'}
              </button>
            </div>
          )}
          <details>
            <summary>Run options / start over</summary>
            <p>
              Changing filters begins a new five-song run. Your current run stays saved until
              you start again.
            </p>
            <button
              onClick={() => {
                setOptions(run.settings)
                setShowOptions(true)
              }}
            >
              Choose run options
            </button>
          </details>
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
