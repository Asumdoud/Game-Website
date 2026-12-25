import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { airPuzzle, legalAirDirections, slideAir, createAirRun, advanceAir, restoreAirRun } from '../../../shared/air-rules.mjs'
import { routeTime } from '../../../shared/staged-run.mjs'
import { displayBestTime, readRouteBestTimes } from './best-times'
import { clearRejectedAirMove, createAirInputQueue, enqueueAirDirection, enqueueAirKey, sendAirRoomAction } from './air-input-queue.mjs'
import TimedRouteView from './TimedRoute'
import { isFreshRunId } from '../game-start-boundaries.mjs'
import { reportPlayStart } from '../play-counts.mjs'
import './air.css'
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const store = (key, data) => { try { localStorage.setItem(key, JSON.stringify(data)) } catch { /* Optional. */ } }
const instructions = 'Tomb of the Mask: swipe the ice, use arrow keys / WASD, or tap a direction. The puck slides until a wall stops it. Quick keyboard presses are buffered and resolved one at a time. Collect keys 1 → 2 → 3, then slide into the unlocked exit.'
const slideTransitionMs = 180
function AirBoard({ run, onSlide, disabled, onRegisterCancel }) {
  const puzzle = airPuzzle(run.puzzleIds[run.stage]), { size } = puzzle
  const swipe = useRef(null)
  const [inputQueue] = useState(() => createAirInputQueue())
  const latestRun = useRef(run), observedRun = useRef(run), slideRef = useRef(onSlide), disabledRef = useRef(disabled)
  const waitingMove = useRef(null), transitionTimer = useRef(null)
  const legal = disabled ? [] : legalAirDirections(puzzle, run.board)
  useLayoutEffect(() => {
    if (disabled) swipe.current = null
    if (inputQueue.clearIfRunReset(observedRun.current, run)) {
      waitingMove.current = null
      if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current)
      transitionTimer.current = null
    }
    observedRun.current = run
    latestRun.current = run
    slideRef.current = onSlide
    disabledRef.current = disabled
  })
  const clearInput = useCallback(() => {
    inputQueue.clear()
    waitingMove.current = null
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current)
    transitionTimer.current = null
  }, [inputQueue])
  const pumpInput = useCallback(() => {
    if (disabledRef.current || waitingMove.current) return
    const current = latestRun.current
    const currentPuzzle = airPuzzle(current.puzzleIds[current.stage])
    const direction = inputQueue.next(legalAirDirections(currentPuzzle, current.board))
    if (!direction) return
    const expected = slideAir(currentPuzzle, current.board, direction).board
    waitingMove.current = { revision: current.revision, moves: current.moves, expected, retry: false }
    const pendingMove = waitingMove.current
    slideRef.current(direction, current.revision, (result) => {
      clearRejectedAirMove(result, pendingMove, waitingMove.current, clearInput)
    })
  }, [clearInput, inputQueue])
  const finishAnimation = useCallback(() => {
    const pending = waitingMove.current
    if (!pending?.changed) return
    inputQueue.complete({ retry: pending.retry })
    waitingMove.current = null
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current)
    transitionTimer.current = null
    pumpInput()
  }, [inputQueue, pumpInput])
  useEffect(() => {
    onRegisterCancel?.(clearInput)
    return () => {
      clearInput()
      onRegisterCancel?.(() => {})
    }
  }, [clearInput, inputQueue, onRegisterCancel])
  useEffect(() => {
    if (disabled) clearInput()
  }, [clearInput, disabled])
  useEffect(() => {
    const pending = waitingMove.current
    if (!pending || run.revision <= pending.revision) return
    pending.changed = true
    const matched = run.board.position === pending.expected.position && run.board.collected === pending.expected.collected
    if (matched) pending.confirmed = true
    else if (run.moves === pending.moves) {
      clearInput()
      return
    } else if (!pending.confirmed) pending.retry = true
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      finishAnimation()
      return
    }
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current)
    transitionTimer.current = window.setTimeout(finishAnimation, slideTransitionMs + 40)
  }, [clearInput, finishAnimation, inputQueue, run.board, run.moves, run.revision])
  useEffect(() => {
    function key(event) {
      if (event.altKey || event.metaKey || event.ctrlKey || /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) return
      if (enqueueAirKey(inputQueue, event.key, event.repeat, disabledRef.current)) {
        event.preventDefault()
        pumpInput()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [inputQueue, pumpInput])
  const style = (square) => ({ left: `${square % size * 100 / size}%`, top: `${Math.floor(square / size) * 100 / size}%`, width: `${100 / size}%`, height: `${100 / size}%` })
  return <>
    <div className="air-key-status" role="status">{run.board.collected === 3 ? 'All keys collected · exit open' : `Next: key ${run.board.collected + 1} of 3`}<span>{'●'.repeat(run.board.collected)}{'○'.repeat(3 - run.board.collected)}</span></div>
    <div className="air-board" role="group" aria-label={`Tomb of the Mask maze, 13 by 13. Puck row ${Math.floor(run.board.position / size) + 1} column ${run.board.position % size + 1}. ${run.board.collected} keys collected.`}
      style={{ '--air-size': size }}
      onPointerDown={(e) => { if (!disabled) { e.currentTarget.setPointerCapture(e.pointerId); swipe.current = { x: e.clientX, y: e.clientY, revision: run.revision } } }}
      onPointerUp={(e) => {
        if (!swipe.current) return
        const dx = e.clientX - swipe.current.x, dy = e.clientY - swipe.current.y, oldRevision = swipe.current.revision
        swipe.current = null
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return
        if (disabled || oldRevision !== run.revision) return
        const direction = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up'
        if (enqueueAirDirection(inputQueue, direction, disabled)) pumpInput()
      }} onPointerCancel={() => { swipe.current = null }}>
      <div className="air-center-ring" aria-hidden="true" />
      {puzzle.walls.map((square) => <span key={square} className="air-wall" style={style(square)} aria-hidden="true" />)}
      <span className={`air-exit ${run.board.collected === 3 ? 'open' : ''}`} style={style(puzzle.exit)} aria-label={run.board.collected === 3 ? 'Exit unlocked' : 'Exit locked'}>→</span>
      {puzzle.keys.map((square, i) => <span key={square} style={style(square)} className={`air-key ${run.board.collected === i ? 'active' : run.board.collected > i ? 'taken' : ''}`} aria-label={`Key ${i + 1}, row ${Math.floor(square / size) + 1} column ${square % size + 1}${run.board.collected > i ? ', collected' : ''}`}>{run.board.collected > i ? '✓' : i + 1}</span>)}
      <span className="air-puck" style={style(run.board.position)} onTransitionEnd={(event) => { if (event.target === event.currentTarget && ['left', 'top'].includes(event.propertyName)) finishAnimation() }} aria-hidden="true"><i /></span>
    </div>
    <div className="air-pad" role="group" aria-label="Tomb of the Mask movement controls">{[['up', '↑'], ['left', '←'], ['down', '↓'], ['right', '→']].map(([direction, icon]) => <button key={direction} className={`air-${direction}`} disabled={!legal.includes(direction)} aria-label={`Slide ${direction}`} onClick={() => { inputQueue.enqueue(direction); pumpInput() }}>{icon}</button>)}</div>
  </>
}
function AirRun({ run, onSlide, onReset, connected = true, serverNow, children }) {
  const cancelInput = useRef(() => {})
  const registerCancel = useCallback((cancel) => { cancelInput.current = cancel }, [])
  const reset = () => { cancelInput.current(); onReset() }
  return <TimedRouteView gameId="air-hockey" legacyKey="afterhours-air-best" run={run} onReset={reset} connected={connected} serverNow={serverNow} instructions={instructions} title="Tomb of the Mask" finishedTitle="Tomb of the Mask · Route complete" eyebrow="THREE KEYS · ONE WAY OUT" board={run.finishedAt === null ? <AirBoard key={`${run.seed}-${run.stage}`} run={run} onSlide={onSlide} disabled={!connected} onRegisterCancel={registerCancel} /> : null}>{children}</TimedRouteView>
}
export default function AirSolo() {
  const [run, setRun] = useState(() => restoreAirRun(read('afterhours-air-run-v1'))), [error, setError] = useState('')
  const routeBest = readRouteBestTimes('air-hockey', 'afterhours-air-best').total
  useEffect(() => { if (run) store('afterhours-air-run-v1', run) }, [run])
  function start() {
    setError('')
    const nextRun = createAirRun(crypto.randomUUID())
    setRun(nextRun)
    if (isFreshRunId(run?.seed, nextRun.seed))
      void reportPlayStart({ gameId: 'air-solo', eventId: nextRun.seed })
  }
  function action(data) {
    try {
      const next = advanceAir(run, data); setRun(next); setError('')
    } catch (e) { setError(e.message) }
  }
  return <>
    {!run ? <><div className="eyebrow">SOLO · THREE STAGE RUN</div><h1>Tomb of the Mask</h1><p>{instructions} Complete three increasingly tricky mazes against the clock. Progress saves on this device.</p><p className="hint">Best route · {displayBestTime(routeBest)}</p><button className="primary" onClick={start}>Play three stages →</button></> : <AirRun run={run} onSlide={(direction) => action({ type: 'air-move', direction })} onReset={() => action({ type: 'air-reset' })}><button onClick={start}>{run.finishedAt !== null ? 'Play another route →' : 'Abandon run & start a new route'}</button></AirRun>}
    {error && <p role="alert" className="notice">{error}</p>}
  </>
}
export function AirLobby({ room, action, connected }) {
  const host = room.me === room.hostId
  return <><div className="eyebrow">TOMB OF THE MASK · ROOMS</div><h2>Tomb of the Mask</h2><p>{instructions} Everyone starts the same three-stage route together.</p>
    <fieldset className="lobby-settings" disabled={!connected || !host}><legend>Play mode</legend><label>Mode<select value={room.airMode} onChange={(e) => action({ type: 'air-options', mode: e.target.value })}><option value="competitive">Race · individual pucks</option><option value="cooperative">Co-op · one shared puck</option></select></label></fieldset>
    <p>{room.airMode === 'cooperative' ? 'Guide one puck together. The server accepts one move at a time; outdated moves are rejected. Resetting preserves the shared timer.' : 'Separate private mazes on the same route. Lowest total server time wins; finishing early lets you watch everyone’s stage progress.'}</p>
    <button className="primary wide" disabled={!host || !connected || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : 'Start all three stages →' : 'Waiting for the host'}</button>
  </>
}
export function AirLive({ room, action, connected }) {
  const g = room.game, run = g.run
  const send = (data, revision = run.revision, onRejected) => sendAirRoomAction(action, data, { revision, matchId: g.matchId, onRejected })
  const standings = [...g.standings].sort((a, b) => (a.elapsed ?? Infinity) - (b.elapsed ?? Infinity) || b.stage - a.stage)
  return <AirRun run={run} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onSlide={(direction, revision, onRejected) => send({ type: 'air-move', direction }, revision, onRejected)} onReset={() => send({ type: 'air-reset' })}>
    <h3>{g.mode === 'cooperative' ? 'One puck · one crew' : 'The race'}</h3>
    {g.mode === 'cooperative' ? <p>Your crew has made {run.moves} {run.moves === 1 ? 'slide' : 'slides'}, including players who have left. Player scores show their contributions.</p> : <ol className="traffic-splits">{standings.map((entry) => <li key={entry.playerId}><span>{room.players.find((p) => p.id === entry.playerId)?.name}{entry.playerId === room.me ? ' (you)' : ''}</span><strong>{entry.done ? routeTime(entry.elapsed) : `Stage ${entry.stage + 1} / 3`}</strong></li>)}</ol>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{standings.filter((s) => s.elapsed === standings[0].elapsed).map((s) => room.players.find((p) => p.id === s.playerId)?.name).join(' & ')} wins the route!</p>}
  </AirRun>
}
