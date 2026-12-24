import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { isSuccessfulFreshAudioStart } from '../game-start-boundaries.mjs'
import { createPlayEventId, reportPlayStart } from '../play-counts.mjs'
import {
  advanceRun,
  chartKey,
  createRun,
  practiceChart,
  pressLane,
  releaseLane,
  rhythmSummary,
  validateChart,
} from '../../../shared/rhythm-rules.mjs'
import AnimatedNumber from '../club/AnimatedNumber'
import { formatTime } from '../../../shared/media-rules.mjs'
const serverUrl =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? location.origin : 'http://localhost:3001')
const keys = ['D', 'F', 'J', 'K'],
  keyCodes = ['KeyD', 'KeyF', 'KeyJ', 'KeyK']
function practiceAudio() {
  const rate = 22050,
    length = 24,
    samples = rate * length,
    buffer = new ArrayBuffer(44 + samples * 2),
    view = new DataView(buffer)
  function word(offset, value) {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  word(0, 'RIFF')
  view.setUint32(4, 36 + samples * 2, true)
  word(8, 'WAVE')
  word(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  word(36, 'data')
  view.setUint32(40, samples * 2, true)
  const values = new Float32Array(samples)
  for (const note of practiceChart.notes) {
    const duration = note.duration || 0.12,
      start = Math.floor(note.time * rate),
      end = Math.min(samples, start + Math.floor((duration + 0.06) * rate)),
      frequency = [220, 330, 440, 660][note.lane]
    for (let i = start; i < end; i++) {
      const t = (i - start) / rate,
        envelope =
          Math.min(1, t / 0.008) *
          Math.min(1, (duration + 0.06 - t) / 0.06) *
          Math.exp(-t / (note.duration ? 2 : 0.05))
      values[i] += 0.16 * Math.sin(2 * Math.PI * frequency * t) * envelope
    }
  }
  for (let i = 0; i < samples; i++)
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, values[i])) * 32767, true)
  return new Blob([buffer], { type: 'audio/wav' })
}
function readSaved(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
export default function RhythmPlus() {
  const audio = useRef(null),
    arena = useRef(null),
    urls = useRef([]),
    selectionVersion = useRef(0),
    runRef = useRef(null),
    recordStarts = useRef(new Map()),
    recordNotes = useRef([]),
    pressed = useRef(new Set()),
    audioUpload = useRef(null),
    chartUpload = useRef(null)
  const [track, setTrack] = useState(null),
    [chart, setChart] = useState(practiceChart),
    [run, setRun] = useState(null),
    [phase, setPhase] = useState('ready'),
    [clock, setClock] = useState(0),
    [duration, setDuration] = useState(0),
    [offset, setOffset] = useState(0),
    [approach, setApproach] = useState(2.5),
    [upscroll, setUpscroll] = useState(false),
    [volume, setVolume] = useState(0.7),
    [active, setActive] = useState([]),
    [message, setMessage] = useState(''),
    [showEditor, setShowEditor] = useState(false),
    [newTime, setNewTime] = useState('2'),
    [newLane, setNewLane] = useState('0'),
    [newHold, setNewHold] = useState('0'),
    [library, setLibrary] = useState([]),
    [selectedTrack, setSelectedTrack] = useState(''),
    [best, setBest] = useState(null)
  const summary = run ? rhythmSummary(run) : null,
    busy = ['playing', 'recording'].includes(phase)
  function updateRun(next) {
    runRef.current = next
    setRun(next)
  }
  function storeChart(next, saveKey = track?.saveKey) {
    setChart(next)
    setBest(readSaved(chartKey(next)))
    if (saveKey) {
      try {
        localStorage.setItem(saveKey, JSON.stringify(next))
      } catch {}
    }
  }
  function selectPractice() {
    selectionVersion.current++
    audio.current.pause()
    const url = URL.createObjectURL(practiceAudio())
    urls.current.push(url)
    setTrack({ name: practiceChart.title, artist: practiceChart.artist, url })
    setSelectedTrack('')
    setDuration(0)
    storeChart(practiceChart, null)
    setPhase('ready')
    setClock(0)
    setMessage(
      'Original timing-practice track. Tap D F J K; hold long notes through to their release.',
    )
    updateRun(null)
  }
  async function selectLibrary(id) {
    const version = ++selectionVersion.current
    audio.current.pause()
    const t = library.find((t) => t.id === id)
    if (!t) return
    setSelectedTrack(id)
    setTrack({ ...t, url: `${serverUrl}/api/library/audio/${id}`, saveKey: `rhythm-chart-${id}` })
    storeChart(validateChart({ version: 1, title: t.name, artist: t.artist, notes: [] }), null)
    setDuration(0)
    setMessage('Loading chart…')
    setPhase('ready')
    setClock(0)
    updateRun(null)
    const saved = readSaved(`rhythm-chart-${id}`)
    try {
      if (saved) {
        storeChart(validateChart(saved), null)
        setMessage('Loaded your saved chart.')
      } else {
        const r = await fetch(`${serverUrl}/api/library/chart/${id}`, { credentials: 'include' })
        if (!r.ok) throw Error()
        const next = validateChart(await r.json())
        if (version !== selectionVersion.current) return
        storeChart(next, null)
        setMessage('Loaded a playable automatic draft. Open the editor to refine its notes.')
      }
    } catch {
      if (version !== selectionVersion.current) return
      storeChart(validateChart({ version: 1, title: t.name, artist: t.artist, notes: [] }), null)
      setMessage('No chart yet. Record one by playing along, or import a chart.')
      setShowEditor(true)
    }
  }
  useEffect(() => {
    let live = true
    fetch(`${serverUrl}/api/library/tracks`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { tracks: [] }))
      .then((data) => {
        if (live) setLibrary(data.tracks || [])
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  useEffect(
    () => () => {
      audio.current?.pause()
      urls.current.forEach((url) => URL.revokeObjectURL(url))
    },
    [],
  )
  useEffect(() => {
    if (audio.current) audio.current.volume = volume
  }, [volume])
  function recordRelease(lane) {
    const start = recordStarts.current.get(lane)
    if (start === undefined) return
    const length = Math.max(0, audio.current.currentTime - start)
    recordStarts.current.delete(lane)
    recordNotes.current.push({ lane, time: start, duration: length >= 0.18 ? length : 0 })
    setChart((c) => ({ ...c, notes: [...recordNotes.current].sort((a, b) => a.time - b.time) }))
  }
  function down(lane) {
    if (pressed.current.has(lane) || !busy) return
    pressed.current.add(lane)
    setActive([...pressed.current])
    if (phase === 'recording') recordStarts.current.set(lane, audio.current.currentTime)
    else updateRun(pressLane(runRef.current, lane, audio.current.currentTime - offset / 1000))
  }
  function up(lane) {
    pressed.current.delete(lane)
    setActive([...pressed.current])
    if (phase === 'recording') recordRelease(lane)
    else if (phase === 'playing')
      updateRun(releaseLane(runRef.current, lane, audio.current.currentTime - offset / 1000))
  }
  function pause() {
    audio.current.pause()
    if (phase === 'recording') {
      finishRecording()
      return
    }
    setPhase('paused')
    pressed.current.clear()
    setActive([])
  }

  async function play(restart = true) {
    if (!track || !chart.notes.length) return
    setMessage('')
    try {
      if (restart) {
        const checked = validateChart(chart)
        const end = Math.max(...checked.notes.map((n) => n.time + n.duration))
        if (duration && end > duration + 0.135)
          throw Error(
            'Some notes extend past this audio. Edit the chart or choose its matching recording.',
          )
        audio.current.currentTime = 0
        setClock(0)
        updateRun(createRun(checked))
      }
      pressed.current.clear()
      setActive([])
      await audio.current.play()
      setPhase('playing')
      arena.current?.focus()
      if (isSuccessfulFreshAudioStart({ succeeded: true, resuming: !restart }))
        void reportPlayStart({ gameId: 'rhythm-plus', eventId: createPlayEventId() })
    } catch (e) {
      setMessage(e.message || 'Press play again to enable audio.')
      setPhase('ready')
    }
  }
  async function startRecording() {
    if (!track) return
    audio.current.pause()
    audio.current.currentTime = 0
    recordNotes.current = []
    recordStarts.current.clear()
    pressed.current.clear()
    setChart((c) => ({ ...c, notes: [] }))
    updateRun(null)
    setClock(0)
    setMessage(
      'Recording: press and release D F J K in time. A long press becomes a hold note. Stop to save the chart.',
    )
    try {
      await audio.current.play()
      setPhase('recording')
      arena.current?.focus()
      if (isSuccessfulFreshAudioStart({ succeeded: true, resuming: false }))
        void reportPlayStart({ gameId: 'rhythm-plus', eventId: createPlayEventId() })
    } catch {
      setMessage('Press record again to enable audio.')
    }
  }
  function finishRecording() {
    for (const lane of recordStarts.current.keys()) recordRelease(lane)
    audio.current.pause()
    pressed.current.clear()
    setActive([])
    try {
      storeChart(validateChart({ ...chart, notes: recordNotes.current }))
      setMessage(`Recorded ${recordNotes.current.length} notes. Your chart is ready to play.`)
    } catch (e) {
      setMessage(e.message)
    }
    setPhase('ready')
    setShowEditor(true)
  }
  function finish() {
    if (phase === 'recording') {
      finishRecording()
      return
    }
    if (!runRef.current) return
    const final = advanceRun(runRef.current, duration + 1)
    updateRun(final)
    setPhase('finished')
    pressed.current.clear()
    setActive([])
    const result = rhythmSummary(final),
      key = chartKey(chart),
      old = readSaved(key)
    if (!old || result.score > old.score) {
      try {
        localStorage.setItem(key, JSON.stringify(result))
      } catch {}
      setBest(result)
    }
  }
  function reset() {
    audio.current.pause()
    audio.current.currentTime = 0
    setClock(0)
    setPhase('ready')
    updateRun(null)
    pressed.current.clear()
    setActive([])
  }
  function fileAudio(file) {
    selectionVersion.current++
    if (!file) return
    audio.current.pause()
    const url = URL.createObjectURL(file)
    urls.current.push(url)
    const saveKey = `rhythm-chart-${file.name}-${file.size}`,
      saved = readSaved(saveKey)
    setTrack({ name: file.name, artist: 'Local recording', url, saveKey })
    setDuration(0)
    setSelectedTrack('')
    setPhase('ready')
    setClock(0)
    updateRun(null)
    try {
      storeChart(
        saved
          ? validateChart(saved)
          : validateChart({ version: 1, title: file.name.replace(/\.[^.]+$/, ''), notes: [] }),
        null,
      )
      setMessage(
        saved
          ? 'Restored the saved chart for this file.'
          : 'Record a chart by playing along, or import one.',
      )
      setShowEditor(!saved)
    } catch (e) {
      setMessage(e.message)
    }
  }
  async function importChart(file) {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      setMessage('Chart files must be smaller than 2 MB.')
      return
    }
    try {
      const next = validateChart(JSON.parse(await file.text()))
      storeChart(next)
      reset()
      setMessage(`Imported ${next.notes.length} notes. Choose the matching audio before playing.`)
    } catch (e) {
      setMessage(e.message)
    }
  }
  function exportChart() {
    const blob = new Blob([JSON.stringify(validateChart(chart), null, 2)], {
        type: 'application/json',
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement('a')
    a.href = url
    a.download = `${chart.title.replace(/[^a-zA-Z0-9_-]/g, '-')}.rhythm.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  function addNote(e) {
    e.preventDefault()
    try {
      storeChart(
        validateChart({
          ...chart,
          notes: [
            ...chart.notes,
            { lane: Number(newLane), time: Number(newTime), duration: Number(newHold) },
          ],
        }),
      )
      setMessage('Note added.')
    } catch (e) {
      setMessage(e.message)
    }
  }
  const onFrame = useEffectEvent(() => {
    const time = audio.current.currentTime
    setClock(time)
    if (phase === 'playing') {
      const next = advanceRun(runRef.current, time - offset / 1000)
      if (next !== runRef.current) updateRun(next)
    }
  })
  const onKeyDown = useEffectEvent((e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
    const lane = keyCodes.indexOf(e.code)
    if (lane >= 0) {
      e.preventDefault()
      if (!e.repeat) down(lane)
    } else if (e.code === 'Space') {
      e.preventDefault()
      pause()
    }
  })
  const onKeyUp = useEffectEvent((e) => {
    const lane = keyCodes.indexOf(e.code)
    if (lane >= 0) {
      e.preventDefault()
      up(lane)
    }
  })
  const onVisibility = useEffectEvent(() => {
    if (document.hidden) pause()
  })
  const onBlur = useEffectEvent(() => pause())
  useEffect(() => {
    if (!busy) return
    let frame
    function tick() {
      onFrame()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [busy])
  const chartTime = clock - offset / 1000,
    last = run?.last,
    visible = chart.notes
      .map((n, i) => ({ ...n, index: i }))
      .filter((n) => n.time + n.duration >= chartTime - 0.4 && n.time <= chartTime + approach + 0.2)
  return (
    <div className="rhythm-game">
      <audio
        ref={audio}
        src={track?.url}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={finish}
        onError={() =>
          setMessage('The recording could not play. Choose a supported file or another club track.')
        }
      />
      <div className="section-title">
        <div>
          <div className="eyebrow">RHYTHM PLUS · ORIGINAL IMPLEMENTATION</div>
          <h1>Find your rhythm.</h1>
        </div>
        <span className="pill">D · F · J · K</span>
      </div>
      <p>
        Hit the line on the beat. Hold long notes, then release at the tail. Use the four keys or
        touch the lanes. Background music stays paused while you’re here.
      </p>
      <div className="rhythm-setup">
        <button onClick={selectPractice} disabled={busy}>
          Original practice track
        </button>
        <label>
          Club track
          <select
            aria-label="Rhythm club track"
            value={selectedTrack}
            disabled={busy}
            onChange={(e) => selectLibrary(e.target.value)}
          >
            <option value="">Choose a recording</option>
            {library.map((t) => (
              <option key={t.id} value={t.id}>
                {t.artist} · {t.name}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy} onClick={() => audioUpload.current.click()}>
          Load local audio
        </button>
        <input
          ref={audioUpload}
          hidden
          type="file"
          accept="audio/*,.opus,.flac"
          onChange={(e) => fileAudio(e.target.files[0])}
        />
        <button disabled={busy} onClick={() => chartUpload.current.click()}>
          Import chart
        </button>
        <input
          ref={chartUpload}
          hidden
          type="file"
          accept=".json"
          onChange={(e) => importChart(e.target.files[0])}
        />
      </div>
      {track && (
        <p className="rhythm-track">
          <strong>{chart.title}</strong> · {track.artist} · {chart.notes.length} notes
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <div className="rhythm-layout">
        <div>
          <div
            ref={arena}
            className={`rhythm-arena ${upscroll ? 'upscroll' : ''}`}
            tabIndex="0"
            role="application"
            aria-label="Rhythm playfield. D F J K activate the four lanes."
          >
            <div className="rhythm-lanes">
              {keys.map((key, lane) => (
                <div key={key} className={`rhythm-lane ${active.includes(lane) ? 'active' : ''}`}>
                  <span>{key}</span>
                </div>
              ))}
            </div>
            <div className="rhythm-hitline" style={{ top: upscroll ? '16%' : '84%' }} />
            {visible.map((n) => {
              const state = run?.states[n.index],
                done = state && (state.tail ? state.tail !== 'pending' : state.head !== 'pending')
              if (done) return null
              const y = upscroll
                ? 16 + ((n.time - chartTime) * 80) / approach
                : 84 - ((n.time - chartTime) * 80) / approach
              return (
                <div
                  key={n.index}
                  className={`rhythm-note lane-${n.lane} ${n.duration ? 'hold-note' : ''} ${state?.head && state.head !== 'pending' ? 'holding' : ''}`}
                  style={{
                    left: `${n.lane * 25 + 2}%`,
                    top: `${upscroll ? y : y - (n.duration * 80) / approach}%`,
                    height: n.duration ? `${(n.duration * 80) / approach}%` : '12px',
                  }}
                />
              )
            })}
            {last && Math.abs(chartTime - last.time) < 0.6 && (
              <div key={`${last.time}-${last.lane}`} className={`rhythm-judgment ${last.result}`}>
                {last.result.toUpperCase()}
                {last.delta != null && (
                  <small>
                    {last.delta >= 0 ? '+' : ''}
                    {Math.round(last.delta * 1000)} ms
                  </small>
                )}
              </div>
            )}
            {!busy && (
              <div className="rhythm-overlay">
                {phase === 'finished'
                  ? 'Nice session.'
                  : phase === 'paused'
                    ? 'Paused'
                    : track
                      ? 'Ready for the next beat.'
                      : 'Choose a track to begin.'}
              </div>
            )}
          </div>
          <div className="rhythm-touch">
            {keys.map((key, lane) => (
              <button
                key={key}
                aria-label={`Rhythm lane ${key}`}
                className={active.includes(lane) ? 'active' : ''}
                disabled={!busy}
                onPointerDown={(e) => {
                  e.preventDefault()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  down(lane)
                }}
                onPointerUp={(e) => {
                  up(lane)
                  if (e.currentTarget.hasPointerCapture(e.pointerId))
                    e.currentTarget.releasePointerCapture(e.pointerId)
                }}
                onPointerCancel={() => up(lane)}
              >
                {key}
              </button>
            ))}
          </div>
          <div className="game-controls">
            {busy ? (
              <button className="primary" onClick={pause}>
                {phase === 'recording' ? 'Stop recording' : 'Pause'}
              </button>
            ) : (
              <button
                className="primary"
                disabled={!track || !chart.notes.length}
                onClick={() => play(phase !== 'paused')}
              >
                {phase === 'paused' ? 'Resume' : 'Play chart'}
              </button>
            )}
            <button disabled={!track} onClick={reset}>
              Restart
            </button>
            <button disabled={!track || busy} onClick={startRecording}>
              Record new chart
            </button>
            <button
              aria-expanded={showEditor}
              disabled={busy}
              onClick={() => setShowEditor((v) => !v)}
            >
              Chart editor
            </button>
          </div>
        </div>
        <aside className="rhythm-score">
          <div className="eyebrow">YOUR SESSION</div>
          <strong><AnimatedNumber value={run?.score || 0} /></strong>
          <p>
            Score · {formatTime(clock)} / {formatTime(duration)}
          </p>
          <dl>
            <dt>Combo</dt>
            <dd>{run?.combo || 0}</dd>
            <dt>Best combo</dt>
            <dd>{run?.bestCombo || 0}</dd>
            <dt>Accuracy</dt>
            <dd>{summary?.accuracy.toFixed(1) || '100.0'}%</dd>
            {['perfect', 'great', 'good', 'miss'].map((j) => (
              <div key={j}>
                <dt>{j}</dt>
                <dd>{run?.counts[j] || 0}</dd>
              </div>
            ))}
          </dl>
          {phase === 'finished' && (
            <p className="notice">
              {summary.ghosts} extra presses · Average timing {Math.round(summary.meanOffsetMs)} ms.{' '}
              {best && `Chart best: ${best.score.toLocaleString()}.`}
            </p>
          )}
          <label>
            Audio offset: {offset} ms
            <input
              aria-label="Rhythm audio offset"
              type="range"
              min="-300"
              max="300"
              step="5"
              disabled={busy}
              value={offset}
              onChange={(e) => setOffset(Number(e.target.value))}
            />
          </label>
          <label>
            Approach: {approach}s
            <input
              aria-label="Note approach time"
              type="range"
              min="1"
              max="4"
              step="0.25"
              value={approach}
              onChange={(e) => setApproach(Number(e.target.value))}
            />
          </label>
          <label>
            Volume
            <input
              aria-label="Rhythm volume"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={upscroll}
              onChange={(e) => setUpscroll(e.target.checked)}
            />{' '}
            Upscroll
          </label>
          <p className="hint">
            Perfect ±45 ms · Great ±90 ms · Good ±135 ms. Holds score both press and release. Extra
            presses break combo and reduce accuracy.
          </p>
        </aside>
      </div>
      {showEditor && !busy && (
        <section className="rhythm-editor">
          <h2>Your chart, your groove.</h2>
          <p>
            Record by playing along, or add timed notes below. Chart JSON can be shared with
            friends; include the matching audio separately.
          </p>
          <label>
            Chart title
            <input
              aria-label="Chart title"
              maxLength="100"
              value={chart.title}
              onChange={(e) => storeChart({ ...chart, title: e.target.value })}
            />
          </label>
          <form className="rhythm-note-form" onSubmit={addNote}>
            <label>
              Time (s)
              <input
                aria-label="New note time"
                type="number"
                min="0"
                max="7200"
                step="0.01"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
              />
            </label>
            <label>
              Lane
              <select
                aria-label="New note lane"
                value={newLane}
                onChange={(e) => setNewLane(e.target.value)}
              >
                {keys.map((k, i) => (
                  <option key={k} value={i}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hold (s)
              <input
                aria-label="New note hold duration"
                type="number"
                min="0"
                max="60"
                step="0.01"
                value={newHold}
                onChange={(e) => setNewHold(e.target.value)}
              />
            </label>
            <button disabled={!track}>Add note</button>
          </form>
          <button disabled={!chart.notes.length} onClick={exportChart}>
            Export chart JSON
          </button>
          <div className="chart-note-list">
            {chart.notes.map((n, i) => (
              <div key={i}>
                <span>
                  {n.time.toFixed(2)}s · {keys[n.lane]}
                  {n.duration ? ` · Hold ${n.duration.toFixed(2)}s` : ' · Tap'}
                </span>
                <button
                  aria-label={`Delete note ${i + 1}`}
                  onClick={() =>
                    storeChart({ ...chart, notes: chart.notes.filter((_, j) => i !== j) })
                  }
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
