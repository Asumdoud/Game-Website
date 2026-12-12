import TimedRouteView from './TimedRoute'
import { displayBestTime, readRouteBestTimes, routeRecordKey } from './best-times'
import RouteSetup from './RouteSetup'
import { routeOptionsAction, routeProgressLabel } from './multiplayer-route.mjs'
import { useEffect, useRef, useState } from 'react'
import { trafficPuzzle, trafficMoves, trafficTime, trafficBoardSizes, createTrafficRun, advanceTraffic, restoreTrafficRun } from '../../../shared/traffic-rules.mjs'
import './traffic.css'

const storageKey = 'afterhours-traffic-run-v1'
const inputModes = [
  { id: 'drag', label: 'Drag + arrow keys' },
  { id: 'buttons', label: 'Tap arrow buttons' },
  { id: 'wasd', label: 'WASD + arrow buttons' },
]
const carColors = ['#67c9bd', '#f2b765', '#8da8ee', '#d98eb1', '#84c888', '#bb94df', '#ed806f', '#7db9dc', '#e0a267', '#8ac8a4', '#bf9a77']

function read(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
function store(key, data) { try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* Optional. */ } }

function Board({ run, onMove, disabled, controlMode, onControlMode }) {
  const size = run.boardSize ?? 6
  const puzzle = trafficPuzzle(run.puzzleIds[Math.min(run.stage, 2)], size)
  const [selected, setSelected] = useState('R'), [offset, setOffset] = useState(0)
  const drag = useRef(null), boardRef = useRef(null)
  const chosen = puzzle.cars.find((car) => car.id === selected) ?? puzzle.cars[0]
  const index = puzzle.cars.indexOf(chosen)
  const legal = disabled ? [] : trafficMoves(puzzle, run.board, selected)
  const tileSize = () => boardRef.current?.getBoundingClientRect().width / size || 0

  function pointerDown(event, car, carIndex) {
    if (disabled || controlMode !== 'drag') return
    setSelected(car.id)
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: car.id, axis: car.axis, start: car.axis === 'h' ? event.clientX : event.clientY, pos: run.board[carIndex], revision: run.revision }
  }
  function destination(event) {
    const active = drag.current
    const delta = ((active.axis === 'h' ? event.clientX : event.clientY) - active.start) / tileSize()
    const options = [active.pos, ...trafficMoves(puzzle, run.board, active.id)]
    let desired = active.pos + Math.round(delta)
    const activeCar = puzzle.cars.find((car) => car.id === active.id)
    if (active.id === 'R' && desired > size - activeCar.length && options.includes(size)) desired = size
    const to = options.reduce((best, candidate) => Math.abs(candidate - desired) < Math.abs(best - desired) ? candidate : best, active.pos)
    return { to, delta }
  }
  function pointerMove(event) {
    if (!drag.current || !tileSize()) return
    const { to } = destination(event)
    setOffset((to - drag.current.pos) * tileSize())
  }
  function pointerUp(event) {
    if (!drag.current) return
    const active = drag.current, { to, delta } = destination(event)
    drag.current = null
    setOffset(0)
    if (Math.abs(delta) > .15 && to !== active.pos) onMove(active.id, to, active.revision)
  }
  function moveSelected(direction) {
    const to = run.board[index] + direction
    if (legal.includes(to)) onMove(selected, to, run.revision)
    else if (selected === 'R' && direction > 0 && legal.includes(size)) onMove('R', size, run.revision)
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
    const destinations = trafficMoves(puzzle, run.board, car.id)
    const to = run.board[carIndex] + direction
    if (destinations.includes(to)) onMove(car.id, to, run.revision)
    else if (car.id === 'R' && direction > 0 && destinations.includes(size)) onMove('R', size, run.revision)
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
          const isTarget = car.id === 'R'
          return <button key={car.id} className={`traffic-car ${isTarget ? 'target' : ''} ${car.axis === 'v' ? 'vertical' : ''} ${selected === car.id ? 'chosen' : ''} ${controlMode === 'drag' ? 'draggable' : ''}`}
            style={{ left: `${column * 100 / size}%`, top: `${row * 100 / size}%`, width: `${(car.axis === 'h' ? car.length : 1) * 100 / size}%`, height: `${(car.axis === 'v' ? car.length : 1) * 100 / size}%`, '--car-tone': isTarget ? '#f07866' : carColors[carIndex % carColors.length], '--car-index': carIndex, translate: selected === car.id && offset ? (car.axis === 'h' ? `${offset}px 0` : `0 ${offset}px`) : undefined }}
            disabled={disabled} aria-pressed={selected === car.id} aria-label={`${isTarget ? 'Target car' : `Vehicle ${car.id}`}, ${car.axis === 'h' ? 'horizontal' : 'vertical'}, row ${row + 1}, column ${column + 1}`}
            onClick={() => { setSelected(car.id); boardRef.current?.focus() }} onPointerDown={(event) => pointerDown(event, car, carIndex)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { drag.current = null; setOffset(0) }}>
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
        <button disabled={disabled || !legal.includes(run.board[index] - 1)} onClick={() => moveSelected(-1)} aria-label={`Move ${selected} ${chosen.axis === 'h' ? 'left' : 'up'}`}>{chosen.axis === 'h' ? '←' : '↑'}</button>
        <button disabled={disabled || (!legal.includes(run.board[index] + 1) && !(selected === 'R' && legal.includes(size)))} onClick={() => moveSelected(1)} aria-label={`Move ${selected} ${chosen.axis === 'h' ? 'right' : 'down'}`}>{chosen.axis === 'h' ? '→' : '↓'}</button>
        <button className="primary traffic-free-car" disabled={disabled || !trafficMoves(puzzle, run.board, 'R').includes(size)} onClick={() => onMove('R', size, run.revision)}>Free target <span>→</span></button>
      </div>
    </div>
  </div>
}

