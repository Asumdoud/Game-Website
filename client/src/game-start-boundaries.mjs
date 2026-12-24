export function isFreshRunId(previousRunId, nextRunId) {
  return typeof nextRunId === 'string' && nextRunId.length > 0 && nextRunId !== previousRunId
}

export function isFirstAcceptedAction({ accepted, alreadyStarted }) {
  return accepted === true && alreadyStarted === false
}

export function isInitialRunActivation({
  wasRunning,
  alreadyStarted,
  willRun,
  canStart = true,
}) {
  return wasRunning === false && alreadyStarted === false && willRun === true && canStart === true
}

export function isFreshReadyLaunch({ solo, status, alreadyReported }) {
  return solo === true && status === 'ready' && alreadyReported === false
}

export function isFreshDuelStart({ action, previousPhase, nextPhase }) {
  return action === 'start' && previousPhase === 'ready' && nextPhase === 'playing'
}

export function isBandleAudioModeChangeAllowed({ phase, countNeedsRetry }) {
  return phase === 'reveal' && countNeedsRetry === false
}

export function isFirstBoardReveal({ isSolo, isFreshBoard, action }) {
  return isSolo === true && isFreshBoard === true && action === 'reveal'
}

export function isSuccessfulFreshAudioStart({ succeeded, resuming }) {
  return succeeded === true && resuming === false
}

export function updatePendingStartRequest(
  pendingRequest,
  { mode, songOptions, completed = false, countRecorded = false, createEventId },
) {
  if (completed === true && countRecorded === true) return null
  if (pendingRequest) return pendingRequest
  return {
    eventId: createEventId(),
    mode,
    songOptions: {
      ...songOptions,
      artists: [...(songOptions.artists || [])],
      genres: [...(songOptions.genres || [])],
    },
  }
}

export function dailyFiveEventId(day, runId) {
  return `daily-five:${day}:${runId}`
}

export function dailyFiveSavedRunId(saved) {
  if (
    !saved ||
    typeof saved !== 'object' ||
    Array.isArray(saved) ||
    !Array.isArray(saved.guesses) ||
    !saved.guesses.some((guess) => typeof guess === 'string' && /^[A-Z]{5}$/.test(guess)) ||
    typeof saved.startRunId !== 'string' ||
    saved.startRunId.length === 0
  ) {
    return null
  }
  return saved.startRunId
}
