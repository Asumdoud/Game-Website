export function isFreshRunId(previousRunId, nextRunId) {
  return typeof nextRunId === 'string' && nextRunId.length > 0 && nextRunId !== previousRunId
}
