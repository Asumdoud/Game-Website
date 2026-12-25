import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advanceTraffic, createTrafficRun } from '../../../shared/traffic-rules.mjs'

test('solo backgrounding pauses and resumes route time without overriding a manual pause', async () => {
  const { syncTrafficBackground } = await import('./traffic-background.mjs').catch(() => ({}))
  assert.equal(typeof syncTrafficBackground, 'function')
  if (typeof syncTrafficBackground !== 'function') return

  const start = 1794430000000
  const active = createTrafficRun('background-test', start)
  let result = syncTrafficBackground(active, false, true, start + 100)
  assert.equal(result.autoPaused, true)
  assert.equal(result.run.pausedAt, start + 100)

  result = syncTrafficBackground(result.run, result.autoPaused, true, start + 250)
  assert.equal(result.run.revision, 1)
  assert.equal(result.autoPaused, true)

  result = syncTrafficBackground(result.run, result.autoPaused, false, start + 400)
  assert.equal(result.autoPaused, false)
  assert.equal(result.run.pausedAt, null)
  assert.equal(result.run.pausedMs, 300)

  const manuallyPausedRun = advanceTraffic(result.run, { type: 'traffic-pause' }, start + 500)
  const manuallyPaused = syncTrafficBackground(manuallyPausedRun, false, true, start + 500)
  assert.equal(manuallyPaused.autoPaused, false)
  assert.equal(manuallyPaused.run.pausedAt, start + 500)
  const stillPaused = syncTrafficBackground(manuallyPaused.run, manuallyPaused.autoPaused, false, start + 700)
  assert.equal(stillPaused.run.pausedAt, start + 500)
})
