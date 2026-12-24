import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BANDLE_ROLES,
  DEFAULT_BANDLE_FILTERS,
  filterBandleTracks,
  scoreBreakdown,
} from '../../../shared/bandle-rules.mjs'
import { BandleAudioEngine, resolveBandleClipUrls } from './bandle-audio.js'
import { createPlayEventId } from '../play-counts.mjs'
import {
  isBandleAudioModeChangeAllowed,
  updatePendingStartRequest,
} from '../game-start-boundaries.mjs'
import { MusicFilterGroup } from './MusicFilters'
import './bandle.css'
import './music-filters.css'

const serverUrl =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? location.origin : 'http://localhost:3001')
const ROLE_LABELS = {
  drums: 'Drums',
  bass: 'Bass',
  guitar: 'Guitar',
  piano: 'Piano',
  other: 'Other',
  vocals: 'Vocals',
}
const AUDIO_MODES = [
  {
    id: 'layered',
    title: 'Layered stems',
    detail: 'Start with Drums. Add each new instrument to the same 12-second excerpt.',
  },
  {
    id: 'one-at-a-time',
    title: 'One instrument at a time',
    detail: 'Hear one stem at once. Move forward or return to any stem already revealed.',
  },
]
const GROUP_MODES = [
  { id: 'competitive', title: 'Competitive', detail: 'Everyone gets their own guesses and score.' },
  { id: 'cooperative', title: 'Cooperative', detail: 'Share one stage, one answer, and one team score.' },
]

function useBandleCatalog() {
  const [tracks, setTracks] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let live = true
    fetch(`${serverUrl}/api/bandle/catalog`, { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json()
        if (!response.ok) throw Error(body.error || 'Could not load the Bandle catalog.')
        return body
      })
      .then((body) => {
        if (live) setTracks(Array.isArray(body.tracks) ? body.tracks : [])
      })
      .catch((cause) => {
        if (live) setError(cause.message)
      })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])
  return { tracks, error, loading }
}

function ModePicker({ value, onChange, label = 'Choose an audio mode' }) {
  return (
    <div className="bandle-mode-grid" role="group" aria-label={label}>
      {AUDIO_MODES.map((mode, index) => (
        <button
          className={`bandle-mode-card ${value === mode.id ? 'selected' : ''}`}
          type="button"
          key={mode.id}
          aria-pressed={value === mode.id}
          onClick={() => onChange(mode.id)}
        >
          <span className="bandle-mode-index">0{index + 1}</span>
          <strong>{mode.title}</strong>
          <span>{mode.detail}</span>
        </button>
      ))}
    </div>
  )
}

function GroupModePicker({ value, onChange }) {
  return (
    <div className="bandle-group-picker" role="group" aria-label="Multiplayer mode">
      {GROUP_MODES.map((mode) => (
        <button
          className={value === mode.id ? 'selected' : ''}
          type="button"
          key={mode.id}
          aria-pressed={value === mode.id}
          onClick={() => onChange(mode.id)}
        >
          <strong>{mode.title}</strong>
          <span>{mode.detail}</span>
        </button>
      ))}
    </div>
  )
}

