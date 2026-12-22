export const WIDTH = 720
export const HEIGHT = 480
export const BRICK_ROWS = 5
export const BRICK_COLS = 10
export const makeBricks = () => Array.from({ length: BRICK_ROWS * BRICK_COLS }, (_, id) => ({
  id, x: 30 + (id % BRICK_COLS) * 66, y: 52 + Math.floor(id / BRICK_COLS) * 28, alive: true,
}))
export function createBreakout(seed = 'solo') {
  return { seed, score: 0, lives: 3, level: 1, status: 'ready', paddle: 310, ball: { x: 360, y: 420, vx: 3.2, vy: -4.2 }, bricks: makeBricks(), feedback: { id: 0, x: 360, y: 420 } }
}
export function breakoutStep(state, input = {}, dt = 1) {
  if (!state) return state
  if (input.pause) {
    if (state.status === 'paused') {
      const { resumeStatus, ...rest } = state
      return { ...rest, status: resumeStatus === 'playing' ? 'playing' : 'ready' }
    }
    if (state.status === 'playing' || state.status === 'ready') return { ...state, status: 'paused', resumeStatus: state.status }
    return state
  }
  if (!['playing', 'ready'].includes(state.status)) return state
  const paddle = Math.max(0, Math.min(WIDTH - 100, Number.isFinite(input.paddle) ? input.paddle - 50 : state.paddle))
  let next = { ...state, paddle, ball: { ...state.ball }, bricks: state.bricks.map((brick) => ({ ...brick })), wallCleared: false }
  if (input.launch && next.status === 'ready') next.status = 'playing'
  if (next.status === 'ready') { next.ball.x = paddle + 50; return next }
  const b = next.ball
  const delta = Math.max(0, Math.min(2, Number.isFinite(dt) ? dt : 1))
  b.x += b.vx * delta; b.y += b.vy * delta
  const feedback = (x, y) => { next.feedback = { id: (next.feedback?.id ?? 0) + 1, x, y } }
  if (b.x < 8 || b.x > WIDTH - 8) { b.vx *= -1; b.x = Math.max(8, Math.min(WIDTH - 8, b.x)) }
  if (b.y < 8) { b.vy = Math.abs(b.vy); b.y = 8 }
  if (b.vy > 0 && b.y >= 426 && b.y <= 442 && b.x >= paddle - 9 && b.x <= paddle + 109) {
    const offset = (b.x - (paddle + 50)) / 50
    const speed = Math.min(8.2, Math.hypot(b.vx, b.vy) * 1.018)
    b.vx = offset * speed * 0.82; b.vy = -Math.sqrt(speed * speed - b.vx * b.vx); b.y = 426
    feedback(b.x, b.y)
  }
  const brick = next.bricks.find((item) => item.alive && b.x + 7 > item.x && b.x - 7 < item.x + 60 && b.y + 7 > item.y && b.y - 7 < item.y + 21)
  if (brick) { brick.alive = false; b.vy *= -1; next.score += 10 * next.level; feedback(brick.x + 30, brick.y + 10.5) }
  if (b.y > HEIGHT + 8) {
    next.lives -= 1
    next.status = next.lives <= 0 ? 'lost' : 'ready'
    next.ball = { x: paddle + 50, y: 420, vx: 3.2, vy: -4.2 }
  }
  if (next.status === 'playing' && next.bricks.every((item) => !item.alive)) {
    next.level += 1; next.bricks = makeBricks(); next.status = 'ready'
    next.ball = { x: paddle + 50, y: 420, vx: 3.2, vy: -4.2 }
    next.wallCleared = true
  }
  return next
}
