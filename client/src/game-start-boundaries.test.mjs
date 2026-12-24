import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  dailyFiveEventId,
  dailyFiveSavedRunId,
  isBandleAudioModeChangeAllowed,
  isFreshDuelStart,
  isFirstAcceptedAction,
  isFirstBoardReveal,
  isFreshReadyLaunch,
  isFreshRunId,
  isInitialRunActivation,
  isSuccessfulFreshAudioStart,
  updatePendingStartRequest,
} from './game-start-boundaries.mjs'

test('a non-empty new run ID marks one fresh run', () => {
  assert.equal(isFreshRunId(null, 'run-1'), true)
  assert.equal(isFreshRunId(undefined, 'run-1'), true)
  assert.equal(isFreshRunId('run-1', 'run-2'), true)
})

test('an empty or repeated run ID is not a fresh run', () => {
  assert.equal(isFreshRunId('run-1', 'run-1'), false)
  assert.equal(isFreshRunId('run-1', ''), false)
  assert.equal(isFreshRunId('run-1', null), false)
  assert.equal(isFreshRunId(null, ''), false)
})

test('only a newly accepted action marks the first accepted action', () => {
  assert.equal(isFirstAcceptedAction({ accepted: true, alreadyStarted: false }), true)
  assert.equal(isFirstAcceptedAction({ accepted: false, alreadyStarted: false }), false)
  assert.equal(isFirstAcceptedAction({ accepted: true, alreadyStarted: true }), false)
})

test('only a permitted transition into a fresh running state marks initial activation', () => {
  assert.equal(isInitialRunActivation({ wasRunning: false, alreadyStarted: false, willRun: true }), true)
  assert.equal(isInitialRunActivation({ wasRunning: true, alreadyStarted: true, willRun: true }), false)
  assert.equal(isInitialRunActivation({ wasRunning: false, alreadyStarted: false, willRun: true, canStart: false }), false)
})

test('only a fresh solo ready launch is reported', () => {
  assert.equal(isFreshReadyLaunch({ solo: true, status: 'ready', alreadyReported: false }), true)
  assert.equal(isFreshReadyLaunch({ solo: false, status: 'ready', alreadyReported: false }), false)
  assert.equal(isFreshReadyLaunch({ solo: true, status: 'playing', alreadyReported: false }), false)
  assert.equal(isFreshReadyLaunch({ solo: true, status: 'ready', alreadyReported: true }), false)
})

test('only an explicit ready-to-playing Duel start is counted', () => {
  assert.equal(
    isFreshDuelStart({ action: 'start', previousPhase: 'ready', nextPhase: 'playing' }),
    true,
  )
  assert.equal(
    isFreshDuelStart({ action: 'restart', previousPhase: 'ready', nextPhase: 'ready' }),
    false,
  )
  assert.equal(
    isFreshDuelStart({ action: 'restart', previousPhase: 'playing', nextPhase: 'ready' }),
    false,
  )
  assert.equal(
    isFreshDuelStart({ action: 'resume', previousPhase: 'paused', nextPhase: 'playing' }),
    false,
  )
})

test('only the first reveal on a fresh solo board is reported', () => {
  assert.equal(isFirstBoardReveal({ isSolo: true, isFreshBoard: true, action: 'reveal' }), true)
  assert.equal(isFirstBoardReveal({ isSolo: true, isFreshBoard: true, action: 'flag' }), false)
  assert.equal(isFirstBoardReveal({ isSolo: true, isFreshBoard: false, action: 'reveal' }), false)
  assert.equal(isFirstBoardReveal({ isSolo: false, isFreshBoard: true, action: 'reveal' }), false)
})

test('only successful fresh audio playback is reported', () => {
  assert.equal(isSuccessfulFreshAudioStart({ succeeded: true, resuming: false }), true)
  assert.equal(isSuccessfulFreshAudioStart({ succeeded: false, resuming: false }), false)
  assert.equal(isSuccessfulFreshAudioStart({ succeeded: true, resuming: true }), false)
})

