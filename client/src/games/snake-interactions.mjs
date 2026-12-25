export function snakeBoardClickAction(event, board, { running, tick, over, incomplete }) {
  if (!event?.target || !board?.contains(event.target)) return null
  if (running || tick !== 0 || over || incomplete) return null
  return 'start'
}
