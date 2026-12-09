import { test } from 'node:test'
import assert from 'node:assert/strict'
import { packs } from './cards.js'
import {
  startCards,
  beginCardRound,
  cardAction,
  cardView,
  cardLeave,
  cardsTick,
  setCardBots,
  normalizeCardOptions,
  selectedCardContent,
  temporaryPlayWager,
  refundTemporaryWagers,
} from './games/cards-game.js'
const person = (id) => ({ id, name: id, socketId: id, score: 0, hand: [] })
const table = (count = 3) => ({
  type: 'cards',
  phase: 'lobby',
  players: Array.from({ length: count }, (_, i) => person(String(i))),
  hostId: '0',
  enabled: ['classic'],
  cardOptions: { mode: 'classic', target: 7, packingHeat: false, meritocracy: false },
})
const play = (room, player) => ({
  type: 'submit',
  roundId: room.game.roundId,
  cardIds: player.hand.slice(0, room.game.prompt.pick).map((c) => c.id),
})
const startClassic = (room, ...args) => {
  startCards(room, ...args)
  const host = room.players.find((p) => p.id === room.hostId)
  cardAction(room, host, { type: 'temporary-choice', roundId: room.game.roundId, allow: false })
}
const physicallyHeld = (r) => [
  ...r.game.drawPile,
  ...r.game.discard,
  ...r.players.flatMap((p) => p.hand),
  ...r.game.submissions.filter((s) => !s.temporary).flatMap((s) => s.cards),
]
test('temporary wager uses resolved rounds and never falls below one', () => {
  assert.deepEqual([0, 1, 6, 7, 10].map(temporaryPlayWager), [1, 1, 1, 2, 3])
})
test('classic choice is host-only, required, fixed and resets for a new match', () => {
  const r = table(), [host, player, other] = r.players
  startCards(r, 0, () => 0.5)
  const choice = (allow) => ({ type: 'temporary-choice', roundId: r.game.roundId, allow })
  assert.equal(cardView(r, player).temporaryPlaysEnabled, null)
  assert.equal(cardView(r, player).roundsPlayed, 0)
  assert.equal(cardView(r, player).temporaryWager, 1)
  assert.throws(() => cardAction(r, player, choice(true)))
  assert.throws(() => cardAction(r, player, play(r, player)))
  assert.throws(() => cardAction(r, host, choice('false')))
  assert.throws(() => cardAction(r, host, { ...choice(false), roundId: 'old' }))
  cardAction(r, host, choice(false))
  assert.throws(() => cardAction(r, host, choice(true)))
  cardAction(r, player, play(r, player))
  cardAction(r, other, play(r, other))
  cardAction(r, host, { type: 'judge', roundId: r.game.roundId, submissionId: r.game.submissions[0].id })
  assert.equal(cardView(r, player).roundsPlayed, 1)
  cardAction(r, host, { type: 'next', roundId: r.game.roundId })
  assert.equal(cardView(r, player).temporaryPlaysEnabled, false)
  startCards(r, 0, () => 0.5)
  assert.equal(r.game.roundsPlayed, 0)
  assert.equal(r.game.temporaryPlaysEnabled, null)
})
test('current host can decide after host transfer; bots wait for the decision', () => {
  const r = table(1)
  setCardBots(r, 2)
  startCards(r, 0, () => 0.5)
  assert.equal(cardsTick(r, 750), false)
  assert.equal(r.game.submissions.length, 0)
  cardAction(r, r.players[0], { type: 'temporary-choice', roundId: r.game.roundId, allow: true })
  assert.equal(cardsTick(r, 750), true)
  const q = table()
  startCards(q, 0, () => 0.5)
  q.hostId = q.players[1].id
  const choice = { type: 'temporary-choice', roundId: q.game.roundId, allow: true }
  assert.throws(() => cardAction(q, q.players[0], choice))
  cardAction(q, q.players[1], choice)
  assert.equal(q.game.temporaryPlaysEnabled, true)
})
test('Xyzzy licensed catalog keeps 42 complete pack memberships and deduplicates shared cards', () => {
  const decks = Object.entries(packs).filter(([, pack]) => pack.collection === 'xyzzy-archive')
  assert.equal(decks.length, 42)
  assert.equal(packs['pyx-2'].prompts.length, 100)
  assert.equal(packs['pyx-2'].answers.length, 500)
  const r = table()
  r.enabled = decks.map(([id]) => id)
  const all = selectedCardContent(r)
  assert.equal(all.prompts.length, 538)
  assert.equal(all.answers.length, 2038)
  for (const [, pack] of decks) {
    assert.equal(pack.license, 'CC BY-NC-SA3.0')
    assert.match(pack.sourceSha256, /^[a-f0-9]{64}$/)
    for (const p of pack.prompts) {
      assert.ok([1, 2, 3].includes(p.pick))
      assert.ok([0, 2].includes(p.draw))
      assert.ok(!/<[^>]+>/.test(p.text))
    }
  }
  startCards(r, 0, () => 0.5)
  assert.equal(r.game.copies, 1)
  assert.equal(new Set(physicallyHeld(r).map((c) => c.id)).size, 2038)
  r.enabled = ['pyx-2131']
  assert.throws(() => startCards(r), /both black and white/)
  r.enabled = ['pyx-494']
  assert.throws(() => startCards(r), /both black and white/)
})
test('classic printable content retains edition/license and valid ordered draw/pick metadata', () => {
  assert.equal(packs.classic.answers.length, 500)
  assert.equal(packs.classic.prompts.length, 80)
  assert.equal(packs.classic.license, 'CC BY-NC-SA2.0')
  assert.match(packs.classic.sourceSha256, /^[a-f0-9]{64}$/)
  assert.equal(packs.classic.prompts.filter((p) => p.pick === 2).length, 11)
  assert.equal(packs.classic.prompts.filter((p) => p.pick === 3).length, 2)
  assert.ok(packs.classic.prompts.filter((p) => p.pick === 3).every((p) => p.draw === 2))
  const r = table(10)
  startCards(r, 0, () => 0.5)
  assert.equal(r.game.copies, 1)
  assert.equal(new Set(physicallyHeld(r).map((c) => c.id)).size, 500)
  assert.ok(r.players.every((p) => p.hand.length >= 10))
  assert.ok(r.players[0].hand.length === 10)
})
test('Pick2/3 validate exact private ownership, uniqueness, order, round identity and anonymous judging', () => {
  const r = table()
  startClassic(r, 0, () => 0.5)
  r.game.promptPile.push(packs.classic.prompts.find((p) => p.pick === 3))
  beginCardRound(r, 1000)
  const [a, b, c] = r.players,
    g = r.game
  assert.equal(b.hand.length, 12)
  assert.equal(c.hand.length, 12)
  assert.equal(a.hand.length, 10)
  assert.throws(() => cardAction(r, a, play(r, a)))
  assert.throws(() => cardAction(r, b, { ...play(r, b), roundId: 'old-round' }))
  assert.throws(() =>
    cardAction(r, b, { ...play(r, b), cardIds: [b.hand[0].id, b.hand[0].id, b.hand[0].id] }),
  )
  assert.throws(() =>
    cardAction(r, b, { ...play(r, b), cardIds: a.hand.slice(0, 3).map((c) => c.id) }),
  )
  const ordered = b.hand.slice(0, 3).reverse(),
    texts = ordered.map((c) => c.text)
  cardAction(
    r,
    b,
    { type: 'submit', roundId: g.roundId, cardIds: ordered.map((c) => c.id) },
    1200,
  )
  assert.deepEqual(cardView(r, a).submissions, [])
  assert.equal(b.hand.length, 9)
  cardAction(r, c, play(r, c), 1300)
  assert.equal(r.phase, 'judge')
  const view = cardView(r, a)
  assert.ok(view.submissions.every((s) => s.playerId === undefined))
  assert.ok(view.submissions.some((s) => JSON.stringify(s.texts) === JSON.stringify(texts)))
  assert.throws(() =>
    cardAction(r, b, { type: 'judge', roundId: g.roundId, submissionId: g.submissions[0].id }),
  )
  const winner = g.submissions.find((s) => s.playerId === b.id)
  cardAction(r, a, { type: 'judge', roundId: g.roundId, submissionId: winner.id }, 1400)
  assert.equal(b.score, 1)
  assert.equal(r.phase, 'result')
  assert.equal(cardView(r, c).winner.playerId, b.id)
  assert.throws(() =>
    cardAction(r, a, { type: 'judge', roundId: g.roundId, submissionId: winner.id }),
  )
  cardAction(r, a, { type: 'next', roundId: g.roundId }, 1500)
  assert.equal(r.game.czarId, b.id)
  assert.ok(r.players.every((p) => p.hand.length >= 10))
})
test('discard reshuffling conserves physical cards over many small-deck rounds and supports match goals', () => {
  const r = table()
  r.enabled = ['core']
  r.cardOptions.target = 0
  startClassic(r, 0, () => 0.5)
  for (let round = 0; round < 30; round++) {
    const g = r.game,
      czar = r.players.find((p) => p.id === g.czarId)
    for (const p of r.players.filter((p) => p !== czar)) cardAction(r, p, play(r, p))
    cardAction(r, czar, {
      type: 'judge',
      roundId: g.roundId,
      submissionId: g.submissions[0].id,
    })
    assert.equal(new Set(physicallyHeld(r).map((c) => c.id)).size, 30)
    cardAction(r, r.players[0], { type: 'next', roundId: g.roundId })
  }
  assert.ok(r.game.reshuffles > 0)
  assert.equal(
    r.players.reduce((n, p) => n + p.score, 0),
    30,
  )
  r.cardOptions.target = 1
  const g = r.game,
    czar = r.players.find((p) => p.id === g.czarId)
  for (const p of r.players.filter((p) => p !== czar)) cardAction(r, p, play(r, p))
  cardAction(r, czar, { type: 'judge', roundId: g.roundId, submissionId: g.submissions[0].id })
  assert.equal(r.phase, 'finished')
  assert.ok(g.championName)
  assert.throws(() => cardAction(r, r.players[0], { type: 'next', roundId: g.roundId }))
})
test('solo computer seats submit privately, rotate into random judging and cannot strand an undersized table', () => {
  const r = table(1)
  assert.throws(() => startCards(r))
  setCardBots(r, 2)
  startClassic(r, 0, () => 0.5)
  assert.equal(cardsTick(r, 749), false)
  assert.equal(cardsTick(r, 750), true)
  assert.equal(r.phase, 'judge')
  const human = r.players[0],
    g = r.game
  cardAction(
    r,
    human,
    { type: 'judge', roundId: g.roundId, submissionId: g.submissions[0].id },
    800,
  )
  cardAction(r, human, { type: 'next', roundId: g.roundId }, 900)
  assert.ok(r.players.find((p) => p.id === g.czarId).bot)
  cardsTick(r, 1650)
  assert.equal(r.phase, 'submit')
  cardAction(r, human, play(r, human), 1700)
  assert.equal(r.phase, 'judge')
  assert.equal(cardsTick(r, 2899), false)
  assert.equal(cardsTick(r, 2900), true)
  assert.equal(r.phase, 'result')
  const crowded = table(10)
  assert.throws(() => setCardBots(crowded, 1))
  assert.throws(() => setCardBots(table(1), 10))
  assert.throws(() => setCardBots(r, 0))
  assert.throws(() => normalizeCardOptions({ mode: 'unknown' }))
})
test('practice previews preserve reading order without consuming cards or score; redeals and prompts remain live', () => {
  const r = table(1)
  r.cardOptions.mode = 'practice'
  startCards(r, 0, () => 0.5)
  assert.equal(r.phase, 'practice')
  assert.throws(() => cardAction(r, r.players[0], { type: 'temporary-choice', roundId: r.game.roundId, allow: true }))
  const g = r.game,
    p = r.players[0],
    ids = p.hand.slice(0, g.prompt.pick).map((c) => c.id),
    before = p.hand.length
  cardAction(r, p, { type: 'practice-preview', roundId: g.roundId, cardIds: ids })
  assert.deepEqual(
    g.preview,
    ids.map((id) => p.hand.find((c) => c.id === id).text),
  )
  assert.equal(p.hand.length, before)
  assert.equal(p.score, 0)
  const oldRound = g.roundId
  cardAction(r, p, { type: 'practice-next', roundId: g.roundId })
  assert.notEqual(g.roundId, oldRound)
  assert.equal(g.preview, null)
  cardAction(r, p, { type: 'practice-redeal', roundId: g.roundId })
  assert.equal(p.hand.length, 10 + (g.prompt.draw || 0))
  assert.throws(() => setCardBots({ ...r, phase: 'lobby' }, 1))
})
test('departed judge or winner cannot deadlock a round; winner-led rotation and extra Pick2 draws work', () => {
  const r = table(4)
  r.cardOptions.packingHeat = true
  r.cardOptions.meritocracy = true
  startClassic(r, 0, () => 0.5)
  r.game.promptPile.push(packs.classic.prompts.find((p) => p.pick === 2))
  beginCardRound(r, 100)
  assert.equal(r.players[1].hand.length, 11)
  const departed = r.players.shift()
  cardLeave(r, departed, 200)
  assert.equal(r.game.czarId, r.players[0].id)
  assert.equal(r.phase, 'submit')
  const g = r.game,
    judge = r.players[0]
  for (const p of r.players.slice(1)) cardAction(r, p, play(r, p), 300)
  const winning = g.submissions[0],
    winner = r.players.find((p) => p.id === winning.playerId)
  cardAction(r, judge, { type: 'judge', roundId: g.roundId, submissionId: winning.id }, 400)
  r.hostId = judge.id
  cardAction(r, judge, { type: 'next', roundId: g.roundId }, 500)
  assert.equal(r.game.czarId, winner.id)
})

