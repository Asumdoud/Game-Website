import TimedRouteView from './TimedRoute'
import { displayBestTime, readRouteBestTimes } from './best-times'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { trafficPuzzle, trafficMoves, trafficTime, trafficBoardSizes, createTrafficRun, advanceTraffic, restoreTrafficRun } from '../../../shared/traffic-rules.mjs'
import { isFreshRunId } from '../game-start-boundaries.mjs'
import { reportPlayStart } from '../play-counts.mjs'
import { syncTrafficBackground } from './traffic-background.mjs'
import { canStartTrafficMove, createTrafficMotion, finishTrafficMotion, shouldClearTrafficPending, syncTrafficMotion } from './traffic-motion.mjs'
import './traffic.css'
import './traffic-motion.css'

const storageKey = 'afterhours-traffic-run-v1'
const inputModes = [
  { id: 'drag', label: 'Drag + arrow keys' },
  { id: 'buttons', label: 'Tap arrow buttons' },
  { id: 'wasd', label: 'WASD + arrow buttons' },
]
const carColors = ['#67c9bd', '#f2b765', '#8da8ee', '#d98eb1', '#84c888', '#bb94df', '#ed806f', '#7db9dc', '#e0a267', '#8ac8a4', '#bf9a77']

function read(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
function store(key, data) { try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* Optional. */ } }

function usePageBackgrounded() {
  const [backgrounded, setBackgrounded] = useState(() => typeof document !== 'undefined' && (document.hidden || (document.hasFocus && !document.hasFocus())))
  useEffect(() => {
    const update = () => setBackgrounded(document.hidden || (document.hasFocus && !document.hasFocus()))
    document.addEventListener('visibilitychange', update)
    window.addEventListener('blur', update)
    window.addEventListener('focus', update)
    update()
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('blur', update)
      window.removeEventListener('focus', update)
    }
  }, [])
  return backgrounded
}