export function BandleRoomSetup({
  nickname,
  onNickname,
  fixedIdentity,
  production = false,
  pending,
  onBack,
  onCreate,
}) {
  const { tracks, error: catalogError, loading: catalogLoading } = useBandleCatalog()
  const [audioMode, setAudioMode] = useState('layered')
  const [groupMode, setGroupMode] = useState('competitive')
  const [songOptions, setSongOptions] = useState(() => ({ ...DEFAULT_BANDLE_FILTERS }))
  const [listed, setListed] = useState(false)
  const [error, setError] = useState('')
  const matchingTracks = filterBandleTracks(tracks, songOptions)
  return (
    <section className="panel solo-panel bandle-setup">
      <button className="text-button" onClick={onBack}>← Back to hub</button>
      <div className="eyebrow">BANDLE · PLAY WITH FRIENDS</div>
      <h1>Which sound gives it away?</h1>
      <p>Choose how the stems play and whether your group races or solves the song together.</p>
      {(catalogError || error) && <p role="alert" className="error">{error || catalogError}</p>}
      {catalogLoading && <p role="status">Loading the private Bandle catalog…</p>}
      {!catalogLoading && !catalogError && !tracks.length && <p role="status">No audited Bandle-ready songs are available on this server.</p>}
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
        <label className="bandle-nickname">
          Your nickname
          <input value={nickname} maxLength="20" onChange={(event) => onNickname(event.target.value)} placeholder="What should we call you?" />
        </label>
      )}
      <h2>Pick artists and genres</h2>
      <MusicFilterGroup
        label="Genres"
        allLabel="All genres"
        items={[...new Set(tracks.flatMap((track) => track.genres || []))].sort()}
        selected={songOptions.genres}
        onChange={(genres) => setSongOptions((current) => ({ ...current, genres }))}
      />
      <MusicFilterGroup
        label="Artists"
        allLabel="All artists"
        items={[...new Set(tracks.map((track) => track.artist))].sort()}
        selected={songOptions.artists}
        onChange={(artists) => setSongOptions((current) => ({ ...current, artists }))}
      />
      <h2>Audio mode</h2>
      <ModePicker value={audioMode} onChange={setAudioMode} label="Choose Bandle audio mode" />
      <h2>Group mode</h2>
      <GroupModePicker value={groupMode} onChange={setGroupMode} />
      <label className="bandle-listed">
        <input type="checkbox" checked={listed} onChange={(event) => setListed(event.target.checked)} />
        List this room for signed-in club members
      </label>
      <p className="bandle-score-note">
        Two or more players. A correct first-stage answer is 1,000 points. Each added stage costs
        150; each unique wrong guess costs 100. Playback pause, replay, or Previous does not add points.
      </p>
      <button
        className="primary wide"
        disabled={pending || !matchingTracks.length || (production && !fixedIdentity)}
        onClick={() => {
          setError('')
          if (production && !fixedIdentity) return setError('Your club identity is still loading.')
          if (!production && !nickname.trim()) return setError('Enter a nickname first.')
          onCreate({ audioMode, groupMode, listed, songOptions })
        }}
      >
        {pending ? 'Creating room…' : 'Create Bandle room →'}
      </button>
      <p className="hint">{matchingTracks.length} matching Bandle-ready songs · full media stays behind the club sign-in.</p>
    </section>
  )
}

function useBandleAudio(game) {
  const engineRef = useRef(null)
  const [audio, setAudio] = useState({ playing: false, loading: false, position: 0, duration: 12, error: '', activeRoles: [] })
  const audioMode = game?.audioMode
  const currentRole = game?.currentRole
  const revealedKey = game?.revealedRoles?.join(',') || ''
  const roundId = game?.roundId
  const phase = game?.phase
  const done = game?.done
  const clips = useMemo(() => resolveBandleClipUrls(game?.clips, serverUrl), [game?.clips])
  useEffect(() => {
    const engine = new BandleAudioEngine({ onState: setAudio })
    engineRef.current = engine
    return () => {
      engineRef.current = null
      engine.close()
    }
  }, [])
  const roles = useMemo(() => {
    if (!audioMode) return []
    return audioMode === 'layered'
      ? revealedKey.split(',').filter(Boolean)
      : currentRole ? [currentRole] : []
  }, [audioMode, currentRole, revealedKey])
  const roleKey = roles.join(',')
  const clipKey = roles.map((role) => `${role}:${clips[role] || ''}`).join('|')
  useEffect(() => {
    if (!roundId || !engineRef.current) return
    engineRef.current.reset()
  }, [roundId])
  useEffect(() => {
    if (!roundId || !engineRef.current) return
    engineRef.current.updateSources(clips, roles, audioMode).catch((cause) => {
      setAudio((current) => ({ ...current, error: cause.message }))
    })
  }, [roundId, audioMode, clips, roles, clipKey, roleKey])
  useEffect(() => {
    if (!roundId || !engineRef.current) return
    if (phase !== 'playing' || done) engineRef.current.pause()
  }, [phase, done, roundId])
  useEffect(() => {
    const timer = setInterval(() => {
      const engine = engineRef.current
      if (engine?.playing) setAudio((current) => ({ ...current, position: engine.getPosition() }))
    }, 100)
    return () => clearInterval(timer)
  }, [])
  return { audio, engine: engineRef }
}

