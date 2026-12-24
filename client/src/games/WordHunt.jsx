import { useEffect, useRef, useState } from 'react'
import { advanceHunt, createHuntRun, finishHunt, restoreHuntRun, publicHuntRun, huntAdjacent, isHuntWord, huntPoints, huntSolutions } from '../../../shared/word-hunt-rules.mjs'
import { routeTime } from '../../../shared/staged-run.mjs'
import { isFreshRunId } from '../game-start-boundaries.mjs'
import { reportPlayStart } from '../play-counts.mjs'
import './word-hunt.css'

const saveKey = 'afterhours-word-hunt-v1', bestKey = 'afterhours-word-hunt-best-v1'
function read(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Optional device storage. */ } }

function HuntBoard({ run, disabled, onAction }) {
  const board = useRef(null), drag = useRef(null), selected = useRef([])
  const [path, setPath] = useState([]), [tap, setTap] = useState(false)
  const [feedback, setFeedback] = useState(''), [tone, setTone] = useState('neutral')
  const word = path.map((i) => run.board[i]).join(''), valid = isHuntWord(word) && !run.found.includes(word)
  function update(next) { selected.current = next; setPath(next) }
  function extend(i) {
    const route = selected.current, previous = route.indexOf(i)
    if (previous >= 0 && previous === route.length - 2) update(route.slice(0, -1))
    else if (previous === -1 && (!route.length || huntAdjacent(route.at(-1), i))) update([...route, i])
  }
  function clear() { drag.current = null; update([]) }
  useEffect(() => {
    const cancel = () => { drag.current = null; selected.current = []; setPath([]) }
    window.addEventListener('blur', cancel); document.addEventListener('visibilitychange', cancel)
    return () => { window.removeEventListener('blur', cancel); document.removeEventListener('visibilitychange', cancel) }
  }, [])
  function submit() {
    const chosen = [...selected.current], text = chosen.map((i) => run.board[i]).join('')
    clear()
    if (chosen.length < 3) { setFeedback('Use at least three letters.'); setTone('error'); return }
    if (run.found.includes(text)) { setFeedback('Already found!'); setTone('neutral'); return }
    if (!isHuntWord(text)) { setFeedback('Not in the word list.'); setTone('error'); return }
    onAction({ type: 'hunt-word', path: chosen })
    setFeedback(`Submitted ${text}`); setTone('success')
  }
  function move(e) {
    if (!drag.current || drag.current.id !== e.pointerId || disabled) return
    const last = drag.current.point, distance = Math.hypot(e.clientX - last.x, e.clientY - last.y)
    const cells = [...board.current.querySelectorAll('[data-letter]')].map((el, i) => ({ i, rect: el.getBoundingClientRect() }))
    const steps = Math.max(1, Math.ceil(distance / 8))
    for (let n = 1; n <= steps; n++) {
      const x = last.x + (e.clientX - last.x) * n / steps, y = last.y + (e.clientY - last.y) * n / steps
      const hit = cells.find(({ rect: r }) => Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) < r.width * .48)
      if (hit) extend(hit.i)
    }
    drag.current.point = { x: e.clientX, y: e.clientY }
  }
  return <>
    <div className={`hunt-board ${disabled ? 'ended' : ''}`} ref={board} role="group" aria-label="Four by four Word Hunt board"
      onPointerMove={move} onPointerUp={(e) => { if (drag.current?.id === e.pointerId) { move(e); drag.current = null; if (board.current.hasPointerCapture(e.pointerId)) board.current.releasePointerCapture(e.pointerId); submit() } }}
      onPointerCancel={clear} onLostPointerCapture={() => { if (drag.current) clear() }}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><polyline points={path.map((i) => `${14 + 24 * (i % 4)},${14 + 24 * Math.floor(i / 4)}`).join(' ')} /></svg>
      {run.board.map((letter, i) => <button data-letter key={i} disabled={disabled} className={path.includes(i) ? 'traced' : ''} aria-pressed={path.includes(i)} aria-label={`Row ${Math.floor(i / 4) + 1} column ${i % 4 + 1}, ${letter}`}
        onPointerDown={(e) => {
          if (tap || disabled || e.button !== 0 || !e.isPrimary) return
          e.preventDefault(); update([i]); setFeedback(''); drag.current = { id: e.pointerId, point: { x: e.clientX, y: e.clientY } }; board.current.setPointerCapture(e.pointerId)
        }}
        onClick={(e) => { e.currentTarget.focus(); if (tap || e.detail === 0) { extend(i); setFeedback('') } }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { clear(); return }
          const delta = { ArrowUp: -4, ArrowDown: 4, ArrowLeft: -1, ArrowRight: 1 }[e.key]
          if (delta) { e.preventDefault(); const next = i + delta; if (next >= 0 && next < 16 && (Math.abs(delta) === 4 || Math.floor(next / 4) === Math.floor(i / 4))) board.current.querySelectorAll('[data-letter]')[next].focus() }
        }}>{letter}</button>)}
    </div>
    <div className={`hunt-feedback ${path.length ? valid ? 'success' : 'neutral' : tone}`} role="status">{path.length ? word + (valid ? ` +${huntPoints(word.length)}` : '') : feedback || 'Drag through neighboring letters.'}</div>
    <div className="hunt-actions"><button disabled={disabled || run.layout >= 3} onClick={() => { clear(); setFeedback('Board shuffled!'); setTone('neutral'); onAction({ type: 'hunt-shuffle' }) }} aria-label={`${3 - run.layout} shuffles left`}>⇄ Shuffle <span>×{3 - run.layout}</span></button></div>
    <div className="hunt-access"><label><input type="checkbox" checked={tap} onChange={(e) => { clear(); setTap(e.target.checked) }} /> Tap / keyboard controls</label><button disabled={disabled || path.length < 3} onClick={submit}>Submit word</button><button disabled={!path.length} onClick={clear}>Clear path</button></div>
    <p className="hint">Connect 3+ letters horizontally, vertically or diagonally. No tile twice per word. Backtrack one tile to undo. Keyboard: arrows move focus, Space selects, Submit word sends, Escape clears.</p>
  </>
}
function HuntRun({ run, serverNow, connected = true, onAction, children, heading = 'h2' }) {
  const Heading = heading
  const [clock, setClock] = useState(() => ({ now: Date.now(), offset: serverNow === undefined ? 0 : serverNow - Date.now() })), [look, setLook] = useState(false)
  useEffect(() => {
    const offset = serverNow === undefined ? 0 : serverNow - Date.now()
    const t = setInterval(() => setClock({ now: Date.now(), offset }), 50)
    return () => clearInterval(t)
  }, [serverNow])
  const remaining = Math.max(0, run.deadline - clock.now - clock.offset), ended = run.endedAt !== null
  return <div className="word-hunt">
    <div className="hunt-title"><Heading>Word Hunt</Heading><p>Find words fast on a 4×4 grid with three same-letter shuffles.</p></div>
    <div className="hunt-stats"><div><strong>{run.score.toLocaleString()}</strong><span>SCORE</span></div><div className={remaining <= 10000 && !ended ? 'urgent' : ''}><strong>{routeTime(remaining)}</strong><span>TIME</span></div></div>
    {ended && !look ? <div className="hunt-result"><span className="eyebrow">ROUND COMPLETE</span><h3>{run.score.toLocaleString()} points</h3><p>{run.found.length} words found in two minutes.</p><button onClick={() => setLook(true)}>Look at the board</button>{children}</div> : <><HuntBoard key={run.layout} run={run} disabled={!connected || remaining === 0 || ended} onAction={onAction} />{children}</>}
    {run.found.length > 0 && <section className="hunt-words"><h3>Words found ({run.found.length})</h3><div>{run.found.map((word) => <span key={word}>{word} <small>{huntPoints(word.length)}</small></span>)}</div></section>}
    {ended && look && <MissedWords run={run} />}
    <details className="hunt-rules"><summary>Rules, scoring & word list</summary><p>3 letters = 100; 4 = 400; 5 = 800; 6–16 = 2,000. Each word scores once, even after a shuffle. Q is one letter, not an automatic Qu. Three shuffles preserve the exact letter multiset; the clock keeps running. No daily lock: replay whenever you like.</p><p>Public-domain ENABLE2K word list by M. Cooper and Alan Beale; 171,108 playable entries. Exact word acceptance and generated boards can differ from Play Daily. Original code and graphics. <a href="https://github.com/BartMassey/wordlists">Word-list source</a></p></details>
  </div>
}
function MissedWords({ run }) {
  const [words] = useState(() => [...huntSolutions(run.board).keys()].filter((w) => !run.found.includes(w)).sort((a, b) => b.length - a.length || a.localeCompare(b)))
  return <details className="hunt-rules"><summary>Words still on this board ({words.length})</summary><p>{words.join(' · ') || 'You found them all!'}</p></details>
}
function SoloHunt() {
  const [run, setRun] = useState(() => restoreHuntRun(read(saveKey))), [best, setBest] = useState(() => read(bestKey)), [error, setError] = useState('')
  useEffect(() => {
    if (!run) return
    store(saveKey, { version: run.version, seed: run.seed, startedAt: run.startedAt, history: run.history })
    if (run.endedAt !== null) store(bestKey, Math.max(Number.isFinite(best) ? best : 0, run.score))
    const t = setInterval(() => setRun((current) => finishHunt(current)), 100)
    return () => clearInterval(t)
  }, [run, best])
  const bestScore = Math.max(Number.isFinite(best) ? best : 0, run?.endedAt !== null && run ? run.score : 0)
  function start() {
    const nextRun = createHuntRun(crypto.randomUUID())
    setBest(bestScore); setError(''); setRun(nextRun)
    if (isFreshRunId(run?.seed, nextRun.seed))
      void reportPlayStart({ gameId: 'hunt-solo', eventId: nextRun.seed })
  }
  function act(action) { try { setRun(advanceHunt(run, action)); setError('') } catch (e) { setError(e.message) } }
  return <>
    {!run ? <div className="word-hunt"><div className="hunt-title"><h1>Word Hunt</h1><p>Two minutes. Sixteen letters. How many words can you find?</p></div><div className="hunt-start"><p>Trace neighboring tiles in any direction. Longer words score more. You have three shuffles, using the same letters.</p><button className="primary" onClick={start}>Play →</button></div></div>
      : <HuntRun heading="h1" key={run.seed} run={publicHuntRun(run)} onAction={act}><div className="hunt-actions"><button onClick={start}>{run.endedAt !== null ? 'Play again →' : 'Abandon round & start again'}</button></div></HuntRun>}
    {bestScore > 0 && <p className="hint">Device best · {bestScore.toLocaleString()} points. Boards vary between rounds.</p>}
    {run && run.endedAt === null && <p className="hint">Progress saves on this device. The two-minute clock continues through reloads, hidden tabs and leaving the game.</p>}
    {error && <p className="notice" role="alert">{error}</p>}
  </>
}
function HuntLobby({ room, action, connected }) {
  const host = room.me === room.hostId
  return <><h2>Find your words.</h2><p>Everyone starts together with the same sixteen letters and two minutes. Trace adjacent tiles without reusing a tile. Three same-letter shuffles keep the hunt moving.</p><fieldset className="lobby-settings" disabled={!host || !connected}><legend>Play mode</legend><label>Mode<select value={room.huntMode} onChange={(e) => action({ type: 'hunt-options', mode: e.target.value })}><option value="competitive">Race · private boards</option><option value="cooperative">Co-op · shared words & shuffles</option></select></label></fieldset><p>{room.huntMode === 'cooperative' ? 'Discover words together on one shared board. Each word scores once for the team. Anyone can use one of the three shared shuffles; it clears active paths for everyone.' : 'Find words on your own board. Everyone gets three independent shuffles; opponents’ words stay private until time is up. Highest score wins; ties share the win.'}</p><button className="primary wide" disabled={!connected || !host || room.players.length < 2} onClick={() => action({ type: 'start' })}>{host ? room.players.length < 2 ? 'Invite one friend to begin' : 'Start two-minute round →' : 'Waiting for the host'}</button></>
}
export default function WordHunt({ room, action, connected }) {
  if (!room) return <SoloHunt />
  if (room.phase === 'lobby') return <HuntLobby room={room} action={action} connected={connected} />
  const g = room.game, standings = [...g.standings].sort((a, b) => b.score - a.score), finished = room.phase === 'finished'
  return <HuntRun key={g.matchId} run={g.run} connected={connected} serverNow={g.serverNow} onAction={(data) => action({ ...data, layout: g.run.layout, matchId: g.matchId })}>
    <section className="hunt-standings"><h3>{g.mode === 'cooperative' ? 'Crew contributions' : 'The race'}</h3><ol>{standings.map((s) => <li key={s.playerId}><span>{s.name}{s.playerId === room.me ? ' (you)' : ''}{s.left ? ' · left' : ''}</span><b>{s.score.toLocaleString()} <small>· {s.words} words</small></b></li>)}</ol></section>
    {g.mode === 'cooperative' && <p className="hint">Shared score includes words contributed by players who left.</p>}
    {finished && g.mode === 'competitive' && <><p className="notice" role="status">{standings.filter((s) => s.score === standings[0].score).map((s) => s.name).join(' & ')} wins!</p><details className="hunt-rules"><summary>Compare everyone’s words</summary>{standings.map((s) => <p key={s.playerId}><b>{s.name}:</b> {s.found.join(' · ') || 'No words'}</p>)}</details></>}
    {finished && <p className="hint">The host can return to the lobby to play another round.</p>}
  </HuntRun>
}
