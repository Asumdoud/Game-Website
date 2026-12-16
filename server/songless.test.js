import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CLIP_ANCHORS,
  clipPoints,
  speedBonus,
  createSoloRun,
  soloAction,
  soloScore,
  restoreSoloRun,
  filterSongs,
  normalizeSongOptions,
  rankSongMatches,
} from '../shared/songless-rules.mjs'
import {
  songCatalog,
  beginSongless,
  songlessTick,
  songlessJoin,
  songlessAction,
  songlessView,
  prefixWav,
  initializeExternalSonglessCatalog,
} from './games/songless.js'
import {
  EXTERNAL_GENRE_LABELS,
  discoverExternalSonglessCorpusUrl,
  externalDifficulty,
  mapExternalSonglessCorpus,
  normalizeCatalogText,
  loadHardSonglessCatalog,
  loadBundledSonglessCatalog,
} from './games/songless-external.js'
const player = (id) => ({ id, name: id, socketId: id, score: 0 })
const room = () => ({ type: 'songless-multiplayer', players: [player('a'), player('b')] })
test('Songless clip scoring preserves published anchors, monotonic unlock costs and speed bounds', () => {
  for (const [time, score] of CLIP_ANCHORS) assert.equal(clipPoints(time), score)
  let previous = 10000
  for (let i = 1; i <= 300; i++) {
    const score = clipPoints(i / 10)
    assert.ok(score <= previous && score >= 3500)
    previous = score
  }
  assert.throws(() => clipPoints(NaN))
  assert.throws(() => clipPoints(31))
  assert.throws(() => clipPoints(0))
  assert.equal(speedBonus(0), 2500)
  assert.equal(speedBonus(1), 2500)
  assert.equal(speedBonus(20), 0)
  assert.equal(speedBonus(10), 1316)
})
test('external Songless corpus maps every featured genre and its previews', () => {
  const tracks = mapExternalSonglessCorpus({
    count: 9,
    tracks: [
      { i: 'dz1', t: 'Smells Like Teen Spirit', a: 'Nirvana', y: 1991, r: 3000000000, e: 0, k: 'rock', u: 'https://example.test/preview.m4a' },
      { i: 'dz2', t: 'Creep', a: 'Radiohead', y: null, r: 800000000, e: 0, k: 'alt', u: 'https://example.test/creep.m4a' },
      { i: 'dz3', t: 'Explicit Track', a: 'Test Artist', y: 2026, r: 100000, e: 1, k: 'other', u: 'https://example.test/explicit.m4a' },
      { i: 'dz4', t: 'Pop Track', a: 'Pop Artist', y: 2024, r: 900000000, e: 0, k: 'pop', u: 'https://example.test/pop.m4a' },
      { i: 'dz5', t: 'Country Track', a: 'Country Artist', y: 2023, r: 900000000, e: 0, k: 'country', u: 'https://example.test/country.m4a' },
      { i: 'dz6', t: 'Dance Track', a: 'Dance Artist', y: 2022, r: 900000000, e: 0, k: 'dance', u: 'https://example.test/dance.m4a' },
      { i: 'dz7', t: 'Hip-Hop Track', a: 'Hip-Hop Artist', y: 2021, r: 900000000, e: 0, k: 'hiphop', u: 'https://example.test/hiphop.m4a' },
      { i: 'dz8', t: 'R&B Track', a: 'R&B Artist', y: 2020, r: 900000000, e: 0, k: 'rnb', u: 'https://example.test/rnb.m4a' },
      { i: 'dz9', t: 'Unknown Track', a: 'Unknown Artist', y: null, r: 100, e: 0, k: 'unlisted', u: 'https://example.test/unknown.m4a' },
    ],
  })
  assert.equal(tracks.length, 9)
  assert.deepEqual(tracks[0].genres, ['Rock'])
  assert.deepEqual(tracks[1].genres, ['Alternative'])
  assert.deepEqual(tracks[2].genres, ['Other'])
  assert.deepEqual(tracks[3].genres, ['Pop'])
  assert.deepEqual(tracks[4].genres, ['Country'])
  assert.deepEqual(tracks[5].genres, ['Dance'])
  assert.deepEqual(tracks[6].genres, ['Hip-Hop'])
  assert.deepEqual(tracks[7].genres, ['R&B'])
  assert.deepEqual(tracks[8].genres, ['Other'])
  assert.equal(tracks[0].hit, true)
  assert.equal(tracks[0].difficulty, 1)
  assert.equal(tracks[1].difficulty, 2)
  assert.equal(tracks[2].cleanVerified, false)
  assert.equal(externalDifficulty(350000000), 4)
  assert.equal(normalizeCatalogText("Why'd You Only Call"), 'whydyouonlycall')
  assert.deepEqual(
    Object.values(EXTERNAL_GENRE_LABELS).sort(),
    ['Alternative', 'Country', 'Dance', 'Hip-Hop', 'Pop', 'R&B', 'Rock'].sort(),
  )
})