test('point wagers create separate anonymous ordered plays, transfer the pot once and refund a void round', () => {
  const r = table(4)
  r.enabled = ['core']
  r.cardOptions.target = 0
  startClassic(r, 0, () => 0.5)
  const [a, b, c, d] = r.players,
    g = r.game
  b.score = 1
  c.score = 1
  const stake = (p) => ({
    ...play(r, p),
    extraCardIds: p.hand.slice(g.prompt.pick, g.prompt.pick * 2).map((c) => c.id),
  })
  assert.throws(() => cardAction(r, d, stake(d)))
  assert.equal(d.hand.length, 10)
  assert.throws(() => cardAction(r, b, { ...play(r, b), extraCardIds: play(r, b).cardIds }))
  assert.equal(b.score, 1)
  cardAction(r, b, stake(b))
  cardAction(r, c, stake(c))
  cardAction(r, d, play(r, d))
  assert.equal(g.submissions.length, 5)
  assert.equal(cardView(r, a).submittedCount, 3)
  assert.equal(b.score, 0)
  assert.equal(c.score, 0)
  assert.ok(cardView(r, a).submissions.every((s) => s.playerId === undefined))
  const winner = g.submissions.find((s) => s.playerId === b.id)
  cardAction(r, a, { type: 'judge', roundId: g.roundId, submissionId: winner.id })
  assert.equal(b.score, 3)
  assert.equal(c.score, 0)
  assert.equal(g.winnerPot, 2)
  const q = table(4)
  q.enabled = ['core']
  startClassic(q, 0, () => 0.5)
  q.players[1].score = 1
  const p = q.players[1],
    pick = q.game.prompt.pick
  cardAction(q, p, {
    ...play(q, p),
    extraCardIds: p.hand.slice(pick, pick * 2).map((c) => c.id),
  })
  assert.equal(p.score, 0)
  const judge = q.players.shift()
  cardLeave(q, judge, 1000)
  assert.equal(q.game.roundsPlayed, 0)
  assert.equal(q.game.temporaryPlaysEnabled, false)
  assert.equal(p.score, 1)
  assert.equal(Object.keys(q.game.wagers).length, 0)
})

