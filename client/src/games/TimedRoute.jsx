import { routeElapsed, routePaused, routeTime } from '../../../shared/staged-run.mjs'
import { displayBestTime, useRouteBestTimes } from './best-times'
import { useRouteClock } from './route-clock'
import './traffic.css'
export default function TimedRouteView({ run, board, instructions, onReset, onPause, onResume, connected = true, serverNow, children, gameId, legacyKey, title = 'One way out.', finishedTitle = 'The road is yours.', eyebrow = 'CLEAR A LITTLE SPACE' }) {
  const now = useRouteClock(serverNow)
  const records = useRouteBestTimes(gameId, run, legacyKey)
  const done = run.finishedAt !== null
  const paused = routePaused(run)
  const activePuzzleId = run.puzzleIds[Math.min(run.stage, run.puzzleIds.length - 1)]
  return <div className="traffic-game">
    <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h2>{done ? finishedTitle : title}</h2></div><span className="pill">{Math.min(run.stage + 1, 3)} / 3 STAGES</span></div>
    <div className="traffic-stats"><strong aria-label="Elapsed time">{routeTime(routeElapsed(run, now))}</strong><span>{run.moves} moves</span><span>{run.seed.slice(0, 8)} · route</span><span>Stage {Math.min(run.stage + 1, 3)} best · {displayBestTime(records.levels[activePuzzleId])}</span><span>Route best · {displayBestTime(records.total)}</span>
      {!done && onPause && <button className="traffic-pause" disabled={!connected} onClick={paused ? onResume : onPause}>{paused ? 'Resume' : 'Pause'}</button>}
    </div>
    {!done ? <>
      <p>{instructions}</p>
      {board}
      <button className="text-button traffic-reset" disabled={!connected || paused} onClick={onReset}>↻ Reset this stage</button>
      {paused ? <p className="traffic-paused-note" role="status">Route paused. The timer and vehicle movement are frozen.</p> : <p className="hint">Pause to hold the timer and vehicle motion. Clearing a stage starts the next one automatically.</p>}
    </> : <p className="notice" role="status">All three puzzles cleared in {routeTime(routeElapsed(run))}.</p>}
    <ol className="traffic-splits">{run.splits.map((split, i) => <li key={i}>Stage {i + 1} <strong>{routeTime(split.elapsed - (run.splits[i - 1]?.elapsed || 0))}</strong><span>Best · {displayBestTime(records.levels[run.puzzleIds[i]])}</span><span>{split.moves} moves</span></li>)}</ol>
    {children}
  </div>
}
