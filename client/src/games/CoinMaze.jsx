import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { coinPuzzle, createCoinRun, advanceCoin, tickCoin, restoreCoinRun, resumeCoin } from '../../../shared/coin-rules.mjs'
import { coinInputDrainDue, coinSlidePath, coinTiming, createCoinInputBuffer } from '../../../shared/coin-board.mjs'
import { routeTime } from '../../../shared/staged-run.mjs'
import { displayBestTime, readRouteBestTimes, useRouteBestTimes } from './best-times'
import { useRouteClock } from './route-clock'
import { isFreshRunId } from '../game-start-boundaries.mjs'
import { reportPlayStart } from '../play-counts.mjs'
import './coin.css'
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Saving is optional. */ } }
const instructions = 'Swipe, use arrow keys / WASD, or tap a direction. Your first valid slide starts the clock and chase. Slide all the way to a wall and collect every coin. Keep moving: a chaser follows your shortest path. Getting caught resets this stage, never the clock.'
function CoinFace({ chaser = false }) {
  return <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill={chaser ? '#f16a65' : '#39a9e0'} stroke={chaser ? '#963b49' : '#12618f'} strokeWidth="3" /><ellipse cx="14" cy="17" rx="5" ry="5.5" fill="white" /><ellipse cx="26" cy="17" rx="5" ry="5.5" fill="white" /><circle cx="15" cy="17" r="2.5" fill="#163d61" /><circle cx="27" cy="17" r="2.5" fill="#163d61" /><path d={chaser ? 'M15 29Q20 24 25 29M9 10L18 13M22 13L31 10' : 'M16 27Q20 31 24 27'} fill="none" stroke={chaser ? '#963b49' : '#12618f'} strokeWidth="1.6" strokeLinecap="round" /></svg>
}
function CoinBoard({ run, onSlide, disabled, inputBuffer }) {
  const puzzle = coinPuzzle(run.puzzleIds[run.stage]), { size } = puzzle, b = run.board
  const swipe = useRef(null), timer = useRef(null)
  const mounted = useRef(false)
  const latest = useRef({ run, onSlide, disabled })
  const drainRef = useRef(() => {})
  const lastRevision = useRef(run.revision), lastMoveAt = useRef(b.lastMoveAt)
  const waiting = b.resetAt !== null || b.winAt !== null
  const inputState = useSyncExternalStore(inputBuffer.subscribe, inputBuffer.getSnapshot)
  const busy = inputState !== '0:0:0:0'
  const cancelDrain = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }, [])
  const scheduleDrain = useCallback(() => {
    cancelDrain()
    timer.current = window.setTimeout(() => { timer.current = null; drainRef.current() }, coinTiming.slide)
  }, [cancelDrain])
  const drain = useCallback(() => {
    if (timer.current !== null) return
    const current = latest.current, active = current.run, board = active.board
    if (current.disabled || board.resetAt !== null || board.winAt !== null) return
    const currentPuzzle = coinPuzzle(active.puzzleIds[active.stage])
    const next = inputBuffer.take(currentPuzzle, board, active.revision)
    if (next) current.onSlide(next.direction, next.revision, (result) => {
      if (!mounted.current) return
      if (result?.ok) {
        if (inputBuffer.confirm(next.revision)) scheduleDrain()
      } else if (result?.uncertain) {
        inputBuffer.clear()
        cancelDrain()
      } else {
        const error = String(result?.error || '')
        const waitForRevision = /board has changed|wall|reset or advance/i.test(error)
        const retryable = waitForRevision || /finish first/i.test(error)
        if (retryable) {
          inputBuffer.reject(next.revision, waitForRevision, latest.current.run.revision)
          if (!waitForRevision || latest.current.run.revision !== next.revision) scheduleDrain()
        } else {
          inputBuffer.clear()
          cancelDrain()
        }
      }
    })
  }, [cancelDrain, inputBuffer, scheduleDrain])
  useLayoutEffect(() => {
    latest.current = { run, onSlide, disabled }
    drainRef.current = drain
  }, [disabled, drain, onSlide, run])
  function slide(direction) {
    if (disabled || waiting) return
    if (inputBuffer.enqueue(direction)) drain()
  }
  useEffect(() => {
    if (disabled) {
      inputBuffer.clear()
      cancelDrain()
    } else if (waiting) {
      inputBuffer.clearQueue()
      cancelDrain()
    }
    const revisionChanged = run.revision !== lastRevision.current
    const movementTimeChanged = run.board.lastMoveAt !== lastMoveAt.current
    let bufferReleased = false
    if (revisionChanged) {
      bufferReleased = inputBuffer.acknowledge(run.revision)
      lastRevision.current = run.revision
    }
    const drainDue = coinInputDrainDue({
      disabled,
      waiting,
      lastMoveAt: run.board.lastMoveAt,
      revisionChanged,
      movementTimeChanged,
      bufferReleased,
      hasQueued: inputBuffer.hasQueued(),
    })
    if (run.board.lastMoveAt === null && lastMoveAt.current !== null && !drainDue) inputBuffer.clearQueue()
    if (drainDue) scheduleDrain()
    lastMoveAt.current = run.board.lastMoveAt
  }, [cancelDrain, disabled, inputBuffer, run.board.lastMoveAt, run.board.resetAt, run.board.winAt, run.revision, scheduleDrain, waiting])
  useEffect(() => {
    mounted.current = true
    function visibility() {
      if (document.hidden) { inputBuffer.clearQueue(); cancelDrain() }
    }
    document.addEventListener('visibilitychange', visibility)
    return () => { mounted.current = false; document.removeEventListener('visibilitychange', visibility); cancelDrain() }
  }, [cancelDrain, inputBuffer])
  useEffect(() => {
    function key(e) {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return
      const direction = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' }[e.key]
      if (direction) { e.preventDefault(); slide(direction) }
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  })
  const legal = disabled || waiting ? [] : ['up', 'left', 'down', 'right'].filter((d) => busy || coinSlidePath(puzzle, b.position, d).length)
  const style = (cell) => ({ left: `${cell % size * 100 / size}%`, top: `${Math.floor(cell / size) * 100 / size}%`, width: `${100 / size}%`, height: `${100 / size}%` })
  const walls = new Set(puzzle.walls), outline = []
  for (let cell = 0; cell < size * size; cell++) if (!walls.has(cell)) {
    const x = cell % size, y = Math.floor(cell / size)
    if (walls.has(cell - size)) outline.push(`M${x} ${y}h1`)
    if (walls.has(cell + size)) outline.push(`M${x} ${y + 1}h1`)
    if (walls.has(cell - 1)) outline.push(`M${x} ${y}v1`)
    if (walls.has(cell + 1)) outline.push(`M${x + 1} ${y}v1`)
  }
  return <>
    <div className={`coin-board ${b.resetAt !== null ? 'caught' : ''}`} role="group" aria-label={`Coin maze, 17 by 17. Runner row ${Math.floor(b.position / size) + 1} column ${b.position % size + 1}. ${b.remaining.length} coins left.`}
      onPointerDown={(e) => { if (!disabled) { e.currentTarget.setPointerCapture(e.pointerId); swipe.current = { x: e.clientX, y: e.clientY, revision: run.revision } } }}
      onPointerUp={(e) => {
        if (!swipe.current) return
        const { x, y, revision } = swipe.current; swipe.current = null
        const dx = e.clientX - x, dy = e.clientY - y
        if (revision !== run.revision || Math.max(Math.abs(dx), Math.abs(dy)) < 12) return
        slide(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up')
      }} onPointerCancel={() => { swipe.current = null }}>
      {puzzle.walls.map((cell) => <span key={cell} className="coin-wall" style={style(cell)} aria-hidden="true" />)}
      <svg className="coin-outline" viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><path d={outline.join('')} fill="none" stroke="#36558a" strokeWidth=".17" strokeLinejoin="round" strokeLinecap="round" /></svg>
      {b.remaining.map((cell) => <span key={cell} className="coin-dot" style={style(cell)} aria-hidden="true"><i /></span>)}
      <span className="coin-runner" style={style(b.position)} aria-hidden="true"><CoinFace /></span>
      {b.chaser !== null && <span className="coin-chaser" style={{ ...style(b.chaser), '--chase-ms': `${coinTiming.chase[run.stage]}ms` }} aria-hidden="true"><CoinFace chaser /></span>}
    </div>
    <div className="coin-status" role="status"><strong>{b.remaining.length} coins left</strong><span>{b.winAt !== null ? 'Stage clear!' : b.resetAt !== null ? 'Caught! Try again…' : b.chaser !== null ? 'Keep moving!' : run.startedAt === null ? 'First valid slide starts the clock and chase' : 'Slide to restart the chase'}</span><span>{run.deaths} {run.deaths === 1 ? 'catch' : 'catches'}</span></div>
    <div className="air-pad coin-pad" role="group" aria-label="Runner direction controls">{[['up', '↑'], ['left', '←'], ['down', '↓'], ['right', '→']].map(([d, icon]) => <button key={d} className={`air-${d}`} disabled={!legal.includes(d)} aria-label={`Slide ${d}`} onClick={() => slide(d)}>{icon}</button>)}</div>
  </>
}
function CoinRun({ run, onSlide, onReset, connected = true, serverNow, children }) {
  const clock = useRouteClock(serverNow), done = run.finishedAt !== null
  const records = useRouteBestTimes('coin-maze', run, 'afterhours-coin-best')
  const [inputBuffer] = useState(createCoinInputBuffer)
  const currentPuzzleId = run.puzzleIds[Math.min(run.stage, run.puzzleIds.length - 1)]
  const elapsed = run.startedAt === null ? 0 : (run.finishedAt ?? clock) - run.startedAt
  return <div className="coin-game"><h1>Coin Maze</h1><p className="coin-subtitle">Collect every coin while staying ahead of the chaser.</p><div className="coin-metrics"><div><strong>{run.stage + 1}/3</strong><small>STAGE</small></div><div><strong aria-label="Elapsed time">{routeTime(elapsed)}</strong><small>TIME</small></div></div>
    <p className="coin-records">Stage {Math.min(run.stage + 1, 3)} best · {displayBestTime(records.levels[currentPuzzleId])}<span>Route best · {displayBestTime(records.total)}</span></p>
    {done ? <p className="notice" role="status">All three puzzles cleared in {routeTime(run.finishedAt - run.startedAt)}.</p> : <><CoinBoard key={`${run.seed}-${run.stage}`} run={run} onSlide={onSlide} disabled={!connected} inputBuffer={inputBuffer} /><button className="coin-reset" disabled={!connected} onClick={() => { inputBuffer.clear(); onReset() }}>↶ Reset</button></>}
    <details className="coin-help"><summary>Controls & run details</summary><p>{instructions}</p><p>{run.moves} slides · route {run.seed.slice(0, 8)}. The clock continues through resets, reloads and time away. The next stage begins automatically.</p></details>
    <ol className="traffic-splits">{run.splits.map((split, i) => <li key={i}>Stage {i + 1}<strong>{routeTime(split.elapsed - (run.splits[i - 1]?.elapsed || 0))}</strong><span>Best · {displayBestTime(records.levels[run.puzzleIds[i]])}</span><span>{split.moves} moves</span></li>)}</ol>{children}</div>
}
function updated(state, run) {
  return { ...state, run }
}
export default function CoinSolo() {
  const [game, setGame] = useState(() => ({ run: restoreCoinRun(read('afterhours-coin-run-v1')) })), [error, setError] = useState('')
  const { run } = game
  const routeBest = readRouteBestTimes('coin-maze', 'afterhours-coin-best').total
  useEffect(() => { if (run) store('afterhours-coin-run-v1', run) }, [run])
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) return
      const now = Date.now()
      setGame((s) => { if (!s.run) return s; const result = tickCoin(s.run, now); return result.changed ? updated(s, result.run) : s })
    }, 50)
    function visibility() {
      const now = Date.now(), hidden = document.hidden
      setGame((s) => s.run ? updated(s, hidden ? tickCoin(s.run, now).run : resumeCoin(s.run, now)) : s)
    }
    document.addEventListener('visibilitychange', visibility)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visibility) }
  }, [])
  function start() {
    setError('')
    const next = createCoinRun(crypto.randomUUID())
    setGame((s) => ({ ...s, run: next }))
    if (isFreshRunId(run?.seed, next.seed))
      void reportPlayStart({ gameId: 'coin-solo', eventId: next.seed })
  }
  function action(data, onResult) {
    try {
      const next = advanceCoin(run, data)
      setGame(updated(game, next))
      setError('')
      onResult?.({ ok: true })
    } catch (e) {
      setError(e.message)
      onResult?.({ error: e.message })
    }
  }
  return <>
    {!run ? <div className="coin-game"><h1>Coin Maze</h1><p className="coin-subtitle">Collect every coin while staying ahead of the chaser.</p><div className="coin-metrics"><div><strong>1/3</strong><small>STAGE</small></div><div><strong>0:00.00</strong><small>TIME</small></div></div><p className="coin-records">Best route · {displayBestTime(routeBest)}</p><div className="coin-intro"><button className="coin-reset" onClick={start}>Play</button></div><p className="hint">{instructions} Three timed stages. Progress saves on this device.</p></div> : <CoinRun key={`${run.seed}:${run.stage}`} run={run} onSlide={(direction, _revision, onResult) => action({ type: 'coin-move', direction }, onResult)} onReset={() => action({ type: 'coin-reset' })}><button onClick={start}>{run.finishedAt !== null ? 'Play another route →' : 'Abandon run & start a new route'}</button></CoinRun>}
    <p className="hint">Solo pursuit pauses while this tab is hidden or closed; elapsed time continues. Live rooms keep chasing even when you disconnect.</p>
    {error && <p role="alert" className="notice">{error}</p>}
  </>
}
export function CoinLobby({ room, action, connected }) {
  const host = room.me === room.hostId
  return <><div className="eyebrow">A LITTLE GOLD RUSH</div><h2>Make every turn count.</h2><p>{instructions} Everyone starts the same three-stage route together.</p>
    <fieldset className="lobby-settings" disabled={!connected || !host}><legend>Play mode</legend><label>Mode<select value={room.coinMode} onChange={(e) => action({ type: 'coin-options', mode: e.target.value })}><option value="competitive">Race · individual mazes</option><option value="cooperative">Co-op · one shared runner</option></select></label></fieldset>
    <p>{room.coinMode === 'cooperative' ? 'One runner, one chaser. Work together with atomic moves; outdated actions are rejected. Player scores count contributed slides.' : 'Private boards on one shared route. The server runs each chaser and clock. Fastest total time wins.'} The chase continues while you are away.</p>
    <button className="primary wide" disabled={!host || !connected || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : 'Start all three stages →' : 'Waiting for the host'}</button>
  </>
}
export function CoinLive({ room, action, connected }) {
  const g = room.game, run = g.run
  const send = (data, revision = run.revision, onResult) => action({ ...data, revision, matchId: g.matchId }, onResult)
  const standings = [...g.standings].sort((a, b) => (a.elapsed ?? Infinity) - (b.elapsed ?? Infinity) || b.stage - a.stage)
  return <CoinRun key={`${run.seed}:${run.stage}`} run={run} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onSlide={(direction, revision, onResult) => send({ type: 'coin-move', direction }, revision, onResult)} onReset={() => send({ type: 'coin-reset' })}>
    <h3>{g.mode === 'cooperative' ? 'One runner · one crew' : 'The race'}</h3>
    {g.mode === 'cooperative' ? <p>{run.moves} crew slides and {run.deaths} {run.deaths === 1 ? 'catch' : 'catches'}, including players who have left. Player scores show their contributions.</p> : <ol className="traffic-splits">{standings.map((s) => <li key={s.playerId}><span>{room.players.find((p) => p.id === s.playerId)?.name}{s.playerId === room.me ? ' (you)' : ''}</span><strong>{s.done ? routeTime(s.elapsed) : `Stage ${s.stage + 1} / 3`}</strong></li>)}</ol>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{standings.filter((s) => s.elapsed === standings[0].elapsed).map((s) => room.players.find((p) => p.id === s.playerId)?.name).join(' & ')} wins the route!</p>}
  </CoinRun>
}