test('temporary Pick 1/2/3 plays are trimmed, anonymous and do not consume physical cards', () => {
  for (const pick of [1, 2, 3]) {
    const r = table()
    startCards(r, 0, () => 0.5)
    cardAction(r, r.players[0], { type: 'temporary-choice', roundId: r.game.roundId, allow: true })
    r.game.promptPile.push(packs.classic.prompts.find((p) => p.pick === pick))
    beginCardRound(r, 1)
    const [czar, submitter, other] = r.players
    submitter.score = 10
    const hand = [...submitter.hand]
    cardAction(r, submitter, { type: 'temporary-submit', roundId: r.game.roundId, texts: Array.from({ length: pick }, (_, i) => `  temporary ${i}  `) })
    const entry = r.game.submissions[0]
    assert.deepEqual(entry.cards, Array.from({ length: pick }, (_, i) => ({ text: `temporary ${i}` })))
    assert.equal(entry.temporary, true)
    assert.equal(entry.temporaryWager, 1)
    assert.equal(entry.temporaryWagerResolved, false)
    assert.equal(submitter.score, 9)
    assert.deepEqual(submitter.hand, hand)
    cardAction(r, other, play(r, other))
    assert.equal(r.phase, 'judge')
    for (const item of cardView(r, czar).submissions) {
      assert.equal(item.playerId, undefined)
      assert.equal(item.temporary, undefined)
      assert.equal(item.temporaryWager, undefined)
    }
  }
})

