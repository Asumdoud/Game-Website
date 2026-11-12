import { useEffect, useRef, useState } from 'react'
import { createTileRun, advanceTile, restoreTileRun, publicTileRun, tileBounds, tileFits, tilePlacements, tileClears } from '../../../shared/tile-fit-rules.mjs'
import { routeTime } from '../../../shared/staged-run.mjs'
import './tile-fit.css'

const saveKey = 'afterhours-tile-fit-v1', bestKey = 'afterhours-tile-fit-best-v1'
function read(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Optional device storage. */ } }
function shapeDescription(cells) {
  return Array.from({ length: tileBounds(cells).height }, (_, r) => `row ${r + 1} columns ${cells.filter(([row]) => row === r).map(([, c]) => c + 1).join(',')}`).join('; ')
}
function Piece({ cells, shade = 1, size = 12 }) {
  const { width, height } = tileBounds(cells)
  return <span className={`tile-piece tone-${shade}`} aria-hidden="true" style={{ width: width * size, height: height * size, '--block-size': `${size}px` }}>{cells.map(([r, c]) => <i key={`${r}-${c}`} style={{ left: c * size, top: r * size }} />)}</span>
}
function TileBoard({ run, disabled, onPlace, now }) {
  const grid = useRef(null), pointer = useRef(null), tiles = useRef([])
  const [selected, setSelected] = useState(null), [anchor, setAnchor] = useState(null), [ghost, setGhost] = useState(null), [message, setMessage] = useState('')
  const piece = run.tray.find((p) => p.id === selected), valid = !!piece && !!anchor && tileFits(run.board, piece.cells, anchor.row, anchor.col)
  const preview = piece && anchor ? piece.cells.map(([r, c]) => [r + anchor.row, c + anchor.col]).filter(([r, c]) => r >= 0 && r < 9 && c >= 0 && c < 9).map(([r, c]) => r * 9 + c) : []
  const predicted = [...run.board]
  if (valid) preview.forEach((i) => { predicted[i] = piece.shade })
  const clearPreview = valid ? tileClears(predicted).cells : []
  const recent = run.last && now - run.last.at < 1100 && now >= run.last.at
  function cancel() { pointer.current = null; setGhost(null); setSelected(null); setAnchor(null) }
  useEffect(() => {
    const clear = () => { pointer.current = null; setGhost(null); setSelected(null); setAnchor(null) }
    window.addEventListener('blur', clear); document.addEventListener('visibilitychange', clear)
    return () => { window.removeEventListener('blur', clear); document.removeEventListener('visibilitychange', clear) }
  }, [])
  function commit(p = piece, target = anchor) {
    if (disabled || !p || !target || !tileFits(run.board, p.cells, target.row, target.col)) { setMessage('That piece does not fit there.'); return }
    onPlace({ type: 'tile-place', pieceId: p.id, row: target.row, col: target.col }); cancel(); setMessage('Placement sent.')
  }
  function dragTarget(e) {
    const d = pointer.current, rect = grid.current.getBoundingClientRect(), cell = rect.width / 9
    return { row: Math.round((e.clientY - d.lift - rect.top) / cell - d.height / 2), col: Math.round((e.clientX - rect.left) / cell - d.width / 2) }
  }
  function move(e) {
    if (pointer.current?.id !== e.pointerId) return
    setAnchor(dragTarget(e)); setGhost({ x: e.clientX, y: e.clientY - pointer.current.lift, cell: pointer.current.cell })
  }
  function release(e) {
    if (pointer.current?.id !== e.pointerId) return
    const d = pointer.current, target = dragTarget(e)
    const dragged = Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 6
    pointer.current = null; setGhost(null)
    if (dragged) commit(run.tray.find((p) => p.id === d.pieceId), target)
    else setAnchor(null)
  }
  const placed = recent ? run.last.placed : [], fading = recent ? run.last.cleared : []
  return <div className="tile-interaction" onPointerMove={move} onPointerUp={release} onPointerCancel={cancel} onLostPointerCapture={() => { if (pointer.current) cancel() }}>
    <div className="tile-frame"><div className="tile-grid" ref={grid} role="group" aria-label="Nine by nine Tile Fit board">
      {run.board.map((color, i) => <button ref={(el) => { tiles.current[i] = el }} key={i} disabled={disabled}
        tabIndex={i === (anchor ? anchor.row * 9 + anchor.col : 0) ? 0 : -1}
        className={`tile-cell ${i % 9 === 2 || i % 9 === 5 ? 'box-right' : ''} ${Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5 ? 'box-bottom' : ''} ${preview.includes(i) ? valid ? 'preview' : 'invalid' : ''} ${clearPreview.includes(i) ? 'will-clear' : ''}`}
        aria-label={`Row ${Math.floor(i / 9) + 1} column ${i % 9 + 1}, ${color ? 'occupied' : 'empty'}${preview.includes(i) ? valid ? ', piece preview' : ', invalid preview' : ''}`}
        onClick={(e) => { if (!piece) { setMessage('Choose a tray piece first.'); return } e.currentTarget.focus(); setAnchor({ row: Math.floor(i / 9), col: i % 9 }); setMessage('Preview the placement, then press Place piece or Enter.') }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { cancel(); return }
          if (e.key === 'Enter') { e.preventDefault(); commit(piece, { row: Math.floor(i / 9), col: i % 9 }); return }
          const delta = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key]
          if (delta) { e.preventDefault(); const next = i + delta; if (next >= 0 && next < 81 && (Math.abs(delta) === 9 || Math.floor(next / 9) === Math.floor(i / 9))) { setAnchor({ row: Math.floor(next / 9), col: next % 9 }); tiles.current[next]?.focus() } }
        }}>
        {!!color && <i className={`tile-block tone-${color} ${placed.includes(i) ? 'landing' : ''}`} />}
        {fading.includes(i) && !color && <i className={`tile-block clearing tone-${run.last.colors[run.last.cleared.indexOf(i)]}`} style={{ '--clear-delay': `${Math.min(350, Math.abs(Math.floor(i / 9) - Math.floor(run.last.placed[0] / 9)) * 25 + Math.abs(i % 9 - run.last.placed[0] % 9) * 25)}ms` }} />}
      </button>)}
    </div></div>
    <div className={`tile-announcement ${recent && run.last.units ? 'cleared' : ''}`} role="status">{recent && run.last.units ? `${run.last.perfect ? 'Perfect clear!' : run.last.units > 1 ? `${run.last.units} groups cleared!` : 'Cleared!'} +${run.last.bonus}` : message || (run.endedAt !== null ? run.reason === 'locked' ? 'Board locked. None of the tray pieces fits.' : 'Run finished. Review your final board.' : disabled ? 'Reconnecting. Wait before placing a piece.' : 'Choose a piece, then preview an empty space.')}</div>
    <div className={`tile-big-meter ${run.sinceBig === 9 ? 'next' : ''}`}><Piece cells={run.preview} size={5} /><div><p><strong>{run.sinceBig === 9 ? 'Big piece next!' : `Big piece in ${10 - run.sinceBig}`}</strong><span>{run.sinceBig}/10</span></p><div className="tile-meter" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < run.sinceBig ? 'filled' : ''} />)}</div></div></div>
    <div className="tile-tray" role="group" aria-label="Three piece tray">
      {run.tray.map((p, index) => { const fits = tilePlacements(run.board, p.cells).length > 0; return <button key={p.id} className={selected === p.id ? 'selected' : ''} aria-pressed={selected === p.id} disabled={disabled || !fits}
        aria-label={`Tray slot ${index + 1}, ${p.cells.length} blocks${p.oversized ? ', oversized' : ''}. Shape: ${shapeDescription(p.cells)}${fits ? '' : '. No space available'}`}
        onClick={(e) => { e.currentTarget.focus(); setSelected(p.id); setAnchor(null); setMessage('Choose the top-left corner of the piece on the board.') }}
        onPointerDown={(e) => {
          if (disabled || !fits || e.button !== 0 || !e.isPrimary) return
          e.preventDefault(); e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId)
          const cell = grid.current.getBoundingClientRect().width / 9
          pointer.current = { id: e.pointerId, pieceId: p.id, startX: e.clientX, startY: e.clientY, ...tileBounds(p.cells), cell, lift: Math.max(120, cell * 2.75) }
          setSelected(p.id); setAnchor(null); setGhost(null); setMessage('Drag the raised piece over an empty space.')
        }}><Piece cells={p.cells} shade={p.shade} size={p.oversized ? 11 : 14} /><small>{p.oversized ? 'BIG PIECE' : `${p.cells.length} blocks`}</small></button> })}
    </div>
    {ghost && piece && <div className="tile-drag-ghost" style={{ left: ghost.x, top: ghost.y, transform: 'translate(-50%,-50%)' }}><Piece cells={piece.cells} shade={piece.shade} size={ghost.cell} /></div>}
    <div className="tile-placement-controls"><button className="primary" disabled={disabled || !valid} onClick={() => commit()}>Place piece</button><button disabled={!piece} onClick={cancel}>Cancel selection</button></div>
    <p className="hint">Drag a raised piece onto the board, or select a tray piece and tap its top-left position, then Place piece. Pieces do not rotate. Keyboard: select a piece, focus the board, arrows move the preview, Enter places, Escape cancels.</p>
  </div>
}
function TileRun({ run, serverNow, connected = true, onAction, children, solo = false }) {
  const [clock, setClock] = useState(() => ({ now: Date.now(), offset: serverNow === undefined ? 0 : serverNow - Date.now() })), [look, setLook] = useState(false)
  useEffect(() => { const offset = serverNow === undefined ? 0 : serverNow - Date.now(); const t = setInterval(() => setClock({ now: Date.now(), offset }), 50); return () => clearInterval(t) }, [serverNow])
  const now = clock.now + clock.offset, elapsed = Math.max(0, (run.endedAt ?? now) - run.startedAt), Heading = solo ? 'h1' : 'h2'
  return <div className="tile-fit"><div className="tile-heading"><Heading>Tile Fit</Heading><p>Place tray blocks, survive oversized pieces, and clear rows, columns, and boxes.</p></div>
    <div className="tile-stats"><div><strong>{run.score.toLocaleString()}</strong><span>SCORE</span></div><div><strong>{run.combo ? `x${run.combo}` : '0'}</strong><span>COMBO</span></div><div><strong>{routeTime(elapsed)}</strong><span>TIME</span></div></div>
    {run.endedAt !== null && !look ? <div className="tile-result"><span className="eyebrow">{run.reason === 'forfeit' ? 'RUN FINISHED' : 'BOARD LOCKED'}</span><h3>{run.score.toLocaleString()} points</h3><p>{run.moves} pieces placed · {routeTime(elapsed)}</p><button onClick={() => setLook(true)}>Look at the board</button></div> : <TileBoard key={run.revision} run={run} now={now} disabled={!connected || run.endedAt !== null} onPlace={onAction} />}
    {children}
    <details className="tile-rules"><summary>Rules & scoring</summary><p>Fill an entire row, column or 3×3 box to clear it. All full groups clear together; overlapping squares are removed once. Score 10 per placed block, plus100 × groups² × combo multiplier. The multiplier starts at1 and rises by0.5 for each combo step. Three placements without a clear reset the combo. Clearing every block adds1,000.</p><p>The tray refills immediately after every placement. Every tenth placed piece adds the previewed10–16-block oversized piece to the tray. It spans4×4 and stays in its shown orientation. The run ends only when none of the three pieces fits. No time limit or daily lock.</p></details>
  </div>
}
function SoloTile() {
  const [run, setRun] = useState(() => restoreTileRun(read(saveKey))), [best, setBest] = useState(() => read(bestKey)), [error, setError] = useState('')
  const bestScore = Math.max(Number.isFinite(best) ? best : 0, run?.endedAt !== null && run ? run.score : 0)
  useEffect(() => { if (run) { store(saveKey, { version: 1, seed: run.seed, startedAt: run.startedAt, history: run.history }); if (run.endedAt !== null) store(bestKey, bestScore) } }, [run, bestScore])
  function start() { setBest(bestScore); setRun(createTileRun(crypto.randomUUID())); setError('') }
  function act(data) { try { setRun(advanceTile(run, data)); setError('') } catch (e) { setError(e.message) } }
  return <>
    {run ? <TileRun key={run.seed} run={publicTileRun(run)} solo onAction={act}><div className="tile-replay"><button onClick={start}>{run.endedAt !== null ? 'Play again →' : 'Abandon run & start again'}</button></div></TileRun>
      : <div className="tile-fit"><div className="tile-heading"><h1>Tile Fit</h1><p>A little space. A big piece. One more clear.</p></div><div className="tile-start"><p>Place pieces from a continuously refilled tray. Clear rows, columns and 3×3 boxes. Leave room for an oversized piece every ten placements.</p><button className="primary" onClick={start}>Play →</button></div></div>}
    {bestScore > 0 && <p className="hint">Device best · {bestScore.toLocaleString()} points. Piece sequences vary between runs.</p>}
    {run?.endedAt === null && <p className="hint">Progress saves on this device. The elapsed clock includes time away; it does not affect your score.</p>}
    {error && <p className="notice" role="alert">{error}</p>}
  </>
}
export default function TileFit({ room, action, connected }) {
  if (!room) return <SoloTile />
  const host = room.me === room.hostId
  if (room.phase === 'lobby') return <><h2>Make every block count.</h2><p>9×9 board, three pieces, continuous refills. Save space for the oversized piece every ten placements.</p><fieldset className="lobby-settings" disabled={!host || !connected}><legend>Play mode</legend><label>Mode<select value={room.tileMode} onChange={(e) => action({ type: 'tile-options', mode: e.target.value })}><option value="competitive">Score race · private boards</option><option value="cooperative">Co-op · shared board & tray</option></select></label></fieldset><p>{room.tileMode === 'cooperative' ? 'Anyone may place any tray piece. The shared board updates after each move; stale placements must be chosen again. Earn one team score, including contributions from players who leave.' : 'Everyone gets the same piece sequence, an empty private board and no time limit. Play until none of your three pieces fits; the highest score wins once all runs finish. Ties share the win.'}</p><button className="primary wide" disabled={!connected || !host || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : 'Start Tile Fit →' : 'Waiting for the host'}</button></>
  const g = room.game, standings = [...g.standings].sort((a, b) => b.score - a.score), eligible = standings.filter((s) => !s.forfeit), send = (data) => action({ ...data, revision: g.run.revision, matchId: g.matchId })
  return <TileRun key={g.matchId} run={g.run} serverNow={g.serverNow} connected={connected && room.phase === 'playing'} onAction={send}>
    <section className="tile-standings"><h3>{g.mode === 'cooperative' ? 'Crew contributions' : 'The score race'}</h3><ol>{standings.map((s) => <li key={s.playerId}><span>{s.name}{s.playerId === room.me ? ' (you)' : ''}{s.left ? ' · left' : ''}</span><b>{s.score.toLocaleString()} <small>· {s.moves} pieces{g.mode === 'competitive' && s.done ? s.forfeit ? ' · retired' : ' · finished' : ''}</small></b></li>)}</ol></section>
    {g.mode === 'competitive' && g.run.endedAt === null && <button disabled={!connected} onClick={() => send({ type: 'tile-forfeit' })}>Retire from this race</button>}
    {g.mode === 'cooperative' && <p className="hint">Team score includes contributions from players who left.</p>}
    {room.phase === 'finished' && g.mode === 'competitive' && <p className="notice" role="status">{eligible.length ? eligible.filter((s) => s.score === eligible[0].score).map((s) => s.name).join(' & ') + ' wins!' : 'All players retired.'}</p>}
    {room.phase === 'finished' && <p className="hint">The host can return to the lobby for a fresh run.</p>}
  </TileRun>
}
