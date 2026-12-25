import { advanceTraffic } from '../../../shared/traffic-rules.mjs'

export function syncTrafficBackground(run, autoPaused, backgrounded, now = Date.now()) {
  if (!run || run.finishedAt !== null) return { run, autoPaused: false }

  const paused = Number.isFinite(run.pausedAt)
  if (backgrounded) {
    if (autoPaused || paused) return { run, autoPaused }
    return {
      run: advanceTraffic(run, { type: 'traffic-pause' }, now),
      autoPaused: true,
    }
  }

  if (!autoPaused) return { run, autoPaused }
  return {
    run: paused ? advanceTraffic(run, { type: 'traffic-resume' }, now) : run,
    autoPaused: false,
  }
}