test('temporary submission validates mode, decision, player, phase, text, score and exclusivity', () => {
  const r = table(4)
  startCards(r, 0, () => 0.5)
  const [host, player, other, last] = r.players
  const action = (texts = Array.from({ length: r.game.prompt.pick }, () => 'answer')) => ({ type: 'temporary-submit', roundId: r.game.roundId, texts })
  player.score = 2
  assert.throws(() => cardAction(r, player, action()))
  cardAction(r, host, { type: 'temporary-choice', roundId: r.game.roundId, allow: false })
  assert.throws(() => cardAction(r, player, action()))
  r.game.temporaryPlaysEnabled = true
  r.game.promptPile.push(packs.classic.prompts.find((p) => p.pick === 1))
  beginCardRound(r, 1)
  assert.throws(() => cardAction(r, host, action()))
  for (const texts of [null, [], [4], [''], ['   '], ['x'.repeat(501)]]) assert.throws(() => cardAction(r, player, action(texts)))
  assert.throws(() => cardAction(r, player, { ...action(), extraCardIds: [] }))
  player.score = 0
  assert.throws(() => cardAction(r, player, action()))
  assert.equal(player.score, 0)
  player.score = 2
  r.game.promptPile.push(packs.classic.prompts.find((p) => p.pick === 1))
  beginCardRound(r, 1)
  cardAction(r, player, action(['x'.repeat(500)]))
  assert.throws(() => cardAction(r, player, action()))
  assert.throws(() => cardAction(r, player, play(r, player)))
  cardAction(r, other, play(r, other))
  cardAction(r, last, play(r, last))
  assert.equal(r.phase, 'judge')
  assert.throws(() => cardAction(r, other, action()))
  const q = table(1)
  q.cardOptions.mode = 'practice'
  startCards(q, 0, () => 0.5)
  q.players[0].score = 10
  assert.throws(() => cardAction(q, q.players[0], { type: 'temporary-submit', roundId: q.game.roundId, texts: ['answer'] }))
  assert.equal(q.players[0].score, 10)
})