function RunView({ run, controlMode, onControlMode, ...props }) {
  const size = run.boardSize ?? 6
  return <TimedRouteView {...props} run={run} gameId={`traffic-${size}`} legacyKey={size === 6 ? 'afterhours-traffic-best' : undefined} title="Find the open lane." finishedTitle="The road is yours." eyebrow="CLEAR A LITTLE SPACE" instructions={`Drag vehicles along their lanes, choose one and tap an arrow, or use ${controlMode === 'wasd' ? 'WASD' : 'the arrow keys'}. Clear the target’s row to the right. Striped squares stay fixed.`} board={<Board key={`${run.seed}-${run.stage}-${size}`} run={run} onMove={props.onMove} disabled={!props.connected && props.connected !== undefined} controlMode={controlMode} onControlMode={onControlMode} />} />
}

export default function TrafficSolo() {
  const [solo, setSolo] = useState(() => {
    const run = restoreTrafficRun(read(storageKey))
    return {
      run,
      routeSettings: run ? { startStage: run.startStage ?? 0, routeLength: run.routeLength ?? run.puzzleIds.length } : { startStage: 0, routeLength: 3 },
      boardSize: run?.boardSize ?? 6,
      setupOpen: false,
    }
  })
  const [error, setError] = useState(''), [controlMode, setControlMode] = useState('drag')
  const { run, routeSettings, boardSize, setupOpen } = solo
  const legacyKey = boardSize === 6 ? 'afterhours-traffic-best' : undefined
  const routeBest = readRouteBestTimes(`traffic-${boardSize}`, legacyKey, routeRecordKey({ ...routeSettings, boardSize })).total
  useEffect(() => {
    if (!run) return
    store(storageKey, run)
  }, [run])
  function start() {
    setError('')
    setSolo((state) => ({ ...state, run: createTrafficRun(crypto.randomUUID(), Date.now(), { ...state.routeSettings, boardSize: state.boardSize }), setupOpen: false }))
  }
  function act(data) {
    try {
      const next = advanceTraffic(run, data)
      setSolo((state) => ({ ...state, run: next })); setError('')
    } catch (error) { setError(error.message) }
  }
  return <>
    {!run || setupOpen ? <div className="traffic-solo-setup">
      <div className="eyebrow">SOLO · ROUTE SETUP</div><h1>Traffic Jam</h1>
      <p>Get the red car through {routeSettings.routeLength} parking {routeSettings.routeLength === 1 ? 'lot' : 'lots'}. Slide vehicles along their lanes, move around fixed bollards, and clear the exit lane. Your total time is the score.</p>
      <RouteSetup startStage={routeSettings.startStage} routeLength={routeSettings.routeLength} onChange={(next) => setSolo((state) => ({ ...state, routeSettings: next }))} />
      <div className="traffic-start-settings">
        <label>Board size<select value={boardSize} onChange={(event) => setSolo((state) => ({ ...state, boardSize: Number(event.target.value) }))}>{trafficBoardSizes.map((size) => <option key={size} value={size}>{size} × {size}{size === 6 ? ' · Classic' : ''}</option>)}</select></label>
        <span>More rows and columns bring extra vehicles. Each board has a verified route.</span>
      </div>
      <p className="hint">Best for {boardSize} × {boardSize} · {routeSettings.routeLength}-stage route · {displayBestTime(routeBest)}</p>
      {run && <p className="hint">Your current route remains saved until you start the replacement.</p>}
      <button className="primary" onClick={start}>Start {routeSettings.routeLength} {routeSettings.routeLength === 1 ? 'stage' : 'stages'} →</button>
      {run && <button className="text-button" onClick={() => setSolo((state) => ({ ...state, setupOpen: false }))}>Return to current run</button>}
    </div> : <RunView run={run} controlMode={controlMode} onControlMode={setControlMode} onMove={(carId, to) => act({ type: 'traffic-move', carId, to })} onReset={() => act({ type: 'traffic-reset' })}><button onClick={() => setSolo((state) => ({ ...state, setupOpen: true }))}>{run.finishedAt !== null ? 'Play another route →' : 'Abandon run & change route'}</button></RunView>}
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
    <RouteSetup startStage={room.routeOptions.startStage} routeLength={room.routeOptions.routeLength} disabled={!connected || !host} onChange={(next) => action(routeOptionsAction('traffic-options', next))} />
    <p>{room.trafficMode === 'cooperative' ? 'Everyone can move cars on the same board. Moves arriving on an outdated board are rejected; choose again after it updates.' : 'Solve your own boards. Lowest total server time wins; opponents’ moves stay private. Finishing early lets you watch their progress.'}</p>
    <p className="hint">Each stage uses a solvable {size} × {size} board.</p>
    <button className="primary wide" disabled={!connected || !host || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : `Start ${room.routeOptions.routeLength} ${room.routeOptions.routeLength === 1 ? 'stage' : 'stages'} →` : 'Waiting for the host'}</button>
  </>
}

