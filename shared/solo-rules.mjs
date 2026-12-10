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
function fillSnakeFoods(body, foods, count, size, random) {
  const next = foods.slice(0, count),
    occupied = new Set([...body, ...next].map(([x, y]) => `${x},${y}`)),
    empty = []
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (!occupied.has(`${x},${y}`)) empty.push([x, y])
  while (next.length < count && empty.length) {
    const index = Math.min(empty.length - 1, Math.floor(random() * empty.length))
    next.push(empty.splice(index, 1)[0])
  }
  return next
}
export function createSnakeState(foodCount = 3, size = 20, random = Math.random) {
  const body = [
    [9, 10],
    [8, 10],
    [7, 10],
  ],
    count = Math.max(1, Math.floor(foodCount))
  return {
    body,
    foods: fillSnakeFoods(body, [], count, size, random),
    foodCount: count,
    score: 0,
    over: false,
  }
}
export function snakeStep(state, direction, size = 20, random = Math.random) {
  if (state.over) return state
  const foods = state.foods,
    [x, y] = state.body[0],
    head = [x + direction[0], y + direction[1]],
    foodIndex = foods.findIndex(([foodX, foodY]) => head[0] === foodX && head[1] === foodY),
    eat = foodIndex !== -1
  const body = eat ? state.body : state.body.slice(0, -1)
  if (
    head.some((n) => n < 0 || n >= size) ||
    body.some((p) => p[0] === head[0] && p[1] === head[1])
  )
    return { ...state, over: true }
  const next = [head, ...body],
    foodCount = state.foodCount ?? Math.max(1, foods.length),
    remainingFoods = eat ? foods.filter((_, index) => index !== foodIndex) : foods,
    nextFoods = eat ? fillSnakeFoods(next, remainingFoods, foodCount, size, random) : foods,
    won = next.length === size * size
  return {
    ...state,
    body: next,
    foods: nextFoods,
    foodCount,
    score: state.score + Number(eat),
    over: won,
    won,
  }
}