test('temporary stakes settle separately from ordinary pot and never enter reusable decks', () => {
  const r = table(4)
  r.cardOptions.target = 0
  startCards(r, 0, () => 0.5)
  const [czar, author, bettor, loser] = r.players
  cardAction(r, czar, { type: 'temporary-choice', roundId: r.game.roundId, allow: true })
  r.game.roundsPlayed = 10
  author.score = 3; bettor.score = 1; loser.score = 3
  const before = physicallyHeld(r).length
  const texts = Array.from({ length: r.game.prompt.pick }, (_, i) => `unique temporary ${i}`)
  cardAction(r, author, { type: 'temporary-submit', roundId: r.game.roundId, texts })
  cardAction(r, bettor, { ...play(r, bettor), extraCardIds: bettor.hand.slice(r.game.prompt.pick, r.game.prompt.pick * 2).map((c) => c.id) })
  cardAction(r, loser, { type: 'temporary-submit', roundId: r.game.roundId, texts: texts.map((t) => `losing ${t}`) })
  const winning = r.game.submissions.find((s) => s.playerId === author.id)
  assert.equal(author.score, 0)
  assert.deepEqual(r.game.wagers, { [bettor.id]: 1 })
  cardAction(r, czar, { type: 'judge', roundId: r.game.roundId, submissionId: winning.id })
  assert.equal(author.score, 5)
  assert.equal(loser.score, 0)
  assert.equal(r.game.winnerPot, 1)
  assert.equal(r.game.roundsPlayed, 11)
  assert.ok(r.game.submissions.filter((s) => s.temporary).every((s) => s.temporaryWagerResolved))
  assert.equal(cardView(r, author).winner.temporaryWager, 3)
  assert.deepEqual(cardView(r, author).winner.texts, texts)
  cardAction(r, czar, { type: 'next', roundId: r.game.roundId })
  assert.equal(r.game.roundsPlayed, 11)
  assert.equal(physicallyHeld(r).length, before)
  assert.ok(physicallyHeld(r).every((c) => !c.text.includes('unique temporary')))
  assert.ok(!JSON.stringify([r.game.prompt, r.game.promptPile]).includes('unique temporary'))
})