test('external Songless corpus discovery resolves the current corpus and falls back safely', async () => {
  const currentUrl = 'https://playdaily.org/songless/corpus.v20261214.json'
  const discovered = await discoverExternalSonglessCorpusUrl({
    fetchImpl: async () => ({
      ok: true,
      text: async () => `<script>"/songless/corpus.v20261214.json"</script>`,
    }),
  })
  assert.equal(discovered, currentUrl)
  const fallback = await discoverExternalSonglessCorpusUrl({
    fetchImpl: async () => ({ ok: false }),
  })
  assert.equal(fallback, 'https://playdaily.org/songless/corpus.v9dc83610d909.json')
})
test('solo five-song run handles wrong guesses, irreversible unlocks, skips, finish and validated local resume', () => {
  let run = createSoloRun(songCatalog, {}, () => 0.5)
  const difficulties = run.plan.map((id) => songCatalog.find((t) => t.id === id).difficulty)
  assert.deepEqual(
    difficulties,
    [...difficulties].sort((a, b) => a - b),
  )
  assert.equal(new Set(run.plan).size, 5)
  run = soloAction(run, { type: 'unlock', seconds: 1 }, songCatalog)
  run = soloAction(run, { type: 'unlock', seconds: 0.1 }, songCatalog)
  assert.equal(run.unlocked, 1)
  const wrong = songCatalog.find((t) => t.id !== run.plan[0]).id
  run = soloAction(run, { type: 'guess', trackId: wrong }, songCatalog)
  assert.throws(() => soloAction(run, { type: 'guess', trackId: wrong }, songCatalog))
  run = soloAction(run, { type: 'guess', trackId: run.plan[0] }, songCatalog)
  assert.equal(soloScore(run), 5917)
  assert.equal(run.phase, 'reveal')
  assert.equal(run.results[0].wrong, 1)
  run = restoreSoloRun(JSON.parse(JSON.stringify(run)), songCatalog)
  assert.ok(run)
  for (let i = 1; i < 5; i++) {
    run = soloAction(run, { type: 'next' }, songCatalog)
    run = soloAction(run, { type: 'skip' }, songCatalog)
  }
  run = soloAction(run, { type: 'next' }, songCatalog)
  assert.equal(run.phase, 'finished')
  assert.equal(run.results.length, 5)
  assert.equal(soloScore(run), 5917)
  assert.equal(restoreSoloRun({ ...run, results: [] }, songCatalog), null)
  assert.equal(restoreSoloRun({ ...run, unlocked: 'bad' }, songCatalog), null)
  assert.equal(restoreSoloRun({ ...run, plan: ['no'] }, songCatalog), null)
  assert.equal(restoreSoloRun({ version: 1 }, songCatalog), null)
})
test('music filters enforce metadata, ranges, clean verification and artist caps without fabricated clean edits', () => {
  assert.equal(normalizeSongOptions({}).hitsOnly, true)
  assert.equal(filterSongs(songCatalog, { artists: ['Queen'], yearFrom: 1900, yearTo: 2100, hitsOnly: false }).length, 2)
  assert.equal(filterSongs(songCatalog, { yearFrom: 2000, hitsOnly: false }).length, 3)
  assert.equal(filterSongs(songCatalog, { cleanOnly: true, hitsOnly: false }).length, 0)
  const tracks = [
    { id: 'one', artist: 'Queen', genres: ['Rock'] },
    { id: 'two', artist: 'ABBA', genres: ['Pop'] },
    { id: 'three', artist: 'Queen', genres: ['Pop'] },
    { id: 'four', artist: 'Sol', genres: ['Rock'] },
  ]
  assert.deepEqual(
    filterSongs(tracks, { artists: ['Queen', 'ABBA'], genres: ['Pop', 'Rock'], hitsOnly: false }).map((track) => track.id),
    ['one', 'two', 'three'],
  )
  assert.equal(filterSongs(tracks, { artists: [], genres: [], hitsOnly: false }).length, tracks.length)
  assert.equal(normalizeSongOptions({ artists: ['A', 'B', 'C', 'D', 'E'] }).artists.length, 5)
  assert.throws(() => createSoloRun(songCatalog, { cleanOnly: true }))
  assert.throws(() => normalizeSongOptions({ artists: ['a', 'b', 'c', 'd', 'e'] }, 4))
  assert.throws(() => normalizeSongOptions({ yearFrom: 2020, yearTo: 2000 }))
  const narrow = createSoloRun(
    songCatalog,
    { artists: ['Queen'], yearFrom: 1900, yearTo: 2100, hitsOnly: false },
    () => 0.5,
  )
  assert.equal(narrow.plan.length, 5)
})

