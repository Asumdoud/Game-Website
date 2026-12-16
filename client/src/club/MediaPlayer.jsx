import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatTime } from '../../../shared/media-rules.mjs'
import { ClubIcon } from './ClubIcon'
const serverUrl =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? location.origin : 'http://localhost:3001')
export default function MediaPlayer({ open, onToggle, exclusive }) {
  const audio = useRef(null),
    fileInput = useRef(null),
    blobUrls = useRef([]),
    exclusiveRef = useRef(exclusive),
    wantPlay = useRef(false)
  const [tracks, setTracks] = useState([]),
    [index, setIndex] = useState(0),
    [playing, setPlaying] = useState(false),
    [position, setPosition] = useState(0),
    [duration, setDuration] = useState(0),
    [volume, setVolume] = useState(0.65),
    [shuffle, setShuffle] = useState(false),
    [repeat, setRepeat] = useState(false),
    [source, setSource] = useState('queue'),
    [query, setQuery] = useState(''),
    [library, setLibrary] = useState([]),
    [message, setMessage] = useState(''),
    [loading, setLoading] = useState(false)
  const track = tracks[index]
  useEffect(() => {
    let active = true
    async function startLobbyRadio() {
      try {
        const response = await fetch(`${serverUrl}/api/library/tracks`, {
          credentials: 'include',
          cache: 'no-store',
        })
        const body = await response.json()
        if (!response.ok) throw Error(body.error || 'Could not load lobby music.')
        if (!active) return
        const catalog = Array.isArray(body.tracks) ? body.tracks : []
        setLibrary(catalog)
        if (!catalog.length) {
          setMessage('No lobby tracks are available yet.')
          return
        }
        let previousId = null
        try { previousId = localStorage.getItem('afterhours-last-radio-track') } catch {}
        const choices = catalog.length > 1 ? catalog.filter((item) => item.id !== previousId) : catalog
        const first = choices[Math.floor(Math.random() * choices.length)]
        const remainder = catalog.filter((item) => item.id !== first.id)
        for (let i = remainder.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[remainder[i], remainder[j]] = [remainder[j], remainder[i]]
        }
        const queue = [first, ...remainder].map((item) => ({
          ...item,
          url: `${serverUrl}/api/library/audio/${encodeURIComponent(item.id)}`,
        }))
        setTracks(queue)
        setIndex(0)
        setSource('queue')
        setMessage('')
        try { localStorage.setItem('afterhours-last-radio-track', first.id) } catch {}
      } catch (error) {
        if (active) setMessage(error.message || 'Could not load lobby music.')
      }
    }
    startLobbyRadio()
    return () => { active = false }
  }, [])
  useLayoutEffect(() => {
    exclusiveRef.current = exclusive
    if (exclusive) {
      wantPlay.current = false
      audio.current?.pause()
    }
  }, [exclusive])
  useEffect(() => {
    const a = audio.current
    if (a) a.volume = volume
  }, [volume])
  useEffect(() => {
    const a = audio.current
    if (!a) return
    if (track && wantPlay.current && !exclusiveRef.current)
      a.play().catch(() => setMessage('Could not start lobby music. Check your browser audio settings and try again.'))
  }, [track])
  useEffect(() => () => blobUrls.current.forEach((url) => URL.revokeObjectURL(url)), [])
  async function play() {
    if (!track || exclusiveRef.current) return
    wantPlay.current = true
    try {
      await audio.current.play()
      if (exclusiveRef.current) audio.current.pause()
      else setMessage('')
    } catch {
      setMessage('Could not start lobby music. Check your browser audio settings and try again.')
    }
  }
  function choose(i) {
    wantPlay.current = true
    setIndex(i)
    if (i === index) play()
  }
  function advance(direction = 1) {
    if (!tracks.length) return
    wantPlay.current = true
    let next = (index + direction + tracks.length) % tracks.length
    if (shuffle && tracks.length > 1) {
      do next = Math.floor(Math.random() * tracks.length)
      while (next === index)
    }
    if (next === index) {
      audio.current.currentTime = 0
      play()
    } else setIndex(next)
  }
  function addFiles(files) {
    const added = [...files]
      .filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|wav|flac|opus)$/i.test(f.name),
      )
      .map((f) => {
        const url = URL.createObjectURL(f)
        blobUrls.current.push(url)
        return { id: url, name: f.name.replace(/\.[^.]+$/, ''), artist: 'Local file', url }
      })
    setTracks((v) => [...v, ...added])
    setSource('queue')
    setMessage(added.length ? '' : 'Choose an audio file.')
    if (fileInput.current) fileInput.current.value = ''
  }
  async function browse(e) {
    e?.preventDefault()
    setLoading(true)
    setMessage('')
    try {
      const r = await fetch(`${serverUrl}/api/library/tracks?q=${encodeURIComponent(query)}`, {
        credentials: 'include',
      })
      const body = await r.json()
      if (!r.ok) throw Error(body.error || 'Could not reach the club library.')
      setLibrary(body.tracks)
      if (!body.tracks.length) setMessage('No matching tracks.')
    } catch (e) {
      setMessage(e.message)
    } finally {
      setLoading(false)
    }
  }
  function addLibrary(t) {
    setTracks((v) => [
      ...v,
      { ...t, url: `${serverUrl}/api/library/audio/${encodeURIComponent(t.id)}` },
    ])
    setMessage(`Added “${t.name}” to your queue.`)
  }
  return (
    <section
      id="club-player"
      className={`media-player ${!open ? 'player-collapsed' : ''} ${exclusive ? 'player-hidden' : ''}`}
      aria-label="Universal media player"
      aria-hidden={exclusive}
    >
      <audio
        ref={audio}
        src={track?.url}
        preload="metadata"
        onEmptied={() => {
          setDuration(0)
          setPosition(0)
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)
          setPosition(0)
        }}
        onError={() => {
          if (track)
            setMessage('This track could not play. Try a different file or check the club library.')
        }}
        onEnded={() => {
          if (repeat) {
            audio.current.currentTime = 0
            play()
          } else if (index < tracks.length - 1 || shuffle) advance()
          else {
            wantPlay.current = false
            setPlaying(false)
          }
        }}
      />
      <div className="player-header">
        <div>
          <span className="eyebrow">Afterhours radio</span>
          <h2>{track?.name || 'Lobby music'}</h2>
          <p>{track?.artist || 'A soundtrack for your time in the club'}</p>
        </div>
        <button aria-label={open ? 'Collapse media player' : 'Expand media player'} title={open ? 'Collapse media player' : 'Expand media player'} onClick={onToggle}>
          <ClubIcon name={open ? 'chevron-down' : 'music'} size={18} />
        </button>
      </div>
      <div className="transport">
        <button aria-label="Previous track" disabled={!track} onClick={() => advance(-1)}>
          <ClubIcon name="skip-back" size={18} />
        </button>
        <button
          className="primary"
          aria-label={playing ? 'Pause music' : 'Play music'}
          disabled={!track || exclusive}
          onClick={() => {
            if (playing) {
              wantPlay.current = false
              audio.current.pause()
            } else play()
          }}
        >
          <ClubIcon name={playing ? 'pause' : 'play'} size={18} />
        </button>
        <button aria-label="Next track" disabled={!track} onClick={() => advance()}>
          <ClubIcon name="skip-forward" size={18} />
        </button>
        <label className="seek">
          <span>{formatTime(position)}</span>
          <input
            aria-label="Seek music"
            type="range"
            min="0"
            max={duration || 1}
            step="0.1"
            value={Math.min(position, duration || 1)}
            disabled={!duration}
            onChange={(e) => {
              audio.current.currentTime = Number(e.target.value)
              setPosition(Number(e.target.value))
            }}
          />
          <span>{formatTime(duration)}</span>
        </label>
      </div>
      <div className="player-expanded" hidden={!open}>
      <div className="player-options">
        <button aria-pressed={shuffle} onClick={() => setShuffle((v) => !v)}>
          <ClubIcon name="shuffle" size={16} />
          Shuffle
        </button>
        <button aria-pressed={repeat} onClick={() => setRepeat((v) => !v)}>
          <ClubIcon name="repeat" size={16} />
          Repeat track
        </button>
        <label>
          Volume{' '}
          <input
            aria-label="Music volume"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
        </label>
        <button onClick={() => fileInput.current.click()}><ClubIcon name="plus" size={16} /> Add audio files</button>
        <input
          ref={fileInput}
          type="file"
          accept="audio/*,.flac,.opus"
          multiple
          hidden
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>
      <div className="player-tabs">
        <button aria-pressed={source === 'queue'} onClick={() => setSource('queue')}>
          Queue ({tracks.length})
        </button>
        <button
          aria-pressed={source === 'jellyfin'}
          onClick={() => {
            setSource('jellyfin')
            if (!library.length) browse()
          }}
        >
          Club library
        </button>
      </div>
      {source === 'jellyfin' ? (
        <>
          <form className="inline-form" onSubmit={browse}>
            <input
              aria-label="Search club music"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs, artists, albums…"
            />
            <button disabled={loading}>{loading ? 'Searching…' : 'Search'}</button>
          </form>
          <div className="track-list">
            {library.map((t) => (
              <div key={t.id}>
                <span>
                  <b>{t.name}</b>
                  <small>
                    {t.artist}
                    {t.album ? ` · ${t.album}` : ''}
                  </small>
                </span>
                <button aria-label={`Add ${t.name} to queue`} onClick={() => addLibrary(t)}>
                  <ClubIcon name="plus" size={16} />
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="track-list">
          {tracks.length ? (
            tracks.map((t, i) => (
              <div key={`${t.id}-${i}`} className={i === index ? 'current-track' : ''}>
                <button
                  className="track-select"
                  onClick={() => choose(i)}
                  aria-current={i === index ? 'true' : undefined}
                >
                  <b>
                    {i === index && <ClubIcon name="music" size={14} />}
                    {t.name}
                  </b>
                  <small>{t.artist}</small>
                </button>
                <button
                  aria-label={`Remove ${t.name}`}
                  onClick={() => {
                    if (i === index) {
                      audio.current.pause()
                      wantPlay.current = false
                    }
                    setTracks((v) => v.filter((_, j) => i !== j))
                    setIndex((v) => Math.max(0, v - (i < v || i === tracks.length - 1 ? 1 : 0)))
                  }}
                >
                  <ClubIcon name="close" size={16} />
                </button>
              </div>
            ))
          ) : (
            <p className="empty-queue">
              Add audio files from your device or choose from the club library. Local files stay on
              this device. Your queue lasts until you close or reload this page.
            </p>
          )}
        </div>
      )}
      {message && (
        <p className="player-message" role="status">
          {message}
        </p>
      )}
      </div>
    </section>
  )
}
