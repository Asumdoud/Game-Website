import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import source from './data/sources/pyx-live-2026-11-11.json' with { type: 'json' }
import { packs } from './cards.js'
import { catalogPage } from './card-catalog.js'
import { selectedCardContent, startCards, setCardBots, cardView, cardAction, cardsTick } from './games/cards-game.js'
const live = Object.keys(packs).filter((id) => packs[id].collection === 'xyzzy-live')
const norm = (s) => s.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/_+/g, '_').replace(/\s+/g, ' ').trim().toLowerCase()
test('all 52 live View Cards packs preserve every source membership, card identity and Pick/Draw value', () => {
  assert.equal(createHash('sha256').update(readFileSync(new URL('./data/sources/pyx-live-2026-11-11.json', import.meta.url))).digest('hex'), 'f2337a6525373f15588436f38f71acca959d6d841cfb0312658013045387c8ad')
  assert.equal(live.length, 52)
  const white = new Set(), black = new Set()
  for (const original of Object.values(source.cardSets)) {
    const p = packs[`pyx-live-${original.id}`]
    assert.equal(p.prompts.length, original.blackCards.length)
    assert.equal(p.answers.length, original.whiteCards.length)
    assert.equal(p.license, 'CC BY-NC-SA3.0')
    assert.equal(p.source, 'https://pyx-1.pretendyoure.xyz/zy/viewcards.jsp')
    for (const [i, c] of p.prompts.entries()) {
      black.add(c.sourceId); assert.equal(c.sourceId, `pyx-live-black-${original.blackCards[i]}`)
      assert.equal(c.pick, source.blackCards[original.blackCards[i]].pick)
      assert.equal(c.draw, source.blackCards[original.blackCards[i]].draw)
      assert.ok(c.text.length && !/<[^>]+>/.test(c.text))
    }
    for (const [i, c] of p.answers.entries()) {
      white.add(c.sourceId); assert.equal(c.sourceId, `pyx-live-white-${original.whiteCards[i]}`)
      assert.ok(c.text.length && !/<[^>]+>/.test(c.text))
    }
  }
  assert.equal(black.size, 718); assert.equal(white.size, 2695)
  assert.equal(packs['pyx-live-2383'].answers.length, 30)
  assert.equal(packs['pyx-live-2377'].answers.length, 254)
})
test('official Family printable has all600 cards, source pages, rights metadata and no PDF extraction artifacts', () => {
  assert.equal(packs.family.prompts.length, 95); assert.equal(packs.family.answers.length, 505)
  assert.equal(packs.family.license, 'CC BY-NC-SA4.0')
  assert.equal(packs.family.sourceSha256, '4a227e74b2678ecd8c45cabc49809fccfdd26f11802b2edf514d256628eed6bb')
  for (const c of [...packs.family.prompts, ...packs.family.answers]) {
    assert.ok(c.text.trim().length && !/\(cid:|\ufffd|Family Edition|Black Card|White Card/.test(c.text))
    assert.ok(c.sourcePage >= 3 && c.sourcePage <= 33)
  }
})
test('catalog pagination/search/type filters cover all selected cards without leaking physical hands or draw order', () => {
  const first = catalogPage({ ids: live })
  assert.equal(first.blackCount, 618); assert.equal(first.whiteCount, 2545); assert.equal(first.total, 3163)
  const gathered = []
  for (let offset = 0; offset < first.total; offset += 40) gathered.push(...catalogPage({ ids: live, offset }).cards)
  assert.equal(new Set(gathered.map((c) => c.type + ':' + c.sourceId)).size, first.total)
  assert.ok(gathered.every((c) => !('id' in c) && !('playerId' in c) && !('hand' in c)))
  const a = catalogPage({ ids: live, query: 'UnClEaR', type: 'white' })
  assert.ok(a.total > 0); assert.ok(a.cards.every((c) => c.type === 'white' && /unclear/i.test(c.text)))
  assert.equal(catalogPage({ ids: ['pyx-live-2383'], type: 'black' }).total, 0)
  assert.equal(catalogPage({ ids: ['pyx-live-2383'] }).whiteCount, 30)
  for (const args of [{ ids: ['__proto__'] }, { ids: [] }, { ids: live, offset: -1 }, { ids: live, type: 'hands' }, { ids: live, query: 'x'.repeat(201) }]) assert.throws(() => catalogPage(args))
})
test('live, archived and printable decks deduplicate repeated wording while preserving different Pick/Draw variants', () => {
  const ids = Object.keys(packs).filter((id) => packs[id].license), all = selectedCardContent({ enabled: ids })
  assert.equal(all.prompts.length, 734); assert.equal(all.answers.length, 3080)
  assert.equal(new Set(all.answers.map((c) => norm(c.text))).size, all.answers.length)
  assert.equal(new Set(all.prompts.map((c) => `${norm(c.text)}|${c.pick}|${c.draw || 0}`)).size, all.prompts.length)
  assert.deepEqual(selectedCardContent({ enabled: [...ids, ...ids] }), all)
  assert.ok(Object.values(packs).some((p) => p.collection === 'xyzzy-archive' && p.answers.some((c) => !Object.values(source.whiteCards).some((n) => n.text === c.text))))
})
test('all live packs support a two-round self-play match, rotating Czar, Draw1 hands and finite scoring', () => {
  const r = { phase: 'lobby', hostId: 'human', players: [{ id: 'human', name: 'Me', socketId: 'human', score: 0 }], enabled: live, cardOptions: { mode: 'classic', target: 0, packingHeat: false, meritocracy: false } }
  setCardBots(r, 2); startCards(r, 1000, () => .7)
  cardAction(r, r.players[0], { type: 'temporary-choice', roundId: r.game.roundId, allow: false })
  let now = 1000
  for (let n = 0; n < 2; n++) {
    const human = r.players[0]
    for (let steps = 0; steps < 20 && r.phase !== 'result'; steps++) {
      const v = cardView(r, human)
      if (r.phase === 'submit' && r.game.czarId !== human.id && !v.submitted) cardAction(r, human, { type: 'submit', roundId: v.roundId, cardIds: v.hand.slice(0, v.pick).map((c) => c.id) }, now)
      else if (r.phase === 'judge' && r.game.czarId === human.id) cardAction(r, human, { type: 'judge', roundId: v.roundId, submissionId: v.submissions[0].id }, now)
      cardsTick(r, now += 5000)
    }
    assert.equal(r.phase, 'result')
    assert.equal(r.players.reduce((sum, p) => sum + p.score, 0), n + 1)
    if (n === 0) {
      r.game.promptPile.push(r.game.content.prompts.find((p) => p.draw === 1 && p.pick === 1))
      cardAction(r, r.players[0], { type: 'next', roundId: r.game.roundId }, now)
      assert.equal(r.players[0].hand.length, 11)
    }
  }
})
