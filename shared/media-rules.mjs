// Future audio-dependent games MUST declare exclusive audio in catalog metadata.
export const exclusiveAudioGames = new Set([
  'songless',
  'songless-multiplayer',
  'bandle',
  'bandle-multiplayer',
  'layered',
  'rhythm-plus',
])
export function usesExclusiveAudio(id, catalog = []) {
  return (
    exclusiveAudioGames.has(id) || catalog.some((g) => g.id === id && g.audioFocus === 'exclusive')
  )
}
export function formatTime(seconds) {
  const n = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
}