test('hard mode uses only designated tracks and rejects artist and hits filters', () => {
  const tracks = [
    { id: 'hard', name: 'Deep Cut', artist: 'Obscure Artist', genres: ['Rock'], difficulty: 5, hardModeEligible: true },
    { id: 'extra', name: 'Another Cut', artist: 'Another Artist', genres: ['Rock'], difficulty: 5, hardModeEligible: true, hardModeOnly: true },
    { id: 'normal', name: 'Hit', artist: 'Famous Artist', genres: ['Rock'], difficulty: 1, hit: true },
  ]
  const options = { hardMode: true, hitsOnly: false }
  assert.deepEqual(filterSongs(tracks, options).map((track) => track.id), ['hard', 'extra'])
  assert.deepEqual(filterSongs(tracks, { hitsOnly: false }).map((track) => track.id), ['hard', 'normal'])
  const run = createSoloRun(tracks, options, () => 0)
  assert.ok(run.plan.every((id) => id === 'hard' || id === 'extra'))
  assert.equal(restoreSoloRun(run, tracks).settings.hardMode, true)
  assert.throws(() => normalizeSongOptions({ ...options, artists: ['Obscure Artist'] }))
  assert.throws(() => normalizeSongOptions({ hardMode: true }))
  assert.deepEqual(rankSongMatches(tracks, 'obscure', 30, true), [])
  assert.deepEqual(rankSongMatches(tracks, 'obscure deep', 30, true), [])
  assert.deepEqual(rankSongMatches(tracks, 'deep cut', 30, true).map((track) => track.id), ['hard'])
  assert.deepEqual(rankSongMatches(tracks, 'obscure').map((track) => track.id), ['hard'])
})

