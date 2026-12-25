import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BOARD_SIZE, OVERSIZED_INTERVAL, createTileRun, advanceTile, restoreTileRun, publicTileRun, tileBounds, tileFits, tilePlacements, tileClears, tileAnchorFromPointer, tileAnchorForClick, tilePreviewGeometry, tileAnchorForHover, moveTileAnchor, retainValidTileAnchor, tileAnchorAfterClick } from '../../../shared/tile-fit-rules.mjs'
import { routeTime } from '../../../shared/staged-run.mjs'
import { isFreshRunId } from '../game-start-boundaries.mjs'
import { reportPlayStart } from '../play-counts.mjs'
import { tileBestStorageKey, updateTileBestScores } from './tile-fit-storage.mjs'
import './tile-fit.css'

const saveKey = 'afterhours-tile-fit-v1'
function read(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Optional device storage. */ } }
function shapeDescription(cells) {
  return Array.from({ length: tileBounds(cells).height }, (_, r) => `row ${r + 1} columns ${cells.filter(([row]) => row === r).map(([, c]) => c + 1).join(',')}`).join('; ')
}
function Piece({ cells, shade = 1, size = 12, cellWidth = size, cellHeight = size }) {
  const { width, height } = tileBounds(cells)
  return <span className={`tile-piece tone-${shade}`} aria-hidden="true" style={{ width: width * cellWidth, height: height * cellHeight, '--block-width': `${cellWidth}px`, '--block-height': `${cellHeight}px` }}>{cells.map(([r, c]) => <i key={`${r}-${c}`} style={{ left: c * cellWidth, top: r * cellHeight }} />)}</span>
}
function TileBoard({ run, disabled, onPlace, now }) {
  const grid = useRef(null), pointer = useRef(null), tiles = useRef([]), lastValidAnchor = useRef(null)
  const boardSize = Math.sqrt(run.board.length)
  const [selected, setSelected] = useState(null), [anchor, setAnchor] = useState(null), [ghost, setGhost] = useState(null), [message, setMessage] = useState('')
  const piece = run.tray.find((p) => p.id === selected), valid = !!piece && !!anchor && tileFits(run.board, piece.cells, anchor.row, anchor.col)
  const preview = piece && anchor ? piece.cells.map(([r, c]) => [r + anchor.row, c + anchor.col]).filter(([r, c]) => r >= 0 && r < boardSize && c >= 0 && c < boardSize).map(([r, c]) => r * boardSize + c) : []
  const predicted = [...run.board]
  if (valid) preview.forEach((i) => { predicted[i] = piece.shade })
  const clearPreview = valid ? tileClears(predicted, run.version === 1).cells : []
  const recent = run.last && now - run.last.at < 1100 && now >= run.last.at
  const oversizedInterval = run.version === 1 ? 10 : OVERSIZED_INTERVAL
  function centerAnchor(p) {
    const { width, height } = tileBounds(p.cells)
    return { row: Math.max(0, Math.floor((boardSize - height) / 2)), col: Math.max(0, Math.floor((boardSize - width) / 2)) }
  }
  function focusAnchor(target) {
    if (!target) return
    requestAnimationFrame(() => tiles.current[target.row * boardSize + target.col]?.focus())
  }
  function cancel() { pointer.current = null; lastValidAnchor.current = null; setGhost(null); setSelected(null); setAnchor(null) }
  useEffect(() => {
    const clear = () => { pointer.current = null; lastValidAnchor.current = null; setGhost(null); setSelected(null); setAnchor(null) }
    window.addEventListener('blur', clear); document.addEventListener('visibilitychange', clear)
    return () => { window.removeEventListener('blur', clear); document.removeEventListener('visibilitychange', clear) }
  }, [])
  function commit(p = piece, target = anchor) {
    if (disabled || !p || !target || !tileFits(run.board, p.cells, target.row, target.col)) { setMessage('That piece does not fit there.'); return }
    onPlace({ type: 'tile-place', pieceId: p.id, row: target.row, col: target.col }); cancel(); setMessage('Placement sent.')
  }
  function pointerTarget(e, dimensions, rect = grid.current.getBoundingClientRect()) {
    return tileAnchorFromPointer({ clientX: e.clientX, clientY: e.clientY, rect, pieceWidth: dimensions.width, pieceHeight: dimensions.height, boardSize })
  }
  function pointerGhost(e, target, dimensions, rect = grid.current.getBoundingClientRect()) {
    const firstCellRect = tiles.current[0]?.getBoundingClientRect()
    const cellWidth = firstCellRect?.width || rect.width / boardSize
    const cellHeight = firstCellRect?.height || rect.height / boardSize
    if (target && firstCellRect) return { ...tilePreviewGeometry({ anchor: target, firstCellRect, pieceWidth: dimensions.width, pieceHeight: dimensions.height }), centered: false }
    return { left: e.clientX, top: e.clientY, cellWidth, cellHeight, centered: true }
  }
  function move(e) {
    const drag = pointer.current
    if (drag?.id === e.pointerId) {
      const rect = grid.current.getBoundingClientRect(), target = pointerTarget(e, drag, rect), draggedPiece = run.tray.find((p) => p.id === drag.pieceId)
      if (draggedPiece) lastValidAnchor.current = retainValidTileAnchor(lastValidAnchor.current, target, run.board, draggedPiece.cells)
      setAnchor(target); setGhost(pointerGhost(e, target, drag, rect))
      return
    }
    if (!piece) return
    const rect = grid.current.getBoundingClientRect(), bounds = tileBounds(piece.cells)
    const target = tileAnchorForHover({ currentAnchor: anchor, lastValidAnchor: lastValidAnchor.current, clientX: e.clientX, clientY: e.clientY, rect, pieceWidth: bounds.width, pieceHeight: bounds.height, boardSize })
    lastValidAnchor.current = retainValidTileAnchor(lastValidAnchor.current, target, run.board, piece.cells)
    setAnchor(target); setGhost(pointerGhost(e, target, bounds, rect))
  }
  function release(e) {
    const drag = pointer.current
    if (drag?.id !== e.pointerId) return
    const target = pointerTarget(e, drag), dragged = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6
    pointer.current = null; setGhost(null)
    if (dragged) commit(run.tray.find((p) => p.id === drag.pieceId), target)
    else setAnchor(null)
  }
  function selectPiece(id, e = null) {
    const nextPiece = run.tray.find((p) => p.id === id)
    if (!nextPiece) return
    const centered = centerAnchor(nextPiece), firstFit = tilePlacements(run.board, nextPiece.cells)[0]
    const target = tileFits(run.board, nextPiece.cells, centered.row, centered.col) ? centered : firstFit ? { row: firstFit[0], col: firstFit[1] } : centered
    lastValidAnchor.current = retainValidTileAnchor(null, target, run.board, nextPiece.cells)
    setSelected(id); setAnchor(target); setGhost(e?.detail ? pointerGhost(e, null, tileBounds(nextPiece.cells)) : null)
    setMessage('Move the preview with the mouse or arrow keys. Click, Enter or Space to place.')
    focusAnchor(target)
  }
  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input, textarea, select')) return
    if (['1', '2', '3'].includes(e.key)) {
      const nextPiece = run.tray[Number(e.key) - 1]
      if (nextPiece && tilePlacements(run.board, nextPiece.cells).length) { e.preventDefault(); selectPiece(nextPiece.id) }
      return
    }
    if (e.key === 'Escape' && piece) { e.preventDefault(); cancel(); return }
    if (!piece || disabled || !e.target.closest('.tile-grid, .tile-tray')) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      const target = moveTileAnchor(anchor ?? centerAnchor(piece), e.key, boardSize, piece.cells)
      lastValidAnchor.current = retainValidTileAnchor(lastValidAnchor.current, target, run.board, piece.cells)
      setAnchor(target); setGhost(null); focusAnchor(target)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); commit(piece, anchor ?? centerAnchor(piece))
    }
  }
  const placed = recent ? run.last.placed : [], fading = recent ? run.last.cleared : []
  return <div className="tile-interaction" onKeyDown={onKeyDown} onPointerMove={move} onPointerUp={release} onPointerCancel={cancel} onLostPointerCapture={() => { if (pointer.current) cancel() }}>
    <div className="tile-frame"><div className="tile-grid" ref={grid} role="group" aria-label={`${boardSize} by ${boardSize} ${run.version === 1 ? 'legacy Tile Fit' : 'Block Blast'} board`} style={{ '--tile-grid-size': boardSize }}>
      {run.board.map((color, i) => {
        const row = Math.floor(i / boardSize), col = i % boardSize, isAnchor = anchor && row === anchor.row && col === anchor.col
        return <button ref={(el) => { tiles.current[i] = el }} key={i} disabled={disabled} tabIndex={isAnchor || (!anchor && i === 0) ? 0 : -1}
          className={`tile-cell ${col === boardSize - 1 ? 'last-column' : ''} ${row === boardSize - 1 ? 'last-row' : ''} ${run.version === 1 && (col === 2 || col === 5) ? 'box-right' : ''} ${run.version === 1 && (row === 2 || row === 5) ? 'box-bottom' : ''} ${preview.includes(i) ? valid ? 'preview' : 'invalid' : ''} ${clearPreview.includes(i) ? 'will-clear' : ''}`}
          aria-label={`Row ${row + 1} column ${col + 1}, ${color ? 'occupied' : 'empty'}${preview.includes(i) ? valid ? ', piece preview' : ', invalid preview' : ''}`}
          onClick={(e) => {
            if (!piece) { setMessage('Choose a tray piece first.'); return }
            e.currentTarget.focus()
            const bounds = tileBounds(piece.cells)
            const clickAnchor = tileAnchorForClick({ pointerClick: e.detail > 0 || !!e.nativeEvent.pointerType, currentAnchor: anchor, clientX: e.clientX, clientY: e.clientY, rect: grid.current.getBoundingClientRect(), pieceWidth: bounds.width, pieceHeight: bounds.height, boardSize })
            if (clickAnchor && tileFits(run.board, piece.cells, clickAnchor.row, clickAnchor.col)) { commit(piece, clickAnchor); return }
            const selection = tileAnchorAfterClick(lastValidAnchor.current, { row, col }, run.board, piece.cells)
            lastValidAnchor.current = selection.lastValidAnchor
            setAnchor(selection.anchor)
            if (ghost) setGhost(pointerGhost(e, selection.anchor, bounds))
            setMessage(selection.status === 'ready' ? 'Position selected. Place the piece here.' : 'That position does not fit. Use the arrows or mouse to find an open space.')
          }}>
          {!!color && <i className={`tile-block tone-${color} ${placed.includes(i) ? 'landing' : ''}`} />}
          {fading.includes(i) && !color && <i className={`tile-block clearing tone-${run.last.colors[run.last.cleared.indexOf(i)]}`} style={{ '--clear-delay': `${Math.min(350, Math.abs(row - Math.floor(run.last.placed[0] / boardSize)) * 25 + Math.abs(col - run.last.placed[0] % boardSize) * 25)}ms` }} />}
        </button>
      })}
      {recent && <div key={run.revision} className={`tile-score-pop ${run.last.units ? 'cleared' : ''}`} aria-hidden="true"><strong>+{run.last.points.toLocaleString()}</strong>{run.last.combo > 1 && <span>COMBO ×{run.last.combo}</span>}</div>}
    </div></div>
    <div className={`tile-announcement ${recent && run.last.units ? 'cleared' : ''}`} role="status">{recent && run.last.units ? `${run.last.perfect ? 'Perfect clear!' : run.last.units > 1 ? `${run.last.units} lines cleared!` : 'Line cleared!'} +${run.last.bonus}` : message || (run.endedAt !== null ? run.reason === 'locked' ? 'Board locked. None of the tray pieces fits.' : 'Run finished. Review your final board.' : disabled ? 'Reconnecting. Wait before placing a piece.' : 'Choose a piece, then move the preview to an open space.')}</div>
    <div className={`tile-big-meter ${run.sinceBig === oversizedInterval - 1 ? 'next' : ''}`}><Piece cells={run.preview} size={5} /><div><p><strong>{run.sinceBig === oversizedInterval - 1 ? 'Large piece next!' : `Large piece in ${oversizedInterval - run.sinceBig}`}</strong><span>{run.sinceBig}/{oversizedInterval}</span></p><div className="tile-meter" aria-hidden="true" style={{ '--meter-count': oversizedInterval }}>{Array.from({ length: oversizedInterval }, (_, i) => <i key={i} className={i < run.sinceBig ? 'filled' : ''} />)}</div></div></div>
    <div className="tile-tray" role="group" aria-label="Three piece tray">
      {run.tray.map((p, index) => { const options = tilePlacements(run.board, p.cells).length, fits = options > 0; return <button key={p.id} className={selected === p.id ? 'selected' : ''} aria-pressed={selected === p.id} disabled={disabled || !fits}
        aria-label={`Tray slot ${index + 1}, ${p.cells.length} blocks${p.oversized ? ', large piece' : ''}, ${options} possible placements. Shape: ${shapeDescription(p.cells)}`}
        onClick={(e) => { e.currentTarget.focus(); selectPiece(p.id, e) }}
        onPointerDown={(e) => {
          if (disabled || !fits || e.button !== 0 || !e.isPrimary) return
          e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current = { id: e.pointerId, pieceId: p.id, startX: e.clientX, startY: e.clientY, ...tileBounds(p.cells) }
          lastValidAnchor.current = null
          setSelected(p.id); setAnchor(null); setGhost(pointerGhost(e, null, tileBounds(p.cells))); setMessage('Drag the piece from the tray onto the board.')
        }}><Piece cells={p.cells} shade={p.shade} size={p.oversized ? 11 : 14} /><small><kbd>{index + 1}</kbd> · {options} fit{options === 1 ? '' : 's'}</small></button> })}
    </div>
    {ghost && piece && createPortal(<div className="tile-drag-ghost" aria-hidden="true" style={{ left: ghost.left, top: ghost.top, transform: ghost.centered ? 'translate(-50%,-50%)' : undefined }}><Piece cells={piece.cells} shade={piece.shade} cellWidth={ghost.cellWidth} cellHeight={ghost.cellHeight} /></div>, document.body)}
    <div className="tile-placement-controls"><button className="primary" disabled={disabled || !valid} onClick={() => commit()}>Place piece</button><button disabled={!piece} onClick={cancel}>Cancel selection</button></div>
    <p className="hint">Desktop controls: drag a piece, or click a tray piece and move it with the mouse; click to place. Keyboard: 1–3 select, arrows move, Enter or Space place, Esc cancels.</p>
  </div>
}
function TileRun({ run, serverNow, connected = true, onAction, children, solo = false }) {
  const [clock, setClock] = useState(() => ({ now: Date.now(), offset: serverNow === undefined ? 0 : serverNow - Date.now() })), [look, setLook] = useState(false)
  useEffect(() => { const offset = serverNow === undefined ? 0 : serverNow - Date.now(); const t = setInterval(() => setClock({ now: Date.now(), offset }), 50); return () => clearInterval(t) }, [serverNow])
  const now = clock.now + clock.offset, elapsed = Math.max(0, (run.endedAt ?? now) - run.startedAt), Heading = solo ? 'h1' : 'h2'
  const isLegacy = run.version === 1
  return <div className="tile-fit"><div className="tile-heading"><Heading>{isLegacy ? 'Tile Fit · saved run' : 'Block Blast'}</Heading><p>{isLegacy ? 'Continue this saved 9×9 run with its original box clears.' : 'Place blocks, clear rows and columns, and keep room for your next move.'}</p></div>
    <div className="tile-stats"><div><strong>{run.score.toLocaleString()}</strong><span>SCORE</span></div><div><strong>{run.combo ? `x${run.combo}` : '0'}</strong><span>COMBO</span></div><div><strong>{routeTime(elapsed)}</strong><span>TIME</span></div></div>
    {run.endedAt !== null && !look ? <div className="tile-result"><span className="eyebrow">{run.reason === 'forfeit' ? 'RUN FINISHED' : 'BOARD LOCKED'}</span><h3>{run.score.toLocaleString()} points</h3><p>{run.moves} pieces placed · {routeTime(elapsed)}</p><button onClick={() => setLook(true)}>Look at the board</button></div> : <TileBoard key={run.revision} run={run} now={now} disabled={!connected || run.endedAt !== null} onPlace={onAction} />}
    {children}
    <details className="tile-rules"><summary>Rules & scoring</summary>{isLegacy ? <><p>Fill an entire row, column or 3×3 box to clear it. All full groups clear together; overlapping squares are removed once. Score 10 per placed block, plus 100 × groups² × combo multiplier. Three placements without a clear reset the combo. Clearing every block adds 1,000.</p><p>This saved run keeps its original 9×9 board and 10–16-block piece every ten placements. It ends when none of the three tray pieces fits.</p></> : <><p>Fit pieces onto the 8×8 board. Complete full rows or columns to clear them; intersecting lines clear together. Score 10 per placed block, plus 100 × lines² × combo multiplier. Three placements without a clear reset the combo. Clearing every block adds 1,000.</p><p>The three-piece tray refills after each placement. A connected 6–10-block large piece joins the tray every 20 placements. Pieces keep their shown orientation. The run ends when none of the tray pieces fits. There is no time limit.</p></>}</details>
  </div>
}
function SoloTile() {
  const [run, setRun] = useState(() => restoreTileRun(read(saveKey)))
  const [best, setBest] = useState(() => ({ legacy: read(tileBestStorageKey({ version: 1 })), blockBlast: read(tileBestStorageKey({ version: 2 })) }))
  const [error, setError] = useState('')
  const activeBest = run?.version === 1 ? best.legacy : best.blockBlast
  const bestScore = Math.max(Number.isFinite(activeBest) ? activeBest : 0, run?.endedAt !== null && run ? run.score : 0)
  useEffect(() => {
    if (!run) return
    store(saveKey, { version: run.version, seed: run.seed, startedAt: run.startedAt, history: run.history })
    if (run.endedAt !== null) store(tileBestStorageKey(run), bestScore)
  }, [run, bestScore])
  function start() {
    if (run && run.endedAt !== null) setBest((previous) => updateTileBestScores(previous, run))
    const nextRun = createTileRun(crypto.randomUUID())
    setRun(nextRun); setError('')
    if (isFreshRunId(run?.seed, nextRun.seed))
      void reportPlayStart({ gameId: 'tile-solo', eventId: nextRun.seed })
  }
  function act(data) { try { setRun(advanceTile(run, data)); setError('') } catch (e) { setError(e.message) } }
  return <>
    {run ? <TileRun key={run.seed} run={publicTileRun(run)} solo onAction={act}><div className="tile-replay"><button onClick={start}>{run.endedAt !== null ? 'Play again →' : 'Abandon run & start again'}</button></div></TileRun>
      : <div className="tile-fit"><div className="tile-heading"><h1>Block Blast</h1><p>Make space. Set up a clear. Keep the board open.</p></div><div className="tile-start"><p>Place pieces from a three-piece tray on an 8×8 board. Clear full rows and columns, and watch for a smaller large piece every 20 placements.</p><button className="primary" onClick={start}>Play →</button></div></div>}
    {bestScore > 0 && <p className="hint">Device best · {bestScore.toLocaleString()} points. Piece sequences vary between runs.</p>}
    {run?.endedAt === null && <p className="hint">Progress saves on this device. The elapsed clock includes time away; it does not affect your score.</p>}
    {error && <p className="notice" role="alert">{error}</p>}
  </>
}
export default function TileFit({ room, action, connected }) {
  if (!room) return <SoloTile />
  const host = room.me === room.hostId
  if (room.phase === 'lobby') return <><h2>Block Blast</h2><p>{BOARD_SIZE}×{BOARD_SIZE} board, three pieces, continuous refills. Clear rows and columns; a smaller large piece joins every {OVERSIZED_INTERVAL} placements.</p><fieldset className="lobby-settings" disabled={!host || !connected}><legend>Play mode</legend><label>Mode<select value={room.tileMode} onChange={(e) => action({ type: 'tile-options', mode: e.target.value })}><option value="competitive">Score race · private boards</option><option value="cooperative">Co-op · shared board & tray</option></select></label></fieldset><p>{room.tileMode === 'cooperative' ? 'Anyone may place any tray piece. The shared board updates after each move; stale placements must be chosen again. Earn one team score, including contributions from players who leave.' : 'Everyone gets the same piece sequence, an empty private board and no time limit. Play until none of your tray pieces fits; the highest score wins once all runs finish. Ties share the win.'}</p><button className="primary wide" disabled={!connected || !host || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : 'Start Block Blast →' : 'Waiting for the host'}</button></>
  const g = room.game, standings = [...g.standings].sort((a, b) => b.score - a.score), eligible = standings.filter((s) => !s.forfeit), send = (data) => action({ ...data, revision: g.run.revision, matchId: g.matchId })
  return <TileRun key={g.matchId} run={g.run} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onAction={send}>
    <section className="tile-standings"><h3>{g.mode === 'cooperative' ? 'Crew contributions' : 'The score race'}</h3><ol>{standings.map((s) => <li key={s.playerId}><span>{s.name}{s.playerId === room.me ? ' (you)' : ''}{s.left ? ' · left' : ''}</span><b>{s.score.toLocaleString()} <small>· {s.moves} pieces{g.mode === 'competitive' && s.done ? s.forfeit ? ' · retired' : ' · finished' : ''}</small></b></li>)}</ol></section>
    {g.mode === 'competitive' && g.run.endedAt === null && <button disabled={!connected} onClick={() => send({ type: 'tile-forfeit' })}>Retire from this race</button>}
    {g.mode === 'cooperative' && <p className="hint">Team score includes contributions from players who left.</p>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{eligible.length ? eligible.filter((s) => s.score === eligible[0].score).map((s) => s.name).join(' & ') + ' wins!' : 'All players retired.'}</p>}
    {room.phase === 'finished' && <p className="hint">The host can return to the lobby for a fresh run.</p>}
  </TileRun>
}
