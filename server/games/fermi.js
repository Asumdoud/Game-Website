import { randomUUID } from 'node:crypto'
import { FERMI_QUESTIONS } from '../../shared/fermi-questions.mjs'
import {
  createFermiSequence,
  evaluateFermiGuess,
  fermiGeometricMean,
  parseFermiExpression,
} from '../../shared/fermi-rules.mjs'

const questionById = new Map(FERMI_QUESTIONS.map((question) => [question.id, question]))
const ROUND_COUNT = 12
const modes = new Set(['competitive', 'cooperative'])

function requireFermiRoom(room) {
  if (room?.type !== 'fermi' || !room.game) throw Error('This Fermi match is not active.')
  return room.game
}

function requireActionPlayer(room, player, game) {
  if (!player || !room.players.includes(player) || !Object.hasOwn(game.entries, player.id)) {
    throw Error('You are not seated in this Fermi room.')
  }
  return game.entries[player.id]
}

function requireCurrentRound(game, data) {
  if (
    data?.matchId !== game.matchId ||
    !Number.isSafeInteger(data.roundIndex) ||
    data.roundIndex !== game.roundIndex
  ) {
    throw Error('This Fermi question is no longer active.')
  }
}

function currentQuestion(game) {
  const question = questionById.get(game.questionIds[game.roundIndex])
  if (!question) throw Error('The current Fermi question is unavailable.')
  return question
}

function activeEntries(game) {
  return Object.values(game.entries).filter((entry) => !entry.left && !entry.eliminated)
}

function isBarrierResolved(game) {
  return activeEntries(game).every((entry) => Object.hasOwn(game.submissions, entry.playerId))
}

function revealedQuestion(question) {
  return {
    id: question.id,
    prompt: question.prompt,
    unit: question.unit,
    category: question.category,
    tier: question.tier,
    answer: question.answer,
    derivation: [...question.derivation],
    sources: question.sources.map((source) => ({
      title: source.title,
      publisher: source.publisher,
      url: source.url,
      ...(source.publishedAt ? { publishedAt: source.publishedAt } : {}),
      ...(source.edition ? { edition: source.edition } : {}),
      ...(source.accessedAt ? { accessedAt: source.accessedAt } : {}),
      inputs: source.inputs.map((input) => ({
        label: input.label,
        value: input.value,
        unit: input.unit,
      })),
    })),
  }
}

function finishIfComplete(room, game, teamSurvives = true) {
  const noCompetitors = game.mode === 'competitive' &&
    Object.values(game.entries).every((entry) => entry.left || entry.eliminated)
  if (
    game.roundIndex === ROUND_COUNT - 1 ||
    noCompetitors ||
    (game.mode === 'cooperative' && !teamSurvives)
  ) {
    game.phase = 'finished'
    room.phase = 'finished'
  } else {
    game.phase = 'revealed'
  }
}

function resolveRound(room, game) {
  if (!isBarrierResolved(game)) return

  const question = currentQuestion(game)
  const submissions = Object.values(game.entries)
    .filter((entry) => Object.hasOwn(game.submissions, entry.playerId))
    .map((entry) => {
      const guess = game.submissions[entry.playerId]
      const result = evaluateFermiGuess(guess, question.answer)
      if (game.mode === 'competitive') {
        if (result.survives) entry.streak++
        else entry.eliminated = true
      }
      return { playerId: entry.playerId, guess, ...result }
    })

  if (game.mode === 'cooperative') {
    if (submissions.length === 0) {
      game.results = { submissions: [] }
      game.phase = 'finished'
      room.phase = 'finished'
      return
    }
    const teamEstimate = fermiGeometricMean(submissions.map((submission) => submission.guess))
    const teamResult = evaluateFermiGuess(teamEstimate, question.answer)
    if (teamResult.survives) game.teamStreak++
    game.results = { submissions, teamEstimate, teamResult }
    finishIfComplete(room, game, teamResult.survives)
  } else {
    game.results = { submissions }
    finishIfComplete(room, game)
  }

  for (const player of room.players) {
    const entry = game.entries[player.id]
    if (entry) player.score = game.mode === 'cooperative' ? game.teamStreak : entry.streak
  }
}