test('Daily Five IDs are stable per day and saved run', () => {
  assert.equal(dailyFiveEventId('2026-12-22', 'local-run-a'), 'daily-five:2026-12-22:local-run-a')
  assert.equal(dailyFiveEventId('2026-12-22', 'local-run-a'), dailyFiveEventId('2026-12-22', 'local-run-a'))
  assert.notEqual(dailyFiveEventId('2026-12-22', 'local-run-a'), dailyFiveEventId('2026-12-22', 'local-run-b'))
  assert.notEqual(dailyFiveEventId('2026-12-22', 'local-run-a'), dailyFiveEventId('2026-12-23', 'local-run-a'))
})

test('Daily Five saved IDs require at least one accepted guess', () => {
  assert.equal(dailyFiveSavedRunId({ guesses: ['CRANE'], startRunId: 'local-run-a' }), 'local-run-a')
  assert.equal(dailyFiveSavedRunId(['CRANE']), null)
  assert.equal(dailyFiveSavedRunId({ guesses: [], startRunId: 'local-run-a' }), null)
  assert.equal(dailyFiveSavedRunId({ guesses: ['bad'], startRunId: 'local-run-a' }), null)
  assert.equal(dailyFiveSavedRunId({ guesses: ['CRANE'], startRunId: '' }), null)
})

test('a Bandle start retry keeps its event ID and original settings', () => {
  let generated = 0
  const createEventId = () => `bandle-run-${++generated}`
  const originalOptions = { artists: ['Original Artist'], genres: ['Indie'] }
  let pending = updatePendingStartRequest(null, {
    mode: 'layered',
    songOptions: originalOptions,
    createEventId,
  })

  originalOptions.genres.push('Changed after failure')
  pending = updatePendingStartRequest(pending, {
    mode: 'one-at-a-time',
    songOptions: { artists: ['Changed Artist'], genres: ['Pop'] },
    createEventId,
  })

  assert.deepEqual(pending, {
    eventId: 'bandle-run-1',
    mode: 'layered',
    songOptions: { artists: ['Original Artist'], genres: ['Indie'] },
  })
  assert.equal(generated, 1)

  pending = updatePendingStartRequest(pending, {
    completed: true,
    countRecorded: true,
    createEventId,
  })
  assert.equal(pending, null)
  pending = updatePendingStartRequest(null, {
    mode: 'one-at-a-time',
    songOptions: { artists: ['Changed Artist'], genres: ['Pop'] },
    createEventId,
  })
  assert.equal(pending.eventId, 'bandle-run-2')
  assert.equal(generated, 2)
})

test('a Bandle start keeps its pending ID until the count write is confirmed', () => {
  let generated = 0
  const createEventId = () => `bandle-run-${++generated}`
  const pending = updatePendingStartRequest(null, {
    mode: 'layered',
    songOptions: {},
    createEventId,
  })

  const afterFailedCount = updatePendingStartRequest(pending, {
    completed: true,
    countRecorded: false,
    createEventId,
  })
  assert.equal(afterFailedCount, pending)

  const afterRecordedCount = updatePendingStartRequest(afterFailedCount, {
    completed: true,
    countRecorded: true,
    createEventId,
  })
  assert.equal(afterRecordedCount, null)
  assert.equal(generated, 1)
})

test('Bandle audio mode can only change after the session is complete and counted', () => {
  assert.equal(
    isBandleAudioModeChangeAllowed({ phase: 'reveal', countNeedsRetry: false }),
    true,
  )
  assert.equal(
    isBandleAudioModeChangeAllowed({ phase: 'reveal', countNeedsRetry: true }),
    false,
  )
  assert.equal(
    isBandleAudioModeChangeAllowed({ phase: 'playing', countNeedsRetry: false }),
    false,
  )
})