function Board({ run, onMove, disabled, controlMode, onControlMode, motionPaused = false }) {
  const size = run.boardSize ?? 6
  const puzzle = trafficPuzzle(run.puzzleIds[Math.min(run.stage, 2)], size)
  const [selected, setSelected] = useState('R'), [offset, setOffset] = useState(0)
  const [pendingRevision, setPendingRevision] = useState(null)
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [motion, setMotion] = useState(() => createTrafficMotion(run.board, run.revision, puzzle.id, run.pausedAt !== null || motionPaused))
  const drag = useRef(null), boardRef = useRef(null), motionRef = useRef(motion)
  const pendingRevisionRef = useRef(null), pendingVisualStart = useRef(null), previousSnapshotBoard = useRef(run.board)
  const wasBackgrounded = useRef(motionPaused)
  const chosen = puzzle.cars.find((car) => car.id === selected) ?? puzzle.cars[0]
  const index = puzzle.cars.indexOf(chosen)
  const canMove = !disabled && canStartTrafficMove(motion, run.revision, pendingRevision)
  const legal = canMove ? trafficMoves(puzzle, run.board, selected) : []
  const renderBoard = motion.active?.toBoard ?? motion.board
  const tileSize = () => boardRef.current?.getBoundingClientRect().width / size || 0

  function replaceMotion(next) {
    if (next === motionRef.current) return
    motionRef.current = next
    setMotion(next)
  }

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return undefined
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])

  useLayoutEffect(() => {
    const snapshotChanged = run.board !== previousSnapshotBoard.current
    const pending = pendingVisualStart.current
    const usePendingStart = pending
      && run.revision === pending.revision + 1
      && puzzle.cars.some((car, carIndex) => car.id === pending.carId && run.board[carIndex] === pending.to)
    const shouldPause = run.pausedAt !== null || motionPaused
    const resumedFromBackground = wasBackgrounded.current && !motionPaused
    const current = motionRef.current
    const next = reducedMotion && current.active
      ? createTrafficMotion(run.board, run.revision, puzzle.id, shouldPause)
      : syncTrafficMotion(current, puzzle, run.board, run.revision, Date.now(), {
        durationMs: reducedMotion ? 0 : 320,
        fromPosition: usePendingStart ? pending.position : undefined,
        paused: shouldPause,
        snapToBoard: resumedFromBackground,
      })
    wasBackgrounded.current = motionPaused
    if (usePendingStart) pendingVisualStart.current = null
    replaceMotion(next)
    if (shouldClearTrafficPending({
      pendingRevision: pendingRevisionRef.current,
      revision: run.revision,
      snapshotChanged,
    })) {
      pendingRevisionRef.current = null
      pendingVisualStart.current = null
      setPendingRevision(null)
    }
    previousSnapshotBoard.current = run.board
  }, [run.board, run.revision, run.pausedAt, puzzle, reducedMotion, motionPaused])

  function clearPending(result) {
    if (shouldClearTrafficPending({
      pendingRevision: pendingRevisionRef.current,
      revision: run.revision,
      result,
    })) {
      pendingRevisionRef.current = null
      pendingVisualStart.current = null
      setPendingRevision(null)
    }
  }

  function moveVehicle(carId, to, revision = run.revision, visualPosition) {
    if (disabled || !canStartTrafficMove(motionRef.current, revision, pendingRevisionRef.current)) return
    const car = puzzle.cars.find((vehicle) => vehicle.id === carId)
    if (!car || !trafficMoves(puzzle, run.board, carId).includes(to)) return
    pendingRevisionRef.current = revision
    setPendingRevision(revision)
    if (Number.isFinite(visualPosition)) {
      pendingVisualStart.current = { carId, to, revision, position: visualPosition }
    }
    onMove(carId, to, revision, clearPending)
  }

  function pointerDown(event, car, carIndex) {
    if (!canMove || controlMode !== 'drag') return
    setSelected(car.id)
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: car.id, axis: car.axis, start: car.axis === 'h' ? event.clientX : event.clientY, pos: run.board[carIndex], revision: run.revision }
  }
  function destination(event) {
    const active = drag.current
    const delta = ((active.axis === 'h' ? event.clientX : event.clientY) - active.start) / tileSize()
    const options = [active.pos, ...trafficMoves(puzzle, run.board, active.id)]
    const minimum = Math.min(...options), maximum = Math.max(...options)
    const visualPosition = Math.max(minimum, Math.min(maximum, active.pos + delta))
    const to = options.reduce((best, candidate) => Math.abs(candidate - visualPosition) < Math.abs(best - visualPosition) ? candidate : best, active.pos)
    return { to, delta, visualPosition }
  }
  function pointerMove(event) {
    if (!drag.current || !tileSize() || !canMove) return
    const { visualPosition } = destination(event)
    setOffset((visualPosition - drag.current.pos) * tileSize())
  }
  function pointerUp(event) {
    if (!drag.current) return
    const active = drag.current, { to, delta, visualPosition } = destination(event)
    drag.current = null
    setOffset(0)
    if (Math.abs(delta) > .15 && to !== active.pos) moveVehicle(active.id, to, active.revision, visualPosition)
  }
  function moveSelected(direction) {
    const to = run.board[index] + direction
    if (legal.includes(to)) moveVehicle(selected, to, run.revision)
    else if (selected === 'R' && direction > 0 && legal.includes(size)) moveVehicle('R', size, run.revision)
  }
  function moveByKey(event, car, carIndex) {
    const arrows = car.axis === 'h'
      ? { ArrowLeft: -1, ArrowRight: 1 }
      : { ArrowUp: -1, ArrowDown: 1 }
    const wasd = car.axis === 'h'
      ? { a: -1, d: 1, A: -1, D: 1 }
      : { w: -1, s: 1, W: -1, S: 1 }
    const direction = event.key.startsWith('Arrow') || controlMode !== 'wasd' ? arrows[event.key] : wasd[event.key]
    if (!direction) return
    event.preventDefault()
    if (!canMove) return
    const destinations = trafficMoves(puzzle, run.board, car.id)
    const to = run.board[carIndex] + direction
    if (destinations.includes(to)) moveVehicle(car.id, to, run.revision)
    else if (car.id === 'R' && direction > 0 && destinations.includes(size)) moveVehicle('R', size, run.revision)
  }

  const laneStyle = chosen.axis === 'h'
    ? { left: 0, top: `${chosen.lane * 100 / size}%`, width: '100%', height: `${100 / size}%` }
    : { left: `${chosen.lane * 100 / size}%`, top: 0, width: `${100 / size}%`, height: '100%' }

  return <div className="traffic-play-area">
    <div className={`traffic-board-frame size-${size}`}>
      <div className="traffic-board-heading"><span>PARKING LOT</span><span>{size} × {size} GRID</span></div>
      <div className="traffic-board" ref={boardRef} tabIndex={0} onKeyDown={(event) => moveByKey(event, chosen, index)} role="group" aria-label={`${size} by ${size} traffic puzzle`} style={{ '--traffic-grid': size }}>
        <div className="traffic-lane" style={{ top: `${puzzle.cars[0].lane * 100 / size}%`, height: `${100 / size}%` }} />
        <div className="traffic-selected-lane" style={laneStyle} />
        {puzzle.blocks.map((square) => <div key={square} className="traffic-block" aria-label={`Fixed blocker row ${Math.floor(square / size) + 1} column ${square % size + 1}`} style={{ left: `${square % size * 100 / size}%`, top: `${Math.floor(square / size) * 100 / size}%`, width: `${100 / size}%`, height: `${100 / size}%` }}><span>✳</span></div>)}
        {puzzle.cars.map((car, carIndex) => {
          const row = car.axis === 'h' ? car.lane : run.board[carIndex]
          const column = car.axis === 'h' ? run.board[carIndex] : car.lane
          const renderPosition = renderBoard[carIndex] ?? run.board[carIndex]
          const transition = motion.active?.carIndex === carIndex ? motion.active : null
          const delta = transition ? transition.fromPosition - transition.toPosition : 0
          const dx = transition && car.axis === 'h' ? `${delta / car.length * 100}%` : '0%'
          const dy = transition && car.axis === 'v' ? `${delta / car.length * 100}%` : '0%'
          const isTarget = car.id === 'R'
          return <button key={car.id} className={`traffic-car ${isTarget ? 'target' : ''} ${car.axis === 'v' ? 'vertical' : ''} ${selected === car.id ? 'chosen' : ''} ${controlMode === 'drag' ? 'draggable' : ''}`}
            style={{ left: `${(car.axis === 'h' ? renderPosition : car.lane) * 100 / size}%`, top: `${(car.axis === 'v' ? renderPosition : car.lane) * 100 / size}%`, width: `${(car.axis === 'h' ? car.length : 1) * 100 / size}%`, height: `${(car.axis === 'v' ? car.length : 1) * 100 / size}%`, '--car-tone': isTarget ? '#f07866' : carColors[carIndex % carColors.length], '--car-index': carIndex, '--traffic-dx': dx, '--traffic-dy': dy, animationName: transition ? (transition.id % 2 ? 'traffic-slide-b' : 'traffic-slide-a') : 'none', animationDuration: transition ? `${transition.durationMs}ms` : '0ms', animationDelay: '0ms', animationTimingFunction: 'cubic-bezier(.18,.88,.27,1.12)', animationFillMode: 'both', animationPlayState: motion.paused ? 'paused' : 'running', translate: selected === car.id && offset ? (car.axis === 'h' ? `${offset}px 0` : `0 ${offset}px`) : undefined }}
            disabled={disabled} aria-pressed={selected === car.id} aria-label={`${isTarget ? 'Target car' : `Vehicle ${car.id}`}, ${car.axis === 'h' ? 'horizontal' : 'vertical'}, row ${row + 1}, column ${column + 1}`}
            onClick={() => { setSelected(car.id); boardRef.current?.focus() }} onPointerDown={(event) => pointerDown(event, car, carIndex)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { drag.current = null; setOffset(0) }}
            onAnimationEnd={(event) => {
              if (event.target !== event.currentTarget || !event.animationName.startsWith('traffic-slide-')) return
              replaceMotion(finishTrafficMotion(motionRef.current, motion.active?.id, Date.now()))
            }}>
            <span className="traffic-car-body"><i className="traffic-glass front" /><span className="traffic-car-roof"><b>{isTarget ? 'EXIT' : car.id}</b></span><i className="traffic-glass rear" /></span>
          </button>
        })}
        <span className="traffic-exit" aria-hidden="true" style={{ top: `${puzzle.cars[0].lane * 100 / size}%`, height: `${100 / size}%` }}><span>EXIT</span><b>›</b></span>
      </div>
      <div className="traffic-lot-caption"><span>ONE WAY OUT</span><span>DRAG ALONG THE LANE</span></div>
    </div>
    <div className="traffic-control-panel">
      <label className="traffic-input-choice">Input<select value={controlMode} onChange={(event) => onControlMode(event.target.value)}>
        {inputModes.map((mode) => <option key={mode.id} value={mode.id}>{mode.label}</option>)}
      </select></label>
      <div className="traffic-move-controls" role="group" aria-label="Selected vehicle controls">
        <span className="traffic-selected-label"><small>SELECTED VEHICLE</small><strong>{selected === 'R' ? 'Target car' : `Vehicle ${selected}`}</strong></span>
        <button disabled={!canMove || !legal.includes(run.board[index] - 1)} onClick={() => moveSelected(-1)} aria-label={`Move ${selected} ${chosen.axis === 'h' ? 'left' : 'up'}`}>{chosen.axis === 'h' ? '←' : '↑'}</button>
        <button disabled={!canMove || (!legal.includes(run.board[index] + 1) && !(selected === 'R' && legal.includes(size)))} onClick={() => moveSelected(1)} aria-label={`Move ${selected} ${chosen.axis === 'h' ? 'right' : 'down'}`}>{chosen.axis === 'h' ? '→' : '↓'}</button>
        <button className="primary traffic-free-car" disabled={!canMove || !trafficMoves(puzzle, run.board, 'R').includes(size)} onClick={() => moveVehicle('R', size, run.revision)}>Free target <span>→</span></button>
      </div>
    </div>
  </div>
}