test('default hard-mode pool includes more distinct artists than the full standard corpus', () => {
  const standard = loadBundledSonglessCatalog().map((track) => ({
    ...track,
    hardModeEligible: track.difficulty === 5 && track.streams > 0,
  }))
  const extra = loadHardSonglessCatalog()
  const artistCount = (tracks) => new Set(tracks.map((track) => normalizeCatalogText(track.artist))).size
  const standardArtists = artistCount(filterSongs(standard, { hitsOnly: false, yearFrom: 1900, yearTo: 2100 }))
  const hardArtists = artistCount(filterSongs([...standard, ...extra], { hardMode: true, hitsOnly: false }))
  assert.ok(hardArtists > standardArtists, `${hardArtists} hard artists vs ${standardArtists} standard artists`)
  assert.ok(extra.every((track) => track.previewUrl && track.name && track.artist))
})
test('live room has private unlocks, server-clock scoring, late-join warmups, independent answers and continuous transitions', () => {
  const r = room()
  beginSongless(r, 1000, () => 0.5)
  assert.equal(r.phase, 'countdown')
  assert.equal(songlessTick(r, 3999), false)
  songlessTick(r, 4000)
  assert.equal(r.phase, 'playing')
  const g = r.game,
    id = g.trackId,
    roundId = g.roundId,
    [a, b] = r.players
  assert.equal(g.deadline, 24000)
  assert.equal(songlessView(r, a, 4000).answer, null)
  assert.equal(songlessView(r, a, 4000).trackId, undefined)
  assert.notEqual(songlessView(r, a).clip, songlessView(r, b).clip)
  const action = (p, data, now = 4500) => songlessAction(r, p, { ...data, roundId }, now)
  action(a, { type: 'unlock', seconds: 3 })
  assert.equal(g.slots.a.unlocked, 3)
  assert.equal(g.slots.b.unlocked, 0.1)
  action(a, { type: 'unlock', seconds: 0.1 })
  assert.equal(g.slots.a.unlocked, 3)
  const wrong = songCatalog.find((t) => t.id !== id).id
  action(a, { type: 'guess', trackId: wrong })
  assert.equal(a.score, -500)
  assert.throws(() => action(a, { type: 'guess', trackId: wrong }))
  assert.equal(a.score, -500)
  action(a, { type: 'guess', trackId: id, score: 999999, seconds: 0.1, time: 0 })
  assert.equal(a.score, 5093 + 2500 - 500)
  assert.equal(songlessView(r, a).answer.id, id)
  assert.equal(songlessView(r, b).answer, null)
  assert.throws(() => action(a, { type: 'guess', trackId: id }))
  const c = player('c')
  r.players.push(c)
  songlessJoin(r, c, 14000)
  assert.equal(g.slots.c.eligible, true)
  const d = player('d')
  r.players.push(d)
  songlessJoin(r, d, 14001)
  assert.equal(g.slots.d.eligible, false)
  assert.throws(() => action(d, { type: 'guess', trackId: id }, 15000))
  assert.equal(d.score, 0)
  assert.throws(() => action(b, { type: 'guess', trackId: id }, 24000))
  songlessTick(r, 24000)
  assert.equal(r.phase, 'reveal')
  assert.equal(songlessView(r, b).answer.id, id)
  songlessTick(r, 30000)
  assert.equal(r.phase, 'playing')
  assert.equal(g.round, 2)
  assert.notEqual(g.roundId, roundId)
  assert.equal(g.slots.d.eligible, true)
  assert.equal(songlessView(r, b).answer, null)
  assert.throws(() => action(b, { type: 'guess', trackId: g.trackId }, 30100))
})
test('live chat filters title spoilers and basic abusive words; bounded excerpts contain exactly the granted samples', () => {
  const r = room()
  beginSongless(r, 0, () => 0.5)
  songlessTick(r, 3000)
  const a = r.players[0],
    title = songCatalog.find((t) => t.id === r.game.trackId).name
  assert.throws(() => songlessAction(r, a, { type: 'chat', text: title }, 4000))
  assert.throws(() => songlessAction(r, a, { type: 'chat', text: 'shit' }, 4000))
  songlessAction(r, a, { type: 'chat', text: 'good luck friends' }, 4000)
  songlessAction(r, a, { type: 'reaction', reaction: '🔥' }, 4000)
  songlessAction(r, a, { type: 'rename', name: 'New name' }, 4000)
  assert.equal(a.name, 'New name')
  assert.equal(r.game.messages.length, 2)
  for (const length of [0.1, 0.5, 1, 3, 30]) {
    const data = prefixWav(r.game.trackId, length)
    assert.equal(data.length, 44 + length * 44100)
    assert.equal(data.readUInt32LE(40), length * 44100)
    assert.equal(data.toString('ascii', 0, 4), 'RIFF')
  }
  assert.throws(() => prefixWav('../secret', 1))
  assert.throws(() => prefixWav(r.game.trackId, Infinity))
})

