export function goalAnnouncement(event, targetScore) {
  if (event?.type !== 'goal' || !event.score) return null
  if (event.scorer !== 'player' && event.scorer !== 'bot') return null
  if (!Number.isSafeInteger(event.score.player) || event.score.player < 0) return null
  if (!Number.isSafeInteger(event.score.bot) || event.score.bot < 0) return null
  if (!Number.isSafeInteger(targetScore) || targetScore < 1) return null

  const scorer = event.scorer === 'player' ? 'You' : 'Bot'
  const winner = event.score[event.scorer] >= targetScore
  return `${scorer} scored${winner ? ' and wins' : ''}. You ${event.score.player}, Bot ${event.score.bot}.`
}
