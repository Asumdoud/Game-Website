import { routeTime } from '../../../shared/staged-run.mjs'
import { displayBestTime, routeRecordKey, useRouteBestTimes } from './best-times'
import { routeProgressLabel } from './multiplayer-route.mjs'
import { useRouteClock } from './route-clock'
import './traffic.css'
export default function TimedRouteView({ run, board, instructions, onReset, connected = true, serverNow, children, gameId, legacyKey, title = 'One way out.', finishedTitle = 'The road is yours.', eyebrow = 'CLEAR A LITTLE SPACE' }) {
  const now = useRouteClock(serverNow)
  const startStage = run.startStage ?? 0
  const routeLength = run.routeLength ?? run.puzzleIds.length
  const routeStage = Math.min(run.stage, routeLength - 1)
  const tier = startStage + routeStage + 1
  const records = useRouteBestTimes(gameId, run, legacyKey, routeRecordKey({ startStage, routeLength, boardSize: run.boardSize }))
  const done = run.finishedAt !== null
  const activePuzzleId = run.puzzleIds[routeStage]
  return <div className="traffic-game">
    <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h2>{done ? finishedTitle : title}</h2></div><span className="pill">{routeProgressLabel(run)}</span></div>
    <div className="traffic-stats"><strong aria-label="Elapsed time">{routeTime((run.finishedAt ?? now) - run.startedAt)}</strong><span>{run.moves} moves</span><span>{run.seed.slice(0, 8)} · route</span><span>Tier {tier} best · {displayBestTime(records.levels[activePuzzleId])}</span><span>Route best · {displayBestTime(records.total)}</span></div>
    {!done ? <>
      <p>{instructions}</p>
      {board}
      <button className="text-button traffic-reset" disabled={!connected} onClick={onReset}>↻ Reset this stage</button>
      <p className="hint">The clock keeps running through resets, reloads and time away. Clearing a stage starts the next one automatically.</p>
    </> : <p className="notice" role="status">All {routeLength} stages cleared in {routeTime(run.finishedAt - run.startedAt)}.</p>}
    <ol className="traffic-splits">{run.splits.map((split, i) => <li key={i}>Tier {startStage + i + 1} · Route {i + 1} <strong>{routeTime(split.elapsed - (run.splits[i - 1]?.elapsed || 0))}</strong><span>Best · {displayBestTime(records.levels[run.puzzleIds[i]])}</span><span>{split.moves} moves</span></li>)}</ol>
    {children}
  </div>
}