test('co-op shares unlocks, attempts and one team result without duplicate-score or late-join exploits', () => {
  const r = room()
  r.songMode = 'cooperative'
  beginSongless(r, 1000, () => 0.5)
  songlessTick(r, 4000)
  const [a, b] = r.players,
    g = r.game,
    roundId = g.roundId,
    id = g.trackId
  songlessAction(r, a, { type: 'unlock', roundId, seconds: 3 }, 4500)
  assert.equal(songlessView(r, b).unlocked, 3)
  const wrong = songCatalog.find((t) => t.id !== id).id
  songlessAction(r, b, { type: 'guess', roundId, trackId: wrong }, 4500)
  assert.deepEqual(songlessView(r, a).wrong, [wrong])
  assert.equal(g.teamScore, -500)
  assert.throws(() => songlessAction(r, a, { type: 'guess', roundId, trackId: wrong }, 4500))
  songlessAction(r, a, { type: 'guess', roundId, trackId: id }, 4500)
  assert.equal(g.teamScore, 7093)
  assert.equal(songlessView(r, b).done, 'correct')
  assert.equal(songlessView(r, b).answer.id, id)
  assert.equal(a.score + b.score, g.teamScore)
  const c = player('c')
  r.players.push(c)
  songlessJoin(r, c, 5000)
  assert.equal(songlessView(r, c).done, 'correct')
  assert.throws(() => songlessAction(r, c, { type: 'guess', roundId, trackId: id }, 5500))
  assert.equal(g.teamScore, 7093)
  songlessTick(r, 24000)
  songlessTick(r, 30000)
  assert.equal(songlessView(r, b).unlocked, 0.1)
  assert.equal(songlessView(r, b).done, false)
  assert.equal(g.teamScore, 7093)
})
test('bundled snapshot and genre buckets give the full Play Daily roster', async () => {
  const { loadBundledSonglessCatalog, bucketGenres, SONGLESS_GENRES } = await import('./games/songless-external.js')
  const tracks = loadBundledSonglessCatalog()
  assert.ok(tracks.length > 6000)
  const found = new Set(tracks.flatMap((track) => track.genres))
  assert.deepEqual([...found].sort(), [...SONGLESS_GENRES].sort())
  assert.deepEqual(bucketGenres(['Soft Rock', 'Pop/Rock', 'Disco']), ['Pop', 'Rock', 'Dance'])
})

test('song search ranks artist matches before title matches', async () => {
  const { rankSongMatches } = await import('../shared/songless-rules.mjs')
  const catalog = [
    { id: 1, name: '21 Guns', artist: 'Green Day' },
    { id: 2, name: 'Sweet Child O’ Mine', artist: "Guns N' Roses" },
    { id: 3, name: 'Other', artist: 'Someone' },
  ]
  assert.deepEqual(rankSongMatches(catalog, 'guns').map((t) => t.id), [2, 1])
  assert.deepEqual(rankSongMatches(catalog, ''), [])
})

test('Songless catalog exposes artwork for external tracks and matching local recordings', async () => {
  const local = songCatalog[0]
  const artworkUrl = 'https://example.test/cover.jpg'
  await initializeExternalSonglessCatalog({
    url: 'https://example.test/corpus.json',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ tracks: [
        { i: 'local-match', t: local.name, a: local.artist, c: artworkUrl },
        { i: 'new-track', t: 'Unique track', a: 'Unique artist', c: artworkUrl },
      ] }),
    }),
  })
  assert.equal(songCatalog.find((track) => track.id === local.id).artworkUrl, artworkUrl)
  assert.equal(songCatalog.find((track) => track.id === 'external:new-track').artworkUrl, artworkUrl)
  const r = room()
  r.songOptions = { hitsOnly: false, yearFrom: 1900 }
  beginSongless(r, 1000, () => 0.5)
  songlessTick(r, 4000)
  assert.equal(songlessView(r, r.players[0]).catalog.find((track) => track.id === local.id).artworkUrl, artworkUrl)
})

test('hard-mode room draws from the hard pool and reports title-only mode', () => {
  const r = room()
  r.songOptions = { hardMode: true, hitsOnly: false }
  beginSongless(r, 1000, () => 0.5)
  songlessTick(r, 4000)
  const view = songlessView(r, r.players[0])
  assert.equal(view.hardMode, true)
  assert.ok(view.catalog.some((track) => track.id === r.game.trackId))
  assert.ok(r.game.pool.every((id) => songCatalog.find((track) => track.id === id).hardModeEligible))
  songlessAction(r, r.players[0], { type: 'guess', trackId: r.game.trackId, roundId: r.game.roundId }, 4500)
  assert.equal(songlessView(r, r.players[0]).done, 'correct')
})
