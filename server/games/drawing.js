import { randomInt } from 'node:crypto'
const words = [
  'lighthouse',
  'astronaut',
  'penguin',
  'volcano',
  'bicycle',
  'umbrella',
  'sandwich',
  'telescope',
  'watermelon',
  'castle',
  'dragon',
  'snowman',
  'rainbow',
  'octopus',
  'guitar',
  'butterfly',
  'campfire',
  'helicopter',
  'skateboard',
  'treasure',
  'dinosaur',
  'jellyfish',
  'pizza',
  'robot',
  'cactus',
  'pirate',
  'rocket',
  'pancake',
  'tornado',
  'suitcase',
  'squirrel',
  'island',
  'submarine',
  'popcorn',
  'snowflake',
  'windmill',
  'crocodile',
  'mermaid',
  'mushroom',
  'fireworks',
]
const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const connected = (room) => room.players.filter((p) => p.socketId)
const deadline = (room) => Date.now() + room.settings.seconds * 1000
const choices = () => {
  const pool = [...words]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, 3)
}
export const isDrawing = (type) => ['sketch', 'telephone'].includes(type)
export function startDrawing(room) {
  room.game =
    room.type === 'sketch'
      ? {
          order: room.players.map((p) => p.id),
          turn: 0,
          round: 1,
          strokes: [],
          messages: [],
          guessed: [],
          choices: choices(),
        }
      : {
          order: room.players.map((p) => p.id),
          step: 0,
          chains: room.players.map((p) => ({ owner: p.id, entries: [] })),
          submitted: [],
        }
  if (room.type === 'sketch') {
    room.phase = 'choose'
    room.game.drawerId = room.game.order[0]
    room.game.deadline = Date.now() + 15000
  } else {
    room.phase = 'write'
    room.game.deadline = deadline(room)
  }
}
function nextSketch(room) {
  const g = room.game
  do {
    g.turn++
  } while (
    g.turn < g.order.length * room.settings.rounds &&
    !room.players.some((p) => p.id === g.order[g.turn % g.order.length])
  )
  if (g.turn >= g.order.length * room.settings.rounds) {
    room.phase = 'finished'
    g.deadline = null
    return
  }
  g.round = Math.floor(g.turn / g.order.length) + 1
  g.drawerId = g.order[g.turn % g.order.length]
  g.choices = choices()
  g.word = null
  g.strokes = []
  g.guessed = []
  room.phase = 'choose'
  g.deadline = Date.now() + 15000
}
function endSketch(room) {
  room.phase = 'reveal'
  room.game.deadline = Date.now() + 5000
}
function advancePhone(room) {
  const g = room.game
  // Missing or disconnected players produce an explicit blank; they never block the chain.
  for (let i = 0; i < g.order.length; i++) {
    const chain = g.chains[(i - g.step + g.order.length) % g.order.length]
    if (chain.entries.length <= g.step)
      chain.entries.push({
        author: g.order[i],
        kind: room.phase === 'draw' ? 'drawing' : 'text',
        value: room.phase === 'draw' ? [] : '(No response)',
      })
  }
  g.step++
  g.submitted = []
  if (g.step >= g.order.length) {
    room.phase = 'reveal'
    g.deadline = null
    return
  }
  room.phase = g.step % 2 ? 'draw' : 'describe'
  g.deadline = deadline(room)
}
export function drawingView(room, player) {
  const g = room.game
  if (room.type === 'sketch') {
    const reveal = ['reveal', 'finished'].includes(room.phase)
    const secondsLeft = Math.max(0, (g.deadline - Date.now()) / 1000)
    const hintCount =
      room.phase === 'drawing'
        ? Math.min(
            2,
            Math.floor((room.settings.seconds - secondsLeft) / (room.settings.seconds / 3)),
          )
        : 0
    return {
      drawerId: g.drawerId,
      round: g.round,
      turn: g.turn,
      totalTurns: g.order.length * room.settings.rounds,
      deadline: g.deadline,
      strokes: g.strokes,
      messages: g.messages.slice(-50),
      guessed: g.guessed,
      choices: player.id === g.drawerId && room.phase === 'choose' ? g.choices : [],
      word: player.id === g.drawerId || reveal || g.guessed.includes(player.id) ? g.word : null,
      hint: g.word
        ? [...g.word].map((c, i) => (c === ' ' ? ' ' : i < hintCount ? c : '_')).join(' ')
        : '',
    }
  }
  if (['reveal', 'finished'].includes(room.phase)) return { ...g }
  const index = g.order.indexOf(player.id),
    chain = g.chains[(index - g.step + g.order.length) % g.order.length]
  return {
    step: g.step,
    totalSteps: g.order.length,
    deadline: g.deadline,
    submitted: g.submitted.includes(player.id),
    submittedCount: g.submitted.length,
    previous: chain?.entries[g.step - 1] || null,
  }
}
export function drawingAction(room, player, data) {
  const g = room.game
  if (room.type === 'sketch') {
    if (data.type === 'word' && room.phase === 'choose' && player.id === g.drawerId) {
      if (!g.choices.includes(data.word)) throw Error('Choose one of your offered words.')
      g.word = data.word
      g.choices = []
      room.phase = 'drawing'
      g.deadline = deadline(room)
      return
    }
    if (data.type === 'stroke' && room.phase === 'drawing' && player.id === g.drawerId) {
      g.strokes.push(validateStroke(data.stroke))
      if (g.strokes.length > 2500) g.strokes.shift()
      return
    }
    if (
      ['clear', 'undo'].includes(data.type) &&
      room.phase === 'drawing' &&
      player.id === g.drawerId
    ) {
      if (data.type === 'clear') g.strokes = []
      else g.strokes.pop()
      return
    }
    if (
      data.type === 'guess' &&
      room.phase === 'drawing' &&
      player.id !== g.drawerId &&
      !g.guessed.includes(player.id)
    ) {
      const text = String(data.text || '')
        .trim()
        .slice(0, 100)
      if (!text) throw Error('Type a guess.')
      if (normalize(text) === normalize(g.word)) {
        const points =
          100 +
          Math.round((400 * Math.max(0, g.deadline - Date.now())) / (room.settings.seconds * 1000))
        player.score += points
        const drawer = room.players.find((p) => p.id === g.drawerId)
        if (drawer) drawer.score += 100
        g.guessed.push(player.id)
        g.messages.push({ name: player.name, text: 'guessed the word!', correct: true })
        if (
          connected(room)
            .filter((p) => p.id !== g.drawerId)
            .every((p) => g.guessed.includes(p.id))
        )
          endSketch(room)
      } else g.messages.push({ name: player.name, text })
      return
    }
  } else if (data.type === 'entry' && ['write', 'draw', 'describe'].includes(room.phase)) {
    if (g.submitted.includes(player.id)) throw Error('Your response is already in.')
    const index = g.order.indexOf(player.id)
    if (index < 0) throw Error('You are not in this chain.')
    const chain = g.chains[(index - g.step + g.order.length) % g.order.length]
    let value
    if (room.phase === 'draw') {
      if (!Array.isArray(data.strokes) || !data.strokes.length || data.strokes.length > 1500)
        throw Error('Add a drawing first.')
      value = data.strokes.map(validateStroke)
    } else {
      value = typeof data.text === 'string' ? data.text.trim().slice(0, 200) : ''
      if (!value) throw Error('Write a sentence first.')
    }
    chain.entries.push({
      author: player.id,
      kind: room.phase === 'draw' ? 'drawing' : 'text',
      value,
    })
    g.submitted.push(player.id)
    if (connected(room).every((p) => g.submitted.includes(p.id))) advancePhone(room)
    return
  }
  throw Error('That action is not available.')
}
export function validateStroke(s) {
  if (
    !s ||
    !/^#[0-9a-fA-F]{6}$/.test(s.color) ||
    !Number.isFinite(s.width) ||
    s.width < 1 ||
    s.width > 40 ||
    !Array.isArray(s.points) ||
    !s.points.length ||
    s.points.length > 300
  )
    throw Error('Invalid brush stroke.')
  if (
    s.points.some(
      (p) =>
        !Array.isArray(p) || p.length !== 2 || p.some((n) => !Number.isFinite(n) || n < 0 || n > 1),
    )
  )
    throw Error('Invalid drawing coordinates.')
  return { color: s.color, width: s.width, points: s.points }
}
export function drawingTick(room, now = Date.now()) {
  const g = room.game
  if (!g?.deadline || now < g.deadline) return false
  if (room.type === 'telephone') advancePhone(room)
  else if (room.phase === 'choose') {
    g.word = g.choices[0]
    g.choices = []
    room.phase = 'drawing'
    g.deadline = deadline(room)
  } else if (room.phase === 'drawing') endSketch(room)
  else if (room.phase === 'reveal') nextSketch(room)
  return true
}
export function drawingLeave(room, player) {
  if (room.players.length < (room.type === 'telephone' ? 3 : 2)) {
    room.phase = 'lobby'
    room.game = null
    return
  }
  if (room.type === 'sketch') {
    if (room.game.drawerId === player.id) nextSketch(room)
  } // Telephone keeps its original order and fills departed seats with explicit blanks.
}
