import { useEffect, useRef, useState } from 'react'
import { airPuzzle, legalAirDirections, createAirRun, advanceAir, restoreAirRun } from '../../../shared/air-rules.mjs'
import { routeTime } from '../../../shared/staged-run.mjs'
import { displayBestTime, readRouteBestTimes, routeRecordKey } from './best-times'
import RouteSetup from './RouteSetup'
import { routeOptionsAction, routeProgressLabel } from './multiplayer-route.mjs'
import TimedRouteView from './TimedRoute'
import './air.css'
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const store = (key, data) => { try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* Optional. */ } }
const instructions = 'Swipe the ice, use arrow keys / WASD, or tap a direction. The puck slides until a wall stops it. Collect keys 1 → 2 → 3, then slide into the unlocked exit.'
function AirBoard({ run, onSlide, disabled }) {
  const puzzle = airPuzzle(run.puzzleIds[run.stage]), { size } = puzzle
  const swipe = useRef(null), lastSlide = useRef(-Infinity)
  const legal = disabled ? [] : legalAirDirections(puzzle, run.board)
  const keys = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', w: 'up', d: 'right', s: 'down', a: 'left' }
  function slide(direction, stamp) {
    if (disabled || !legal.includes(direction) || stamp - lastSlide.current < 180) return
    lastSlide.current = stamp
    onSlide(direction, run.revision)
  }
  useEffect(() => {
    function key(event) {
      if (event.repeat || event.altKey || event.metaKey || event.ctrlKey || /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return
      const direction = keys[event.key]
      if (direction) { event.preventDefault(); slide(direction, event.timeStamp) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const style = (square) => ({ left: `${square % size * 100 / size}%`, top: `${Math.floor(square / size) * 100 / size}%`, width: `${100 / size}%`, height: `${100 / size}%` })
  return <>
    <div className="air-key-status" role="status">{run.board.collected === 3 ? 'All keys collected · exit open' : `Next: key ${run.board.collected + 1} of 3`}<span>{'●'.repeat(run.board.collected)}{'○'.repeat(3 - run.board.collected)}</span></div>
    <div className="air-board" role="group" aria-label={`Sliding puck maze, 13 by 13. Puck row ${Math.floor(run.board.position / size) + 1} column ${run.board.position % size + 1}. ${run.board.collected} keys collected.`}
      style={{ '--air-size': size }}
      onPointerDown={(e) => { if (!disabled) { e.currentTarget.setPointerCapture(e.pointerId); swipe.current = { x: e.clientX, y: e.clientY, revision: run.revision } } }}
      onPointerUp={(e) => {
        if (!swipe.current) return
        const dx = e.clientX - swipe.current.x, dy = e.clientY - swipe.current.y, oldRevision = swipe.current.revision
        swipe.current = null
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return
        if (oldRevision !== run.revision) return
        slide(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up', e.timeStamp)
      }} onPointerCancel={() => { swipe.current = null }}>
      <div className="air-center-ring" aria-hidden="true" />
      {puzzle.walls.map((square) => <span key={square} className="air-wall" style={style(square)} aria-hidden="true" />)}
      <span className={`air-exit ${run.board.collected === 3 ? 'open' : ''}`} style={style(puzzle.exit)} aria-label={run.board.collected === 3 ? 'Exit unlocked' : 'Exit locked'}>→</span>
      {puzzle.keys.map((square, i) => <span key={square} style={style(square)} className={`air-key ${run.board.collected === i ? 'active' : run.board.collected > i ? 'taken' : ''}`} aria-label={`Key ${i + 1}, row ${Math.floor(square / size) + 1} column ${square % size + 1}${run.board.collected > i ? ', collected' : ''}`}>{run.board.collected > i ? '✓' : i + 1}</span>)}
      <span className="air-puck" style={style(run.board.position)} aria-hidden="true"><i /></span>
    </div>
    <div className="air-pad" role="group" aria-label="Puck direction controls">{[['up', '↑'], ['left', '←'], ['down', '↓'], ['right', '→']].map(([direction, icon]) => <button key={direction} className={`air-${direction}`} disabled={!legal.includes(direction)} aria-label={`Slide ${direction}`} onClick={(e) => slide(direction, e.timeStamp)}>{icon}</button>)}</div>
  </>
}
function AirRun({ run, onSlide, onReset, connected = true, serverNow, children }) {
  return <TimedRouteView gameId="air-hockey" legacyKey="afterhours-air-best" run={run} onReset={onReset} connected={connected} serverNow={serverNow} instructions={instructions} title="Find your flow." finishedTitle="Smooth all the way." eyebrow="THREE KEYS · ONE WAY OUT" board={run.finishedAt === null ? <AirBoard key={`${run.seed}-${run.stage}`} run={run} onSlide={onSlide} disabled={!connected} /> : null}>{children}</TimedRouteView>
}
export default function AirSolo() {
  const [solo, setSolo] = useState(() => {
    const run = restoreAirRun(read('afterhours-air-run-v1'))
    return {
      run,
      routeSettings: run ? { startStage: run.startStage ?? 0, routeLength: run.routeLength ?? run.puzzleIds.length } : { startStage: 0, routeLength: 3 },
      setupOpen: false,
    }
  })
  const [error, setError] = useState('')
  const { run, routeSettings, setupOpen } = solo
  const routeBest = readRouteBestTimes('air-hockey', 'afterhours-air-best', routeRecordKey(routeSettings)).total
  useEffect(() => { if (run) store('afterhours-air-run-v1', run) }, [run])
  function start() {
    setError('')
    setSolo((state) => ({ ...state, run: createAirRun(crypto.randomUUID(), Date.now(), state.routeSettings), setupOpen: false }))
  }
  function action(data) {
    try {
      const next = advanceAir(run, data); setSolo((state) => ({ ...state, run: next })); setError('')
    } catch (e) { setError(e.message) }
  }
  return <>
    {!run || setupOpen ? <div className="air-solo-setup">
      <div className="eyebrow">SOLO · ROUTE SETUP</div><h1>Air Hockey</h1>
      <p>{instructions} Choose a starting tier and route length. Progress saves on this device.</p>
      <RouteSetup startStage={routeSettings.startStage} routeLength={routeSettings.routeLength} onChange={(next) => setSolo((state) => ({ ...state, routeSettings: next }))} />
      <p className="hint">Best route · {displayBestTime(routeBest)}</p>
      {run && <p className="hint">Your current route remains saved until you start the replacement.</p>}
      <button className="primary" onClick={start}>Start {routeSettings.routeLength} {routeSettings.routeLength === 1 ? 'stage' : 'stages'} →</button>
      {run && <button className="text-button" onClick={() => setSolo((state) => ({ ...state, setupOpen: false }))}>Return to current run</button>}
    </div> : <AirRun run={run} onSlide={(direction) => action({ type: 'air-move', direction })} onReset={() => action({ type: 'air-reset' })}><button onClick={() => setSolo((state) => ({ ...state, setupOpen: true }))}>{run.finishedAt !== null ? 'Play another route →' : 'Abandon run & change route'}</button></AirRun>}
    {error && <p role="alert" className="notice">{error}</p>}
  </>
}
export function AirLobby({ room, action, connected }) {
  const host = room.me === room.hostId
  const { startStage, routeLength } = room.routeOptions
  return <><div className="eyebrow">ON THE ICE</div><h2>Find a way through.</h2><p>{instructions} Everyone starts together on the selected route.</p>
    <fieldset className="lobby-settings" disabled={!connected || !host}><legend>Play mode</legend><label>Mode<select value={room.airMode} onChange={(e) => action({ type: 'air-options', mode: e.target.value })}><option value="competitive">Race · individual pucks</option><option value="cooperative">Co-op · one shared puck</option></select></label></fieldset>
    <RouteSetup startStage={startStage} routeLength={routeLength} disabled={!connected || !host} onChange={(next) => action(routeOptionsAction('air-options', next, { mode: room.airMode }))} />
    <p>{room.airMode === 'cooperative' ? 'Guide one puck together. The server accepts one move at a time; outdated moves are rejected. Resetting preserves the shared timer.' : 'Separate private mazes on the same route. Lowest total server time wins; finishing early lets you watch everyone’s stage progress.'}</p>
    <button className="primary wide" disabled={!host || !connected || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : `Start ${routeLength} ${routeLength === 1 ? 'stage' : 'stages'} →` : 'Waiting for the host'}</button>
  </>
}
export function AirLive({ room, action, connected }) {
  const g = room.game, run = g.run
  const send = (data, revision = run.revision) => action({ ...data, revision, matchId: g.matchId })
  const standings = [...g.standings].sort((a, b) => (a.elapsed ?? Infinity) - (b.elapsed ?? Infinity) || b.stage - a.stage)
  return <AirRun run={run} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onSlide={(direction, revision) => send({ type: 'air-move', direction }, revision)} onReset={() => send({ type: 'air-reset' })}>
    <h3>{g.mode === 'cooperative' ? 'One puck · one crew' : 'The race'}</h3>
    {g.mode === 'cooperative' ? <p>Your crew has made {run.moves} {run.moves === 1 ? 'slide' : 'slides'}, including players who have left. Player scores show their contributions.</p> : <ol className="traffic-splits">{standings.map((entry) => <li key={entry.playerId}><span>{room.players.find((p) => p.id === entry.playerId)?.name}{entry.playerId === room.me ? ' (you)' : ''}</span><strong className="multiplayer-route-progress">{entry.done ? `${routeProgressLabel(run, entry.stage)} · ${routeTime(entry.elapsed)}` : routeProgressLabel(run, entry.stage)}</strong></li>)}</ol>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{standings.filter((s) => s.elapsed === standings[0].elapsed).map((s) => room.players.find((p) => p.id === s.playerId)?.name).join(' & ')} wins the route!</p>}
  </AirRun>
}