function BandleRound({ game, catalog, players = [], onAction, connected = true, totalScore = 0, isHost = false, solo = false }) {
  const { audio, engine } = useBandleAudio(game)
  const [query, setQuery] = useState('')
  const [now, setNow] = useState(0)
  const timeoutSent = useRef(null)
  const offset = game?.serverNow && now ? game.serverNow - now : 0
  const secondsLeft = !game?.deadline ? 0 : !now ? game.secondsRemaining || 0 : Math.max(0, Math.ceil((game.deadline - (now + offset)) / 1000))
  const matches = useMemo(() => {
    const value = query.trim().toLowerCase()
    if (!value || !catalog) return []
    return catalog
      .filter((track) => `${track.name} ${track.artist}`.toLowerCase().includes(value))
      .slice(0, 6)
  }, [catalog, query])
  const namesById = useMemo(() => new Map((catalog || []).map((track) => [track.id, track])), [catalog])
  const estimated = scoreBreakdown({ solved: true, maxStage: game?.maxStage || 0, wrongCount: game?.wrong?.length || 0 })

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!solo || game?.phase !== 'playing' || secondsLeft > 0 || timeoutSent.current === game.roundId) return
    timeoutSent.current = game.roundId
    onAction({ type: 'timeout' })
  }, [solo, game?.phase, game?.roundId, secondsLeft, onAction])

  if (!game) return null
  const activeRole = game.currentRole
  const submitGuess = (id) => {
    if (!connected || game.done || game.phase !== 'playing') return
    onAction({ type: 'guess', trackId: id })
    setQuery('')
  }
  const answerIsForMe = Boolean(game.answer) && (game.phase === 'reveal' || game.done === 'correct' || game.done === 'revealed')
  const resolved = game.phase === 'reveal' || Boolean(game.done)
  const potential = game.audioMode === 'layered' ? estimated.total : estimated.total

  return (
    <section className={`bandle-round ${game.audioMode === 'layered' ? 'bandle-layered' : 'bandle-single'}`}>
      <div className="bandle-round-top">
        <div>
          <span className="eyebrow">{solo ? 'SOLO ROUND' : `${game.groupMode.toUpperCase()} · ROUND ${game.round}`}</span>
          <h2>{game.phase === 'reveal' ? 'The song was…' : `Round ${game.round}`}</h2>
          <p>{game.audioMode === 'layered' ? 'Every stage uses the same excerpt. New stems join the live audio clock.' : 'Only the selected instrument plays. Previous returns to a heard stem.'}</p>
        </div>
        <div className={`bandle-clock ${secondsLeft <= 10 && !resolved ? 'urgent' : ''}`} aria-label={`${secondsLeft} seconds remaining`}>
          <strong>{resolved ? '—' : `0:${String(secondsLeft).padStart(2, '0')}`}</strong>
          <span>{resolved ? 'ROUND OVER' : 'TIME LEFT'}</span>
        </div>
      </div>

      <ol className="bandle-stages" aria-label="Instrument stages">
        {BANDLE_ROLES.map((role, index) => {
          const revealed = game.revealedRoles?.includes(role)
          const current = game.audioMode === 'one-at-a-time' ? activeRole === role : game.stage === index
          return (
            <li className={`${revealed ? 'revealed' : ''} ${current ? 'current' : ''}`} key={role}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <strong>{ROLE_LABELS[role]}</strong>
            </li>
          )
        })}
      </ol>

      <div className="bandle-audio-panel">
        <div className="bandle-disc" aria-hidden="true"><span>♫</span></div>
        <div className="bandle-audio-controls">
          <div className="bandle-audio-heading">
            <div>
              <span className="eyebrow">FIXED 12-SECOND EXCERPT</span>
              <strong>{game.audioMode === 'layered' ? `${game.revealedRoles?.length || 1} stems playing` : ROLE_LABELS[activeRole] || 'Drums'}</strong>
            </div>
            <span>{game.audioMode === 'layered' ? 'MIXED' : 'ONE STEM'}</span>
          </div>
          <div className="bandle-transport">
            <button type="button" disabled={!connected || audio.loading || (!audio.playing && !Object.keys(game.clips || {}).length)} onClick={() => audio.playing ? engine.current?.pause() : engine.current?.play()} aria-label={audio.playing ? 'Pause excerpt' : 'Play excerpt'}>
              {audio.loading ? '…' : audio.playing ? 'Ⅱ' : '▶'}
            </button>
            <button type="button" disabled={!connected || resolved || !Object.keys(game.clips || {}).length} onClick={() => engine.current?.replay()} aria-label="Replay excerpt">↺</button>
            <label>
              <span>{audio.position.toFixed(1)}s</span>
              <input
                aria-label="Seek within the excerpt"
                type="range"
                min="0"
                max="12"
                step="0.05"
                value={Math.min(12, audio.position)}
                disabled={!connected || resolved || !Object.keys(game.clips || {}).length}
                onChange={(event) => engine.current?.seek(Number(event.target.value))}
              />
              <span>12.0s</span>
            </label>
          </div>
          <p className="bandle-playback-note">Pause and seek affect playback only. The 45-second round timer keeps running.</p>
          {audio.error && <p className="error" role="alert">{audio.error}</p>}
        </div>
      </div>

      {!resolved && game.audioMode === 'layered' && game.canAdvance && (
        <button className="bandle-advance" type="button" disabled={!connected} onClick={() => onAction({ type: 'advance' })}>
          Add {ROLE_LABELS[BANDLE_ROLES[(game.stage || 0) + 1]]} →
        </button>
      )}
      {!resolved && game.audioMode === 'one-at-a-time' && (
        <div className="bandle-stage-controls">
          <button type="button" disabled={!connected || !game.canPrevious} onClick={() => onAction({ type: 'previous' })}>← Previous</button>
          {game.canAdvance ? (
            <button className="primary" type="button" disabled={!connected} onClick={() => onAction({ type: 'advance' })}>Next: {ROLE_LABELS[BANDLE_ROLES[(game.stage || 0) + 1]]} →</button>
          ) : (
            <button className="primary" type="button" disabled={!connected} onClick={() => onAction({ type: 'reveal' })}>Reveal answer</button>
          )}
        </div>
      )}
      {!resolved && game.audioMode === 'layered' && !game.canAdvance && (
        <button className="bandle-advance" type="button" disabled={!connected} onClick={() => onAction({ type: 'reveal' })}>Reveal answer</button>
      )}

      {!resolved && (
        <div className="bandle-guess">
          <label htmlFor={`bandle-guess-${game.roundId}`}>Your guess</label>
          <input
            id={`bandle-guess-${game.roundId}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches[0]) submitGuess(matches[0].id)
            }}
            autoComplete="off"
            placeholder="Search songs or artists…"
            disabled={!connected || Boolean(game.done)}
          />
          {matches.length > 0 && (
            <div className="bandle-results" role="listbox" aria-label="Song guesses">
              {matches.map((track) => (
                <button type="button" key={track.id} disabled={!connected || Boolean(game.done)} onClick={() => submitGuess(track.id)}>
                  <strong>{track.name}</strong><span>{track.artist}</span>
                </button>
              ))}
            </div>
          )}
          {game.wrong?.length > 0 && (
            <p className="bandle-wrong" role="status">Not yet: {game.wrong.map((id) => namesById.get(id)?.name || 'Unknown track').join(', ')}. The audio keeps playing.</p>
          )}
          {game.done === 'correct' && <p className="bandle-correct" role="status">You got it. Your score is locked for this round.</p>}
          {game.done === 'revealed' && <p role="status">You revealed the answer. The score for this round is zero.</p>}
        </div>
      )}

      {answerIsForMe && (
        <div className="bandle-answer" role="status">
          <span className="eyebrow">THE ANSWER</span>
          <h3>{game.answer.name}</h3>
          <p>{game.answer.artist}</p>
        </div>
      )}
      {resolved && (
        <div className="bandle-score-result">
          <div><span>Base</span><strong>{game.score?.base ?? 0}</strong></div>
          <div><span>Added stems</span><strong>−{game.score?.revealPenalty ?? 0}</strong></div>
          <div><span>Wrong guesses</span><strong>−{game.score?.wrongPenalty ?? 0}</strong></div>
          <div className="bandle-total"><span>{game.groupMode === 'cooperative' ? 'Team total' : 'Round points'}</span><strong>{game.score?.total ?? 0}</strong></div>
          <p>Formula: 1,000 − 150 for each stage beyond Drums − 100 per unique wrong guess; scores stop at zero.</p>
        </div>
      )}
      {!solo && game.groupMode === 'competitive' && (
        <div className="bandle-scoreboard" aria-label="Player scores">
          <span className="eyebrow">SCORES</span>
          {players.map((player) => <div key={player.id}><strong>{player.name}</strong><span>{player.score}</span></div>)}
        </div>
      )}
      {game.groupMode === 'cooperative' && <div className="bandle-team-score"><span>TEAM SCORE</span><strong>{totalScore}</strong></div>}
      {resolved && !solo && game.phase === 'reveal' && (
        <button className="primary wide bandle-next-round" type="button" disabled={!isHost || !connected} onClick={() => onAction({ type: 'next' })}>
          {isHost ? 'Next song →' : 'Waiting for the host'}
        </button>
      )}
      {solo && resolved && (
        <div className="bandle-solo-actions">
          <button className="primary" type="button" onClick={() => onAction({ type: 'next' })}>Next song →</button>
          <span>Session score <strong>{totalScore}</strong></span>
        </div>
      )}
      {!resolved && <p className="bandle-potential">Score if correct now: <strong>{potential}</strong></p>}
    </section>
  )
}

export default function BandleSolo() {
  const { tracks, error: catalogError, loading: catalogLoading } = useBandleCatalog()
  const [mode, setMode] = useState('layered')
  const [songOptions, setSongOptions] = useState(() => ({ ...DEFAULT_BANDLE_FILTERS }))
  const [sessionId, setSessionId] = useState('')
  const [game, setGame] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [countNeedsRetry, setCountNeedsRetry] = useState(false)
  const pendingStartRequest = useRef(null)
  const matchingTracks = useMemo(() => filterBandleTracks(tracks, songOptions), [tracks, songOptions])
  async function start(nextMode = mode) {
    setLoading(true)
    setError('')
    try {
      pendingStartRequest.current = updatePendingStartRequest(pendingStartRequest.current, {
        mode: nextMode,
        songOptions,
        createEventId: createPlayEventId,
      })
      const request = pendingStartRequest.current
      const response = await fetch(`${serverUrl}/api/bandle/solo/start`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: request.mode,
          songOptions: request.songOptions,
          eventId: request.eventId,
        }),
      })
      const body = await response.json()
      if (!response.ok) throw Error(body.error || 'Could not start Bandle.')
      setSessionId(body.sessionId)
      setGame(body)
      setMode(request.mode)
      setSongOptions(request.songOptions)
      pendingStartRequest.current = updatePendingStartRequest(pendingStartRequest.current, {
        completed: true,
        countRecorded: body.playCountRecorded === true,
        createEventId: createPlayEventId,
      })
      setCountNeedsRetry(body.playCountRecorded !== true)
    } catch (cause) {
      setError(cause.message)
    } finally {
      setLoading(false)
    }
  }
  async function action(data) {
    if (!sessionId) return
    try {
      const response = await fetch(`${serverUrl}/api/bandle/solo/${encodeURIComponent(sessionId)}/action`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const body = await response.json()
      if (!response.ok) throw Error(body.error || 'That action could not be completed.')
      setGame(body)
    } catch (cause) {
      setError(cause.message)
    }
  }
  if (game) {
    return (
      <div className="bandle-page">
        <BandleRound game={game} catalog={tracks} onAction={action} totalScore={game.totalScore} solo />
        {countNeedsRetry && (
          <div role="status" className="error">
            <p>The play count could not be saved yet. Your game is active; retrying will not start another game. Save the count before changing audio mode.</p>
            <button type="button" disabled={loading} onClick={() => start()}>
              {loading ? 'Retrying count save…' : 'Retry count save'}
            </button>
          </div>
        )}
        {isBandleAudioModeChangeAllowed({ phase: game.phase, countNeedsRetry }) && (
          <button className="text-button" onClick={() => { setSessionId(''); setGame(null) }}>
            Change audio mode
          </button>
        )}
        {error && <p role="alert" className="error">{error}</p>}
      </div>
    )
  }
  return (
    <div className="bandle-page">
      <div className="bandle-home-heading">
        <div className="eyebrow">DAILY LAYERED MUSIC GAME</div>
        <h1>Can you name that tune?</h1>
        <p>Hear the song one instrument at a time or build the mix as you go. Wrong guesses do not stop playback.</p>
      </div>
      <ModePicker value={mode} onChange={setMode} />
      <h2>Pick artists and genres</h2>
      <MusicFilterGroup
        label="Genres"
        allLabel="All genres"
        items={[...new Set(tracks.flatMap((track) => track.genres || []))].sort()}
        selected={songOptions.genres}
        onChange={(genres) => setSongOptions((current) => ({ ...current, genres }))}
      />
      <MusicFilterGroup
        label="Artists"
        allLabel="All artists"
        items={[...new Set(tracks.map((track) => track.artist))].sort()}
        selected={songOptions.artists}
        onChange={(artists) => setSongOptions((current) => ({ ...current, artists }))}
      />
      <div className="bandle-role-legend" aria-label="Stem order">
        {BANDLE_ROLES.map((role, index) => <span key={role}><small>{index + 1}</small>{ROLE_LABELS[role]}</span>)}
      </div>
      <div className="bandle-score-note">
        <strong>Scoring</strong><p>1,000 points minus 150 for each stage after Drums and 100 per unique wrong guess. Replay and pause do not change score. Previous never restores points.</p>
      </div>
      {(catalogError || error) && <p role="alert" className="error">{error || catalogError}</p>}
      {catalogLoading && <p role="status">Loading the private Bandle catalog…</p>}
      {!catalogLoading && !catalogError && !tracks.length && <p role="status">No audited Bandle-ready songs are available on this server.</p>}
      <button className="primary wide" disabled={loading || !matchingTracks.length} onClick={() => start()}>
        {loading ? 'Starting…' : `Play solo · ${matchingTracks.length} songs →`}
      </button>
    </div>
  )
}

export function BandleLobby({ room, action, connected }) {
  const { tracks, loading } = useBandleCatalog()
  const host = room.hostId === room.me
  const matchingTracks = filterBandleTracks(tracks, room.bandleOptions)
  const artists = room.bandleOptions?.artists || []
  const genres = room.bandleOptions?.genres || []
  const musicFilterSummary = [
    artists.length ? `Artists: ${artists.join(', ')}` : '',
    genres.length ? `Genres: ${genres.join(', ')}` : '',
  ].filter(Boolean).join(' · ') || 'All artists and genres'
  return (
    <div className="bandle-lobby">
      <div className="eyebrow">BANDLE ROOM</div>
      <h2>Set the sound.</h2>
      <p>{room.players.length} players · {loading ? 'Loading catalog…' : `${matchingTracks.length} matching songs`} · at least two players to start.</p>
      <fieldset className="bandle-lobby-settings" disabled={!host || !connected}>
        <legend>Audio mode</legend>
        <ModePicker value={room.bandleMode} onChange={(bandleMode) => action({ type: 'bandle-settings', bandleMode })} label="Choose room audio mode" />
        <legend>Group mode</legend>
        <GroupModePicker value={room.songMode} onChange={(groupMode) => action({ type: 'bandle-settings', groupMode })} />
      </fieldset>
      <p className="hint">Round pool · {musicFilterSummary}</p>
      <p className="bandle-score-note">1,000 − 150 for each stage beyond Drums − 100 per unique wrong guess. Competitive scores are individual; cooperative score is shared.</p>
      <button className="primary wide" disabled={!host || !connected || room.players.length < 2 || !matchingTracks.length} onClick={() => action({ type: 'start' })}>
        {host ? 'Start Bandle →' : 'Waiting for the host'}
      </button>
    </div>
  )
}

export function BandleLive({ room, action, connected }) {
  const { tracks } = useBandleCatalog()
  return (
    <BandleRound
      key={`${room.code}-${room.game?.roundId || 'lobby'}-${room.me}`}
      game={room.game}
      catalog={tracks}
      players={room.players}
      onAction={action}
      connected={connected}
      totalScore={room.game?.totalScore || 0}
      isHost={room.hostId === room.me}
    />
  )
}
