export function neighbors(index, size) {
  const x = index % size,
    y = Math.floor(index / size),
    out = []
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && x + dx >= 0 && x + dx < size && y + dy >= 0 && y + dy < size)
        out.push((y + dy) * size + x + dx)
  return out
}
export function mineBoard(size, count, safe, random = Math.random) {
  const banned = new Set([safe, ...neighbors(safe, size)])
  const spots = Array.from({ length: size * size }, (_, i) => i).filter((i) => !banned.has(i))
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[spots[i], spots[j]] = [spots[j], spots[i]]
  }
  const mines = new Set(spots.slice(0, count))
  return Array.from({ length: size * size }, (_, i) =>
    mines.has(i) ? -1 : neighbors(i, size).filter((n) => mines.has(n)).length,
  )
}
export function uncover(board, revealed, flags, start, size) {
  if (flags.includes(start) || revealed.includes(start)) return revealed
  const open = new Set(revealed),
    todo = [start],
    flagged = new Set(flags)
  while (todo.length) {
    const i = todo.pop()
    if (open.has(i) || flagged.has(i)) continue
    open.add(i)
    if (board[i] === 0)
      todo.push(...neighbors(i, size).filter((n) => !open.has(n) && !flagged.has(n)))
  }
  return [...open]
}
export function snakeStep(state, direction, size = 20, random = Math.random) {
  if (state.over) return state
  const [x, y] = state.body[0],
    head = [x + direction[0], y + direction[1]],
    eat = head[0] === state.food[0] && head[1] === state.food[1]
  const body = eat ? state.body : state.body.slice(0, -1)
  if (
    head.some((n) => n < 0 || n >= size) ||
    body.some((p) => p[0] === head[0] && p[1] === head[1])
  )
    return { ...state, over: true }
  const next = [head, ...body],
    empty = []
  if (eat)
    for (let row = 0; row < size; row++)
      for (let col = 0; col < size; col++)
        if (!next.some((p) => p[0] === col && p[1] === row)) empty.push([col, row])
  return {
    body: next,
    food: eat ? empty[Math.floor(random() * empty.length)] || [-1, -1] : state.food,
    score: state.score + Number(eat),
    over: !empty.length && eat,
    won: !empty.length && eat,
  }
}