test('departing temporary submission never enters the discard pile', () => {
  const r = table(4)
  startCards(r, 0, () => 0.5)
  cardAction(r, r.players[0], { type: 'temporary-choice', roundId: r.game.roundId, allow: true })
  const player = r.players[1]
  player.score = 1
  cardAction(r, player, { type: 'temporary-submit', roundId: r.game.roundId, texts: Array.from({ length: r.game.prompt.pick }, () => 'departing temporary text') })
  r.players.splice(1, 1)
  cardLeave(r, player)
  assert.ok(r.game.discard.every((c) => c.text !== 'departing temporary text'))
})

const submitTemporary = (r, p) => {
  p.score = 3
  cardAction(r, p, { type: 'temporary-submit', roundId: r.game.roundId, texts: Array.from({ length: r.game.prompt.pick }, () => 'temporary refund') })
}
const refundTable = (count = 4) => {
  const r = table(count)
  startCards(r, 0, () => 0.5)
  cardAction(r, r.players[0], { type: 'temporary-choice', roundId: r.game.roundId, allow: true })
  r.game.roundsPlayed = 10
  return r
}

test('departing temporary submitter receives unresolved wager once without polluting discard', () => {
  const r = refundTable()
  const player = r.players[1]
  submitTemporary(r, player)
  const submission = r.game.submissions[0]
  r.players.splice(1, 1)
  cardLeave(r, player)
  assert.equal(player.score, 3)
  assert.equal(submission.temporaryWagerResolved, true)
  assert.ok(r.game.discard.every((c) => c.text !== 'temporary refund'))
  refundTemporaryWagers(r, player)
  assert.equal(player.score, 3)
  assert.equal(r.game.roundsPlayed, 10)
})

test('czar departure refunds every unresolved remaining temporary wager once', () => {
  const r = refundTable(5)
  const [czar, a, b] = r.players
  submitTemporary(r, a)
  submitTemporary(r, b)
  const submissions = [...r.game.submissions]
  r.players.shift()
  cardLeave(r, czar)
  assert.equal(a.score, 3)
  assert.equal(b.score, 3)
  assert.ok(submissions.every((s) => s.temporaryWagerResolved))
  assert.equal(r.game.roundsPlayed, 10)
  refundTemporaryWagers(r)
  assert.equal(a.score, 3)
  assert.equal(b.score, 3)
})

test('undersized table refunds departing and remaining players before canceling', () => {
  const r = refundTable(3)
  const [, a, b] = r.players
  submitTemporary(r, a)
  submitTemporary(r, b)
  const game = r.game
  r.players.splice(1, 1)
  cardLeave(r, a)
  assert.equal(a.score, 3)
  assert.equal(b.score, 3)
  assert.equal(game.roundsPlayed, 10)
  assert.equal(r.game, null)
  assert.equal(r.phase, 'lobby')
})

test('refund helper is idempotent and does not refund judged winners or losers', () => {
  const r = refundTable(4)
  const [czar, winner, loser, other] = r.players
  submitTemporary(r, winner)
  submitTemporary(r, loser)
  cardAction(r, other, play(r, other))
  const entry = r.game.submissions.find((s) => s.playerId === winner.id)
  cardAction(r, czar, { type: 'judge', roundId: r.game.roundId, submissionId: entry.id })
  assert.equal(winner.score, 4)
  assert.equal(loser.score, 0)
  refundTemporaryWagers(r)
  refundTemporaryWagers(r, winner)
  refundTemporaryWagers(r, loser)
  assert.equal(winner.score, 4)
  assert.equal(loser.score, 0)
})

test('refund helper marks stakes once and limits departing-player refunds to that player', () => {
  const r = refundTable(4)
  const [, a, b] = r.players
  submitTemporary(r, a)
  submitTemporary(r, b)
  refundTemporaryWagers(r, a)
  refundTemporaryWagers(r, a)
  assert.equal(a.score, 3)
  assert.equal(b.score, 0)
  refundTemporaryWagers(r)
  refundTemporaryWagers(r)
  assert.equal(a.score, 3)
  assert.equal(b.score, 3)
})
