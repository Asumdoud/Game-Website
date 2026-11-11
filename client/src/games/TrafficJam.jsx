import { useEffect, useRef, useState } from 'react'
import { trafficPuzzle, trafficMoves, trafficTime, createTrafficRun, advanceTraffic, restoreTrafficRun } from '../../../shared/traffic-rules.mjs'
import './traffic.css'

const storageKey = 'afterhours-traffic-run-v1'
function read(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
function store(key, data) { try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* Optional. */ } }
function Board({ run, onMove, disabled }) {
  const puzzle = trafficPuzzle(run.puzzleIds[Math.min(run.stage, 2)])
  const [selected, setSelected] = useState('R'), [offset, setOffset] = useState(0)
  const drag = useRef(null), boardRef = useRef(null)
  const chosen = puzzle.cars.find((c) => c.id === selected), index = puzzle.cars.indexOf(chosen)
  const legal = disabled ? [] : trafficMoves(puzzle, run.board, selected)
  function pointerDown(e, car, i) {
    if (disabled) return
    setSelected(car.id)
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: car.id, axis: car.axis, start: car.axis === 'h' ? e.clientX : e.clientY, pos: run.board[i], revision: run.revision }
  }
  function destination(e) {
    const d = drag.current
    const delta = ((d.axis === 'h' ? e.clientX : e.clientY) - d.start) / (boardRef.current.getBoundingClientRect().width / 6)
    const options = [d.pos, ...trafficMoves(puzzle, run.board, d.id)]
    let desired = d.pos + Math.round(delta)
    if (d.id === 'R' && desired > 4 && options.includes(6)) desired = 6
    return { to: options.reduce((best, to) => Math.abs(to - desired) < Math.abs(best - desired) ? to : best, d.pos), delta }
  }
  function pointerMove(e) {
    if (!drag.current) return
    const { to } = destination(e)
    setOffset((to - drag.current.pos) * (boardRef.current.getBoundingClientRect().width / 6))
  }
  function pointerUp(e) {
    if (!drag.current) return
    const d = drag.current, { to, delta } = destination(e)
    drag.current = null
    setOffset(0)
    if (Math.abs(delta) > .15 && to !== d.pos) onMove(d.id, to, d.revision)
  }
  function nudge(direction) {
    const to = run.board[index] + direction
    if (legal.includes(to)) onMove(selected, to, run.revision)
    else if (selected === 'R' && direction > 0 && legal.includes(6)) onMove('R', 6, run.revision)
  }
  return <>
    <div className="traffic-board" ref={boardRef} role="group" aria-label="Six by six traffic puzzle">
      <div className="traffic-lane" />
      {puzzle.blocks.map((square) => <div key={square} className="traffic-block" aria-label={`Fixed blocker row ${Math.floor(square / 6) + 1} column ${square % 6 + 1}`} style={{ left: `${square % 6 * 100 / 6}%`, top: `${Math.floor(square / 6) * 100 / 6}%` }} />)}
      {puzzle.cars.map((car, i) => <button key={car.id} className={`traffic-car ${car.id === 'R' ? 'target' : ''} ${car.axis === 'v' ? 'vertical' : ''} ${selected === car.id ? 'chosen' : ''}`}
        style={{ left: `${(car.axis === 'h' ? run.board[i] : car.lane) * 100 / 6}%`, top: `${(car.axis === 'h' ? car.lane : run.board[i]) * 100 / 6}%`, width: `${(car.axis === 'h' ? car.length : 1) * 100 / 6}%`, height: `${(car.axis === 'v' ? car.length : 1) * 100 / 6}%`, '--car-tone': ['#d6a67b', '#91b9b2', '#b7a1cf', '#95b3cc'][i % 4], translate: selected === car.id ? (car.axis === 'h' ? `${offset}px 0` : `0 ${offset}px`) : undefined }}
        disabled={disabled} aria-pressed={selected === car.id} aria-label={`${car.id === 'R' ? 'Target car' : `Vehicle ${car.id}`}, ${car.axis === 'h' ? 'horizontal' : 'vertical'}, row ${(car.axis === 'h' ? car.lane : run.board[i]) + 1}, column ${(car.axis === 'h' ? run.board[i] : car.lane) + 1}`}
        onClick={() => setSelected(car.id)} onPointerDown={(e) => pointerDown(e, car, i)} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { drag.current = null; setOffset(0) }}
        onKeyDown={(e) => {
          const direction = car.axis === 'h' ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 }
          if (direction[e.key]) {
            e.preventDefault()
            const moves = trafficMoves(puzzle, run.board, car.id), to = run.board[i] + direction[e.key]
            if (moves.includes(to)) onMove(car.id, to, run.revision)
            else if (car.id === 'R' && direction[e.key] > 0 && moves.includes(6)) onMove('R', 6, run.revision)
          }
        }}>
        <span className="traffic-car-body"><i /><b>{car.id === 'R' ? 'EXIT →' : car.id}</b><i /></span>
      </button>)}
      <span className="traffic-exit" aria-hidden="true">→</span>
    </div>
    <div className="traffic-move-controls" role="group" aria-label="Selected vehicle controls">
      <span>{selected === 'R' ? 'Target car' : `Vehicle ${selected}`}</span>
      <button disabled={disabled || !legal.includes(run.board[index] - 1)} onClick={() => nudge(-1)} aria-label={`Move ${selected} ${chosen.axis === 'h' ? 'left' : 'up'}`}>{chosen.axis === 'h' ? '←' : '↑'}</button>
      <button disabled={disabled || (!legal.includes(run.board[index] + 1) && !(selected === 'R' && legal.includes(6)))} onClick={() => nudge(1)} aria-label={`Move ${selected} ${chosen.axis === 'h' ? 'right' : 'down'}`}>{chosen.axis === 'h' ? '→' : '↓'}</button>
      <button className="primary" disabled={disabled || !trafficMoves(puzzle, run.board, 'R').includes(6)} onClick={() => onMove('R', 6, run.revision)}>Free target →</button>
    </div>
  </>
}
function RunView({ run, onMove, onReset, connected = true, serverNow, children }) {
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    const receivedAt = Date.now()
    const timer = setInterval(() => setClock(serverNow ? serverNow + Date.now() - receivedAt : Date.now()), 100)
    return () => clearInterval(timer)
  }, [serverNow])
  const now = clock
  const done = run.finishedAt !== null
  return <div className="traffic-game">
    <div className="section-title"><div><div className="eyebrow">CLEAR A LITTLE SPACE</div><h2>{done ? 'The road is yours.' : 'One way out.'}</h2></div><span className="pill">{Math.min(run.stage + 1, 3)} / 3 STAGES</span></div>
    <div className="traffic-stats"><strong aria-label="Elapsed time">{trafficTime((run.finishedAt ?? now) - run.startedAt)}</strong><span>{run.moves} moves</span><span>{run.seed.slice(0, 8)} · route</span></div>
    {!done ? <>
      <p>Drag cars along their lanes, or select one and use the arrow controls. Clear the target’s path to the right. Striped squares stay fixed.</p>
      <Board key={`${run.seed}-${run.stage}`} run={run} onMove={onMove} disabled={!connected} />
      <button className="text-button traffic-reset" disabled={!connected} onClick={onReset}>↻ Reset this stage</button>
      <p className="hint">The clock keeps running through resets, reloads and time away. Clearing a stage starts the next one automatically.</p>
    </> : <p className="notice" role="status">All three puzzles cleared in {trafficTime(run.finishedAt - run.startedAt)}.</p>}
    <ol className="traffic-splits">{run.splits.map((split, i) => <li key={i}>Stage {i + 1} <strong>{trafficTime(split.elapsed - (run.splits[i - 1]?.elapsed || 0))}</strong><span>{split.moves} moves</span></li>)}</ol>
    {children}
  </div>
}
export default function TrafficSolo() {
  const [run, setRun] = useState(() => restoreTrafficRun(read(storageKey)))
  const [best, setBest] = useState(() => read('afterhours-traffic-best'))
  const [error, setError] = useState('')
  useEffect(() => {
    if (!run) return
    store(storageKey, run)
  }, [run])
  function start() { setError(''); setRun(createTrafficRun(crypto.randomUUID())) }
  function act(data) {
    try {
      const next = advanceTraffic(run, data)
      setRun(next); setError('')
      if (next.finishedAt !== null) {
        const elapsed = next.finishedAt - next.startedAt
        if (!Number.isFinite(best) || elapsed < best) {
          store('afterhours-traffic-best', elapsed); setBest(elapsed)
        }
      }
    } catch (e) { setError(e.message) }
  }
  return <>
    {!run ? <><div className="eyebrow">SOLO · THREE STAGE RUN</div><h1>Traffic Jam</h1><p>Three increasingly tangled parking lots. Slide cars and trucks along their own axes, work around fixed blockers, and drive the target out on the right. Your total time is the score.</p><button className="primary" onClick={start}>Play three stages →</button></>
      : <RunView run={run} onMove={(carId, to) => act({ type: 'traffic-move', carId, to })} onReset={() => act({ type: 'traffic-reset' })}><button onClick={start}>{run.finishedAt !== null ? 'Play another route →' : 'Abandon run & start a new route'}</button></RunView>}
    {Number.isFinite(best) && <p className="hint">Device best · {trafficTime(best)} · times across different routes may vary in difficulty.</p>}
    {error && <p className="notice" role="alert">{error}</p>}
  </>
}
export function TrafficLobby({ room, action, connected }) {
  const host = room.me === room.hostId
  return <>
    <div className="eyebrow">PICK YOUR LANE</div><h2>Clear the way, together.</h2>
    <p>Three original sliding-car puzzles. Everyone starts together on the same route. The server validates every move and keeps the clock.</p>
    <fieldset className="lobby-settings" disabled={!connected || !host}><legend>Play mode</legend><label>Mode<select value={room.trafficMode} onChange={(e) => action({ type: 'traffic-options', mode: e.target.value })}><option value="competitive">Race · individual boards</option><option value="cooperative">Co-op · one shared board</option></select></label></fieldset>
    <p>{room.trafficMode === 'cooperative' ? 'Everyone can move cars on the same board. Moves arriving on an outdated board are rejected; choose again after it updates.' : 'Solve your own boards. Lowest total server time wins; opponents’ moves stay private. Finishing early lets you watch their progress.'}</p>
    <button className="primary wide" disabled={!connected || !host || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : 'Start all three stages →' : 'Waiting for the host'}</button>
  </>
}
export function TrafficLive({ room, action, connected }) {
  const g = room.game, run = g.run
  const send = (data, revision = run.revision) => action({ ...data, revision, matchId: g.matchId })
  const standings = [...g.standings].sort((a, b) => (a.elapsed ?? Infinity) - (b.elapsed ?? Infinity) || b.stage - a.stage)
  return <RunView run={run} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onMove={(carId, to, revision) => send({ type: 'traffic-move', carId, to }, revision)} onReset={() => send({ type: 'traffic-reset' })}>
    <h3>{g.mode === 'cooperative' ? 'Shared route · crew contributions' : 'The race'}</h3>
    {g.mode === 'cooperative' ? <p>Each valid slide counts as a contribution; resetting never stops the shared timer. Your crew has made {run.moves} {run.moves === 1 ? 'slide' : 'slides'}, including contributions from players who have left.</p> : <ol className="traffic-splits">{standings.map((entry) => <li key={entry.playerId}><span>{room.players.find((p) => p.id === entry.playerId)?.name}{entry.playerId === room.me ? ' (you)' : ''}</span><strong>{entry.done ? trafficTime(entry.elapsed) : `Stage ${entry.stage + 1} / 3`}</strong></li>)}</ol>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{standings.filter((s) => s.elapsed === standings[0].elapsed).map((s) => room.players.find((p) => p.id === s.playerId)?.name).join(' & ')} wins the route!</p>}
  </RunView>
}
