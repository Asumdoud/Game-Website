import { useEffect, useState } from 'react'
import { routeTime } from '../../../shared/staged-run.mjs'
import './traffic.css'
export default function TimedRouteView({ run, board, instructions, onReset, connected = true, serverNow, children, title = 'One way out.', finishedTitle = 'The road is yours.', eyebrow = 'CLEAR A LITTLE SPACE' }) {
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => {
    const receivedAt = Date.now()
    const timer = setInterval(() => setClock(serverNow ? serverNow + Date.now() - receivedAt : Date.now()), 100)
    return () => clearInterval(timer)
  }, [serverNow])
  const now = clock
  const done = run.finishedAt !== null
  return <div className="traffic-game">
    <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h2>{done ? finishedTitle : title}</h2></div><span className="pill">{Math.min(run.stage + 1, 3)} / 3 STAGES</span></div>
    <div className="traffic-stats"><strong aria-label="Elapsed time">{routeTime((run.finishedAt ?? now) - run.startedAt)}</strong><span>{run.moves} moves</span><span>{run.seed.slice(0, 8)} · route</span></div>
    {!done ? <>
      <p>{instructions}</p>
      {board}
      <button className="text-button traffic-reset" disabled={!connected} onClick={onReset}>↻ Reset this stage</button>
      <p className="hint">The clock keeps running through resets, reloads and time away. Clearing a stage starts the next one automatically.</p>
    </> : <p className="notice" role="status">All three puzzles cleared in {routeTime(run.finishedAt - run.startedAt)}.</p>}
    <ol className="traffic-splits">{run.splits.map((split, i) => <li key={i}>Stage {i + 1} <strong>{routeTime(split.elapsed - (run.splits[i - 1]?.elapsed || 0))}</strong><span>{split.moves} moves</span></li>)}</ol>
    {children}
  </div>
}
