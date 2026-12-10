import { randomInt, randomUUID } from 'node:crypto'
import { packs } from '../cards.js'
const shuffle = (items, random = () => randomInt(2 ** 32) / 2 ** 32) => {
  const values = [...items]
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
}
export const temporaryPlayWager = (roundsPlayed) => Math.max(1, Math.ceil(roundsPlayed / 3 - 1))
export const defaultCardOptions = () => ({
  mode: 'classic',
  target: 0,
  packingHeat: false,
  meritocracy: false,
})
export function normalizeCardOptions(value) {
  if (value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value)))
    throw Error('Invalid card-game settings.')
  const o = { ...defaultCardOptions(), ...value }
  if (
    !['classic', 'practice'].includes(o.mode) ||
    !Number.isInteger(o.target) ||
    o.target < 0 ||
    o.target > 30 ||
    typeof o.packingHeat !== 'boolean' ||
    typeof o.meritocracy !== 'boolean'
  )
    throw Error('Invalid card-game settings.')
  return {
    mode: o.mode,
    target: o.target,
    packingHeat: o.packingHeat,
    meritocracy: o.meritocracy,
  }
}
export function setCardBots(room, count) {
  if (room.phase !== 'lobby' || !Number.isInteger(count) || count < 0 || count > 9)
    throw Error('Choose zero to nine computer players in the lobby.')
  const people = room.players.filter((p) => !p.bot)
  if (people.length + count > 10)
    throw Error('The room holds ten people and computer players combined.')
  if (room.cardOptions?.mode === 'practice' && count)
    throw Error('Practice uses your own hand without opponents.')
  const previous = room.players.filter((p) => p.bot)
  room.players = [
    ...people,
    ...Array.from(
      { length: count },
      (_, i) =>
        previous[i] || {
          id: randomUUID(),
          name: `Rando ${i + 1}`,
          bot: true,
          socketId: null,
          score: 0,
          hand: [],
          color: '#8c7ba4',
        },
    ),
  ]
}
export function selectedCardContent(room, { requirePlayable = true } = {}) {
  if (
    !Array.isArray(room.enabled) ||
    !room.enabled.length ||
    room.enabled.some((id) => !Object.hasOwn(packs, id))
  )
    throw Error('Select at least one valid card pack.')
  const unique = (cards, prompt = false) => {
    const seen = new Map()
    for (const card of cards) {
      const key = card.text.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/_+/g, '_').replace(/\s+/g, ' ').trim().toLowerCase() + (prompt ? `|${card.pick}|${card.draw || 0}` : '')
      if (!seen.has(key)) seen.set(key, card)
    }
    return [...seen.values()]
  }
  const content = {
    prompts: unique(room.enabled.flatMap((pack) =>
      packs[pack].prompts.map((p, index) => ({
        id: typeof p === 'object' && p.sourceId ? p.sourceId : `${pack}-prompt-${index}`,
        pack,
        ...(typeof p === 'string' ? { text: p, pick: 1, draw: 0 } : p),
      })),
    ), true),
    answers: unique(room.enabled.flatMap((pack) =>
      packs[pack].answers.map((answer, index) => ({
        sourceId: typeof answer === 'object' ? answer.sourceId : `${pack}-answer-${index}`,
        pack,
        text: typeof answer === 'string' ? answer : answer.text,
      })),
    )),
  }
  if (requirePlayable && (!content.prompts.length || !content.answers.length))
    throw Error('Select packs with both black and white cards. Add a base deck to small bonus packs.')
  return content
}
function drawAnswer(room) {
  const g = room.game
  if (!g.drawPile.length) {
    g.drawPile = shuffle(g.discard, g.random)
    g.discard = []
    g.reshuffles++
  }
  if (!g.drawPile.length) throw Error('The answer deck is exhausted. Restart with more packs.')
  return g.drawPile.pop()
}
function fill(room, player, count = 10) {
  while (player.hand.length < count) player.hand.push(drawAnswer(room))
}
function nextPrompt(room) {
  const g = room.game
  if (!g.promptPile.length) g.promptPile = shuffle(g.content.prompts, g.random)
  return g.promptPile.pop()
}
export function startCards(
  room,
  now = Date.now(),
  random = () => randomInt(2 ** 32) / 2 ** 32,
) {
  room.cardOptions = normalizeCardOptions(room.cardOptions)
  const practice = room.cardOptions.mode === 'practice',
    humans = room.players.filter((p) => !p.bot)
  if (practice && (humans.length !== 1 || room.players.length !== 1))
    throw Error(
      'Practice is a solo hand workshop. Remove computer seats or start your own room.',
    )
  if (!practice && room.players.length < 3)
    throw Error('At least three seats are needed. Add computer players for a solo match.')
  if (room.players.some((p) => !p.bot && !p.socketId))
    throw Error('Wait for friends to reconnect or leave before starting.')
  const content = selectedCardContent(room),
    maxExtra = Math.max(
      ...content.prompts.map(
        (p) => (p.draw || 0) + (p.pick === 2 && room.cardOptions.packingHeat ? 1 : 0),
      ),
    )
  const copies = Math.max(
    1,
    Math.ceil(
      (room.players.length * 10 + (room.players.length - 1) * maxExtra) /
        content.answers.length,
    ),
  )
  const answers = Array.from({ length: copies }, () =>
    content.answers.map((c) => ({ ...c, id: randomUUID() })),
  ).flat()
  room.players.forEach((p) => {
    p.score = 0
    p.hand = []
  })
  room.game = {
    content,
    random,
    copies,
    drawPile: shuffle(answers, random),
    discard: [],
    promptPile: shuffle(content.prompts, random),
    round: 0,
    roundsPlayed: 0,
    temporaryPlaysEnabled: null,
    order: room.players.map((p) => p.id),
    czarIndex: 0,
    submissions: [],
    winner: null,
    champion: null,
    reshuffles: 0,
  }
  beginCardRound(room, now)
}
export function beginCardRound(room, now = Date.now()) {
  const g = room.game
  for (const s of g.submissions) if (!s.temporary) g.discard.push(...s.cards)
  g.submissions = []
  g.wagers = {}
  g.winnerPot = 0
  g.winner = null
  g.preview = null
  g.round++
  g.roundId = randomUUID()
  g.prompt = nextPrompt(room)
  const practice = room.cardOptions.mode === 'practice'
  if (!practice) {
    g.czarIndex =
      ((g.czarIndex % room.players.length) + room.players.length) % room.players.length
    g.czarId = room.players[g.czarIndex].id
  } else g.czarId = null
  for (const p of room.players) {
    fill(room, p)
    if (practice || p.id !== g.czarId)
      fill(
        room,
        p,
        10 +
          (g.prompt.draw || 0) +
          (g.prompt.pick === 2 && room.cardOptions.packingHeat ? 1 : 0),
      )
  }
  room.phase = practice ? 'practice' : 'submit'
  g.botDue = now + 750
}
export function cardView(room, player) {
  const g = room.game,
    revealed = ['result', 'finished'].includes(room.phase)
  return {
    round: g.round,
    roundsPlayed: g.roundsPlayed,
    temporaryPlaysEnabled: g.temporaryPlaysEnabled,
    temporaryWager: temporaryPlayWager(g.roundsPlayed),
    roundId: g.roundId,
    czarId: g.czarId,
    prompt: g.prompt.text,
    pick: g.prompt.pick,
    draw: g.prompt.draw || 0,
    hand: player.hand,
    submitted: g.submissions.some((s) => s.playerId === player.id),
    submittedCount: new Set(g.submissions.map((s) => s.playerId)).size,
    playCount: g.submissions.length,
    winnerPot: g.winnerPot,
    requiredCount: room.players.length - 1,
    submissions:
      room.phase === 'submit'
        ? []
        : g.submissions.map((s) => ({
            id: s.id,
            text: s.cards.map((c) => c.text).join(' / '),
            texts: s.cards.map((c) => c.text),
            ...(revealed ? { playerId: s.playerId } : {}),
          })),
    winner: g.winner
      ? {
          playerId: g.winner.playerId,
          texts: g.winner.cards.map((c) => c.text),
          text: g.winner.cards.map((c) => c.text).join(' / '),
          ...(revealed && g.winner.temporary ? { temporaryWager: g.winner.temporaryWager } : {}),
        }
      : null,
    champion: g.champion,
    championName: g.championName,
    preview: g.preview,
    copies: g.copies,
    drawCount: g.drawPile.length,
    discardCount: g.discard.length,
    reshuffles: g.reshuffles,
    mode: room.cardOptions.mode,
    practicePrompts:
      room.cardOptions.mode === 'practice'
        ? g.content.prompts.map(({ id, text, pick }) => ({ id, text, pick }))
        : undefined,
    promptId: g.prompt.id,
  }
}
function readyToJudge(room, now) {
  const g = room.game
  if (
    room.phase === 'submit' &&
    room.players
      .filter((p) => p.id !== g.czarId)
      .every((p) => g.submissions.some((s) => s.playerId === p.id))
  ) {
    g.submissions = shuffle(g.submissions, g.random)
    room.phase = 'judge'
    g.botDue = now + 1200
  }
}
function orderedCards(player, data, pick) {
  const ids = data.cardIds
  if (
    !Array.isArray(ids) ||
    ids.length !== pick ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => typeof id !== 'string')
  )
    throw Error(`Choose exactly ${pick} different cards in reading order.`)
  const cards = ids.map((id) => player.hand.find((c) => c.id === id))
  if (cards.some((c) => !c)) throw Error('Choose cards from your own hand.')
  return cards
}
function chooseWinner(room, submissionId) {
  const g = room.game,
    s = g.submissions.find((s) => s.id === submissionId),
    p = s && room.players.find((p) => p.id === s.playerId)
  if (!s || !p) throw Error('That play is no longer available.')
  const pot = Object.values(g.wagers).reduce((sum, n) => sum + n, 0)
  p.score += 1 + pot + (s.temporary ? s.temporaryWager : 0)
  for (const submission of g.submissions) {
    if (submission.temporary) submission.temporaryWagerResolved = true
  }
  g.winnerPot = pot
  g.wagers = {}
  g.winner = s
  g.roundsPlayed++
  room.phase = 'result'
  if (room.cardOptions.target && p.score >= room.cardOptions.target) {
    g.champion = p.id
    g.championName = p.name
    room.phase = 'finished'
  }
}
export function cardAction(room, player, data, now = Date.now()) {
  const g = room.game
  if (!g || data.roundId !== g.roundId)
    throw Error('This round has changed. Use the current hand.')
  if (data.type === 'temporary-choice' && room.cardOptions.mode === 'classic' &&
      room.phase === 'submit' && player.id === room.hostId &&
      g.temporaryPlaysEnabled === null && typeof data.allow === 'boolean') {
    g.temporaryPlaysEnabled = data.allow
    return
  }
  if (room.phase === 'practice' && data.type === 'practice-preview') {
    g.preview = orderedCards(player, data, g.prompt.pick).map((c) => c.text)
    return
  }
  if (room.phase === 'practice' && data.type === 'practice-prompt') {
    const prompt = g.content.prompts.find((p) => p.id === data.promptId)
    if (!prompt) throw Error('Choose a prompt from the selected packs.')
    g.promptPile.push(prompt)
    beginCardRound(room, now)
    return
  }
  if (room.phase === 'practice' && data.type === 'practice-next') {
    beginCardRound(room, now)
    return
  }
  if (room.phase === 'practice' && data.type === 'practice-redeal') {
    g.discard.push(...player.hand)
    player.hand = []
    fill(room, player, 10 + (g.prompt.draw || 0))
    g.preview = null
    return
  }
  if (data.type === 'temporary-submit' && room.cardOptions.mode === 'classic' &&
      room.phase === 'submit' && player.id !== g.czarId && g.temporaryPlaysEnabled === true) {
    if (g.submissions.some((s) => s.playerId === player.id))
      throw Error('Your play is already submitted.')
    if (data.extraCardIds !== undefined || !Array.isArray(data.texts) ||
        data.texts.length !== g.prompt.pick || data.texts.some((text) =>
          typeof text !== 'string' || !text.trim() || text.trim().length > 500))
      throw Error(`Provide exactly ${g.prompt.pick} answers of up to 500 characters.`)
    const wager = temporaryPlayWager(g.roundsPlayed)
    if (player.score < wager) throw Error('You do not have enough points for this wager.')
    player.score -= wager
    g.submissions.push({
      id: randomUUID(), playerId: player.id, cards: data.texts.map((text) => ({ text: text.trim() })),
      temporary: true, temporaryWager: wager, temporaryWagerResolved: false,
    })
    readyToJudge(room, now)
    return
  }
  if (data.type === 'submit' && room.phase === 'submit' && player.id !== g.czarId) {
    if (g.temporaryPlaysEnabled === null) throw Error('Wait for the host to choose temporary play settings.')
    if (g.submissions.some((s) => s.playerId === player.id))
      throw Error('Your play is already submitted.')
    const cards = orderedCards(player, data, g.prompt.pick)
    let extra = []
    if (data.extraCardIds !== undefined) {
      if (player.score < 1) throw Error('You need one point to wager an extra play.')
      extra = orderedCards(player, { cardIds: data.extraCardIds }, g.prompt.pick)
      if (extra.some((c) => cards.includes(c))) throw Error('Each play needs different cards.')
    }
    player.hand = player.hand.filter((c) => !cards.includes(c) && !extra.includes(c))
    g.submissions.push({ id: randomUUID(), playerId: player.id, cards })
    if (extra.length) {
      player.score--
      g.wagers[player.id] = 1
      g.submissions.push({ id: randomUUID(), playerId: player.id, cards: extra })
    }
    readyToJudge(room, now)
    return
  }
  if (data.type === 'judge' && room.phase === 'judge' && player.id === g.czarId) {
    chooseWinner(room, data.submissionId)
    return
  }
  if (data.type === 'next' && room.phase === 'result' && player.id === room.hostId) {
    if (room.cardOptions.meritocracy)
      g.czarIndex = room.players.findIndex((p) => p.id === g.winner.playerId)
    else
      g.czarIndex = (room.players.findIndex((p) => p.id === g.czarId) + 1) % room.players.length
    beginCardRound(room, now)
    return
  }
  throw Error('That card action is not available right now.')
}
export function cardsTick(room, now = Date.now()) {
  const g = room.game
  if (!g || now < g.botDue || !['submit', 'judge'].includes(room.phase)) return false
  if (room.phase === 'submit') {
    if (room.cardOptions.mode === 'classic' && g.temporaryPlaysEnabled === null) return false
    let changed = false
    for (const p of room.players.filter(
      (p) => p.bot && p.id !== g.czarId && !g.submissions.some((s) => s.playerId === p.id),
    )) {
      const selected = shuffle(p.hand, g.random).slice(0, g.prompt.pick)
      cardAction(
        room,
        p,
        { type: 'submit', roundId: g.roundId, cardIds: selected.map((c) => c.id) },
        now,
      )
      changed = true
    }
    return changed
  }
  if (room.players.find((p) => p.id === g.czarId)?.bot) {
    chooseWinner(room, g.submissions[Math.floor(g.random() * g.submissions.length)].id)
    return true
  }
  return false
}
export function refundTemporaryWagers(room, departingPlayer = null) {
  for (const submission of room.game?.submissions || []) {
    if (!submission.temporary || submission.temporaryWagerResolved) continue
    const player = departingPlayer
      ? (submission.playerId === departingPlayer.id ? departingPlayer : null)
      : room.players.find((p) => p.id === submission.playerId)
    if (!player) continue
    player.score += submission.temporaryWager
    submission.temporaryWagerResolved = true
  }
}
export function cardLeave(room, player, now = Date.now()) {
  const g = room.game,
    previousIndex = g.order.indexOf(player.id)
  g.order = room.players.map((p) => p.id)
  if (g.wagers?.[player.id]) {
    player.score += g.wagers[player.id]
    delete g.wagers[player.id]
  }
  g.discard.push(...player.hand)
  player.hand = []
  refundTemporaryWagers(room, player)
  const own = g.submissions.filter((s) => s.playerId === player.id)
  own.forEach((s) => { if (!s.temporary) g.discard.push(...s.cards) })
  g.submissions = g.submissions.filter((s) => s.playerId !== player.id)
  if (room.cardOptions.mode === 'practice') return
  if (room.phase === 'finished') return
  if (room.players.length < 3) {
    refundTemporaryWagers(room)
    for (const p of room.players) p.score += g.wagers?.[p.id] || 0
    g.wagers = {}
    room.phase = 'lobby'
    room.game = null
    return
  }
  if (g.czarId === player.id) {
    refundTemporaryWagers(room)
    for (const p of room.players) p.score += g.wagers?.[p.id] || 0
    g.wagers = {}
    g.czarIndex = previousIndex % room.players.length
    beginCardRound(room, now)
    return
  }
  if (g.winner?.playerId === player.id) {
    g.winner = null
    g.czarIndex = room.players.findIndex((p) => p.id === g.czarId)
    beginCardRound(room, now)
    return
  }
  readyToJudge(room, now)
}