function RunView({ run, controlMode, onControlMode, motionPaused = false, ...props }) {
  const size = run.boardSize ?? 6
  return <TimedRouteView {...props} run={run} gameId={`traffic-${size}`} legacyKey={size === 6 ? 'afterhours-traffic-best' : undefined} title="Find the open lane." finishedTitle="The road is yours." eyebrow="CLEAR A LITTLE SPACE" instructions={`Drag vehicles along their lanes, choose one and tap an arrow, or use ${controlMode === 'wasd' ? 'WASD' : 'the arrow keys'}. Clear the target’s row to the right. Striped squares stay fixed.`} board={<Board key={`${run.seed}-${run.stage}-${size}`} run={run} onMove={props.onMove} disabled={(!props.connected && props.connected !== undefined) || motionPaused || run.pausedAt !== null} controlMode={controlMode} onControlMode={onControlMode} motionPaused={motionPaused} />} />
}

export default function TrafficSolo() {
  const [restoredSession] = useState(() => {
    const restored = restoreTrafficRun(read(storageKey))
    const backgrounded = typeof document !== 'undefined' && (document.hidden || (document.hasFocus && !document.hasFocus()))
    return syncTrafficBackground(restored, false, backgrounded, Date.now())
  })
  const [run, setRun] = useState(restoredSession.run)
  const autoPaused = useRef(restoredSession.autoPaused)
  const [error, setError] = useState(''), [boardSize, setBoardSize] = useState(() => run?.boardSize ?? 6), [controlMode, setControlMode] = useState('drag')
  const runRef = useRef(run)
  const legacyKey = boardSize === 6 ? 'afterhours-traffic-best' : undefined
  const routeBest = readRouteBestTimes(`traffic-${boardSize}`, legacyKey).total
  useEffect(() => {
    if (!run) return
    store(storageKey, run)
  }, [run])
  useEffect(() => {
    runRef.current = run
  }, [run])
  useEffect(() => {
    const pageIsBackgrounded = () => document.hidden || (document.hasFocus && !document.hasFocus())
    const synchronizeBackground = (backgrounded) => {
      const current = runRef.current
      const next = syncTrafficBackground(current, autoPaused.current, backgrounded, Date.now())
      autoPaused.current = next.autoPaused
      if (next.run !== current) {
        runRef.current = next.run
        setRun(next.run)
      }
    }
    const pause = () => {
      if (pageIsBackgrounded()) synchronizeBackground(true)
    }
    const resume = () => {
      if (!pageIsBackgrounded()) synchronizeBackground(false)
    }
    const visibility = () => document.hidden ? pause() : resume()
    window.addEventListener('blur', pause)
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('blur', pause)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
  function start() {
    autoPaused.current = false
    setError('')
    const nextRun = createTrafficRun(crypto.randomUUID(), Date.now(), boardSize)
    runRef.current = nextRun
    setRun(nextRun)
    if (isFreshRunId(run?.seed, nextRun.seed))
      void reportPlayStart({ gameId: 'traffic-solo', eventId: nextRun.seed })
  }
  function act(data, onSettled) {
    try {
      const next = advanceTraffic(run, data)
      runRef.current = next; setRun(next); setError(''); onSettled?.(true)
    } catch (error) { setError(error.message); onSettled?.(false) }
  }
  return <>
    {!run ? <><div className="eyebrow">SOLO · THREE STAGE RUN</div><h1>Traffic Jam</h1><p>Get the red car through three parking lots. Slide vehicles along their lanes, move around fixed bollards, and clear the exit lane. Your total time is the score.</p>
      <div className="traffic-start-settings">
        <label>Board size<select value={boardSize} onChange={(event) => setBoardSize(Number(event.target.value))}>{trafficBoardSizes.map((size) => <option key={size} value={size}>{size} × {size}{size === 6 ? ' · Classic' : ''}</option>)}</select></label>
        <span>More rows and columns bring extra vehicles. Each board has a verified route.</span>
      </div>
      <p className="hint">Best for {boardSize} × {boardSize} · {displayBestTime(routeBest)}</p><button className="primary" onClick={start}>Play three stages →</button></>
      : <RunView run={run} controlMode={controlMode} onControlMode={setControlMode} onMove={(carId, to, _revision, onSettled) => act({ type: 'traffic-move', carId, to }, onSettled)} onReset={() => act({ type: 'traffic-reset' })} onPause={() => act({ type: 'traffic-pause' })} onResume={() => act({ type: 'traffic-resume' })}><button onClick={start}>{run.finishedAt !== null ? 'Play another route →' : 'Abandon run & start a new route'}</button></RunView>}
    {error && <p className="notice" role="alert">{error}</p>}
  </>
}

export function TrafficLobby({ room, action, connected }) {
  const host = room.me === room.hostId
  const size = room.trafficBoardSize ?? 6
  return <>
    <div className="eyebrow">PICK YOUR LANE</div><h2>Clear the way, together.</h2>
    <p>Three original sliding-car puzzles. Everyone starts together on the same route. The server validates every move and keeps the clock.</p>
    <fieldset className="lobby-settings" disabled={!connected || !host}><legend>Route settings</legend>
      <label>Play mode<select value={room.trafficMode} onChange={(event) => action({ type: 'traffic-options', mode: event.target.value })}><option value="competitive">Race · individual boards</option><option value="cooperative">Co-op · one shared board</option></select></label>
      <label>Board size<select value={size} onChange={(event) => action({ type: 'traffic-options', boardSize: Number(event.target.value) })}>{trafficBoardSizes.map((board) => <option key={board} value={board}>{board} × {board}{board === 6 ? ' · Classic' : ''}</option>)}</select></label>
    </fieldset>
    <p>{room.trafficMode === 'cooperative' ? 'Everyone can move cars on the same board. Moves arriving on an outdated board are rejected; choose again after it updates.' : 'Solve your own boards. Lowest total server time wins; opponents’ moves stay private. Finishing early lets you watch their progress.'}</p>
    <p className="hint">Each stage uses a solvable {size} × {size} board.</p>
    <button className="primary wide" disabled={!connected || !host || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : 'Start all three stages →' : 'Waiting for the host'}</button>
  </>
}

export function TrafficLive({ room, action, connected }) {
  const g = room.game, run = g.run
  const [controlMode, setControlMode] = useState('drag')
  const backgrounded = usePageBackgrounded()
  const send = (data, revision = run.revision, onSettled) => action({ ...data, revision, matchId: g.matchId }, onSettled)
  const standings = [...g.standings].sort((a, b) => (a.elapsed ?? Infinity) - (b.elapsed ?? Infinity) || b.stage - a.stage)
  return <RunView run={run} controlMode={controlMode} onControlMode={setControlMode} motionPaused={backgrounded} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onMove={(carId, to, revision, onSettled) => send({ type: 'traffic-move', carId, to }, revision, onSettled)} onReset={() => send({ type: 'traffic-reset' })} onPause={() => send({ type: 'traffic-pause' })} onResume={() => send({ type: 'traffic-resume' })}>
    <h3>{g.mode === 'cooperative' ? 'Shared route · crew contributions' : 'The race'}</h3>
    {g.mode === 'cooperative' ? <p>Everyone can move cars on the same board, and any connected player can pause or resume it. Resetting never stops the shared timer. Your crew has made {run.moves} {run.moves === 1 ? 'slide' : 'slides'}, including contributions from players who have left.</p> : <><p>Pause freezes only your race clock; opponents continue.</p><ol className="traffic-splits">{standings.map((entry) => <li key={entry.playerId}><span>{room.players.find((player) => player.id === entry.playerId)?.name}{entry.playerId === room.me ? ' (you)' : ''}</span><strong>{entry.done ? trafficTime(entry.elapsed) : `Stage ${entry.stage + 1} / 3`}</strong></li>)}</ol></>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{standings.filter((standing) => standing.elapsed === standings[0].elapsed).map((standing) => room.players.find((player) => player.id === standing.playerId)?.name).join(' & ')} wins the route!</p>}
  </RunView>
}