export function TrafficLive({ room, action, connected }) {
  const g = room.game, run = g.run
  const [controlMode, setControlMode] = useState('drag')
  const send = (data, revision = run.revision) => action({ ...data, revision, matchId: g.matchId })
  const standings = [...g.standings].sort((a, b) => (a.elapsed ?? Infinity) - (b.elapsed ?? Infinity) || b.stage - a.stage)
  return <RunView run={run} controlMode={controlMode} onControlMode={setControlMode} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onMove={(carId, to, revision) => send({ type: 'traffic-move', carId, to }, revision)} onReset={() => send({ type: 'traffic-reset' })}>
    <h3>{g.mode === 'cooperative' ? 'Shared route · crew contributions' : 'The race'}</h3>
    {g.mode === 'cooperative' ? <p>Everyone can move cars on the same board. Resetting never stops the shared timer. Your crew has made {run.moves} {run.moves === 1 ? 'slide' : 'slides'}, including contributions from players who have left.</p> : <ol className="traffic-splits">{standings.map((entry) => <li key={entry.playerId}><span>{room.players.find((player) => player.id === entry.playerId)?.name}{entry.playerId === room.me ? ' (you)' : ''}</span><strong className="multiplayer-route-progress">{entry.done ? `${routeProgressLabel(run, entry.stage)} · ${trafficTime(entry.elapsed)}` : routeProgressLabel(run, entry.stage)}</strong></li>)}</ol>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{standings.filter((standing) => standing.elapsed === standings[0].elapsed).map((standing) => room.players.find((player) => player.id === standing.playerId)?.name).join(' & ')} wins the route!</p>}
  </RunView>
}