export function startFermi(room, { seed = randomUUID() } = {}) {
  if (room?.type !== 'fermi' || room.phase !== 'lobby' || !Array.isArray(room.players)) {
    throw Error('Fermi can only start from its lobby.')
  }
  const players = room.players.filter((player) => !player.bot)
  if (players.length < 2 || players.length > 10) {
    throw Error('Fermi matches need 2–10 human players.')
  }
  const mode = room.fermiMode || 'competitive'
  if (!modes.has(mode)) throw Error('Choose competitive or cooperative mode.')
  const playerIds = new Set()
  for (const player of players) {
    if (!player || typeof player.id !== 'string' || !player.id || playerIds.has(player.id)) {
      throw Error('Fermi player seats must have unique IDs.')
    }
    playerIds.add(player.id)
  }

  const questionIds = createFermiSequence(seed, ROUND_COUNT, FERMI_QUESTIONS)
  const entries = Object.fromEntries(players.map((player) => [player.id, {
    playerId: player.id,
    name: typeof player.name === 'string' ? player.name : 'Player',
    streak: 0,
    eliminated: false,
    left: false,
  }]))
  const game = {
    matchId: randomUUID(),
    seed,
    mode,
    questionIds,
    roundIndex: 0,
    phase: 'submitting',
    entries,
    submissions: {},
    results: null,
    teamStreak: 0,
  }

  players.forEach((player) => { player.score = 0 })
  room.game = game
  room.phase = 'playing'
  return game.matchId
}

export function fermiAction(room, player, data) {
  const game = requireFermiRoom(room)
  const entry = requireActionPlayer(room, player, game)
  requireCurrentRound(game, data)
  if (room.phase !== 'playing' || game.phase === 'finished') {
    throw Error('This Fermi match has finished.')
  }

  if (data.type === 'fermi-submit') {
    if (game.phase !== 'submitting') throw Error('This question is waiting for the host to continue.')
    if (entry.left || entry.eliminated) throw Error('You are not eligible to submit another estimate.')
    if (Object.hasOwn(game.submissions, player.id)) throw Error('Your estimate is already recorded.')
    const guess = parseFermiExpression(data.guess)
    game.submissions[player.id] = guess
    resolveRound(room, game)
    return
  }

  if (data.type === 'fermi-next') {
    if (room.hostId !== player.id) throw Error('Only the host can continue to the next question.')
    if (game.phase !== 'revealed') throw Error('Wait until all estimates are revealed.')
    if (game.roundIndex >= ROUND_COUNT - 1) throw Error('The Fermi match has finished.')
    game.roundIndex++
    game.phase = 'submitting'
    game.submissions = {}
    game.results = null
    return
  }

  throw Error('That Fermi action is not available.')
}

export function fermiLeave(room, player) {
  const game = room?.type === 'fermi' ? room.game : null
  const entry = player && game?.entries?.[player.id]
  if (!entry || entry.left) return false

  entry.left = true
  if (room.phase === 'playing' && game.phase === 'submitting') resolveRound(room, game)
  return true
}

export function fermiView(room, player) {
  const game = requireFermiRoom(room)
  const entry = requireActionPlayer(room, player, game)
  const question = currentQuestion(game)
  const revealed = game.phase === 'revealed' || game.phase === 'finished'
  const participantList = Object.values(game.entries).map((participant) => {
    const seatedPlayer = room.players.find((member) => member.id === participant.playerId)
    return {
      id: participant.playerId,
      name: participant.name,
      connected: Boolean(seatedPlayer?.socketId),
      eligible: !participant.left && !participant.eliminated,
      submitted: Object.hasOwn(game.submissions, participant.playerId),
      eliminated: participant.eliminated,
      left: participant.left,
    }
  })
  const standings = Object.values(game.entries)
    .map((participant) => ({
      playerId: participant.playerId,
      name: participant.name,
      streak: game.mode === 'cooperative' ? game.teamStreak : participant.streak,
      eliminated: participant.eliminated,
      left: participant.left,
    }))
    .sort((left, right) => right.streak - left.streak)

  return {
    matchId: game.matchId,
    mode: game.mode,
    phase: game.phase,
    roundIndex: game.roundIndex,
    roundCount: game.questionIds.length,
    question: revealed
      ? revealedQuestion(question)
      : {
          id: question.id,
          prompt: question.prompt,
          unit: question.unit,
          category: question.category,
          tier: question.tier,
        },
    participants: participantList,
    submittedByMe: Object.hasOwn(game.submissions, entry.playerId),
    standings,
    ...(revealed && game.results
      ? {
          results: {
            submissions: game.results.submissions.map((submission) => ({ ...submission })),
            ...(Object.hasOwn(game.results, 'teamEstimate')
              ? { teamEstimate: game.results.teamEstimate }
              : {}),
            ...(game.results.teamResult
              ? { teamResult: { ...game.results.teamResult } }
              : {}),
          },
        }
      : {}),
  }
}
