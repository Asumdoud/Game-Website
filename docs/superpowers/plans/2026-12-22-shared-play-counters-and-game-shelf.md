# Shared Play Counters and Game Shelf Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Each task ends with its own focused verification.

**Goal:** Reorganize the shelf into Solo, Multiplayer, and Special sections and show a durable, shared counter that increments once at each real game start.

**Architecture:** Keep the existing catalog IDs as counter keys and persist totals plus processed event IDs in an atomic JSON file beside `CLUB_SESSION_FILE`. Record multiplayer starts at authoritative server transitions, and route client-observed solo starts through the private API. Keep OpenFront explicitly labelled as an outbound launch count.

**Tech Stack:** Node.js built-in test runner, Express, Socket.IO, React 19, Vite, shared ES modules, CSS.

**Spec:** `docs/superpowers/specs/2026-12-22-shared-play-counters-and-game-shelf-design.md`

## Global Constraints

- Use the existing file persistence pattern beside `CLUB_SESSION_FILE`; do not add a provider, dependency, or deployment setting.
- Durable counts require `CLUB_SESSION_FILE` to be on a persistent volume; support the documented single backend instance only.
- Do not store or simulate shared counts in browser storage or process memory alone.
- Count once per started run/session, not per player, card visit, setup, lobby, refresh, resume, reconnect, or repeated event ID.
- Retain processed event IDs indefinitely; do not add an expiry window or cap that could allow a late retry to increment again.
- Keep the existing game routes and modes. Put Bandle’s existing solo and multiplayer cards in Special.
- Label OpenFront `Launches`; count outbound-link clicks only and explain that external matches are not observable.
- Use visible text labels and accessible section headings as well as distinct, theme-aware colors.
- Do not run Safari QA. Do not push, merge, deploy, or modify Jellyfin media.
- Preserve unrelated and pre-existing untracked files; stage only files created or changed for this feature.
- Several planned target files already contain unrelated unstaged work. Before implementation, preserve that baseline; use patch staging for only this feature’s hunks, and skip an intermediate commit rather than staging unrelated hunks from a shared file.
- Before a feature commit, run `git diff --cached --check` on the selected staged hunks; run final `git diff --check` for remaining unstaged changes.

---

## File Map

- `shared/catalog.mjs` — export the OpenFront card definition, explicit shelf sections, and pure search/section filtering.
- `shared/catalog.test.mjs` — test disjoint section membership, special membership, and filtering.
- `server/play-counts.js` — file-backed counter store and default path derived from `CLUB_SESSION_FILE`.
- `server/play-count-routes.js` — authorized, origin-checked, no-store read and idempotent write API.
- `server/play-counts.test.js` — persistence, idempotency, concurrency, validation, and failed-write tests.
- `server/play-count-routes.test.js` — HTTP auth, origin, validation, CORS, cache, and duplicate-request tests.
- `server/index.js` — register the store/API; record Songless Live’s immediate start and accepted Socket.IO game starts.
- `server/games/bandle.js` — record Bandle solo only after session creation succeeds, using the caller’s idempotency ID.
- `server/bandle-solo-start.test.js` — verify the Bandle start endpoint reuses the original session and count for a retried event ID.
- `server/play-counts-starts.integration.test.js` — exercise real room starts and verify counts survive a server process restart.
- `server/bandle.integration.test.js` — verify the Bandle multiplayer start count across lobby and round transitions.
- `README.md` — document that shared counts inherit the existing persistent-volume and single-instance requirements.
- `client/src/play-counts.mjs` — client helper for submitting a start event; no local counter state.
- `client/src/play-counts.test.mjs` — test request path, credentials, stable event ID, and failure behavior.
- `client/src/game-start-boundaries.mjs` — pure predicates for fresh runs and implicit start transitions.
- `client/src/game-start-boundaries.test.mjs` — test allowed start signals and required non-start signals.
- `client/src/GameShelf.jsx` — render section headings, search/filter controls, cards, and server-fed count labels.
- `client/src/GameShelf.test.mjs` — server-render the shelf and verify section labels, count labels, and action labels.
- `client/src/App.jsx` — fetch counts on hub entry/return, pass actions and counts to the shelf, and add A Dark Room’s explicit entry action.
- Solo game start callers and card IDs: Fermi (`fermi-solo`), Block Blast (`tile-solo`), Word Hunt (`hunt-solo`), Coin Maze (`coin-solo`), Tomb of the Mask (`air-solo`), Traffic Jam (`traffic-solo`), Songless (`songless`), and Air Hockey Duel (`air-hockey-duel`) in their respective `client/src/games/*.jsx` files; Breakout (`breakout-solo`), Snake (`snake`), and Minesweeper (`mines`) in `Breakout.jsx` and `SoloClassics.jsx`; Daily Five (`puzzle`), A Dark Room (`adarkroom`), and OpenFront (`openfront`) in `App.jsx`/the shelf.
- `client/src/club/unslop.css` — add section/color treatments and count-footer styles with responsive behavior.

---

### Task 1: Define and test the mutually exclusive shelf catalog

**Files:**
- Modify: `shared/catalog.mjs`
- Create: `shared/catalog.test.mjs`

**Interfaces:**
- Produce `openFrontGame`, with `id: 'openfront'`, `multi: true`, and `solo: true`.
- Produce `gameShelfSections`, an array of `{ id, title, games }` sections in the order `solo`, `multiplayer`, `special`.
- Produce `filterShelfSections({ section = 'all', query = '' })`, returning only non-empty matching sections.
- Every card ID must occur in exactly one section. The Special IDs are `bandle`, `bandle-multiplayer`, `openfront`, `rhythm-plus`, and `adarkroom`.

- [ ] **Step 1: Write the failing membership and search tests**

```js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterShelfSections, gameShelfSections, multiplayer, openFrontGame, solo } from './catalog.mjs'

test('shelf sections are mutually exclusive and place special cards together', () => {
  assert.deepEqual(gameShelfSections.map(({ id }) => id), ['solo', 'multiplayer', 'special'])
  assert.equal(openFrontGame.id, 'openfront')
  assert.equal(openFrontGame.multi, true)
  assert.equal(openFrontGame.solo, true)
  const ids = gameShelfSections.flatMap(({ games }) => games.map(({ id }) => id))
  assert.equal(ids.length, new Set(ids).size)
  assert.deepEqual(
    gameShelfSections.find(({ id }) => id === 'special').games.map(({ id }) => id).sort(),
    ['adarkroom', 'bandle', 'bandle-multiplayer', 'openfront', 'rhythm-plus'],
  )
  assert.deepEqual(
    ids.sort(),
    [...multiplayer.map(({ id }) => id).filter((id) => id !== 'bandle-multiplayer'),
      ...solo.map(({ id }) => id).filter((id) => !['bandle', 'rhythm-plus', 'adarkroom'].includes(id)),
      'bandle', 'bandle-multiplayer', 'openfront', 'rhythm-plus', 'adarkroom'].sort(),
  )
})

test('filtering keeps search results in the selected section and omits empty sections', () => {
  assert.deepEqual(filterShelfSections().map(({ id }) => id), ['solo', 'multiplayer', 'special'])
  assert.deepEqual(
    filterShelfSections({ section: 'solo' }).flatMap(({ games }) => games.map(({ id }) => id)),
    ['breakout-solo', 'air-hockey-duel', 'fermi-solo', 'tile-solo', 'hunt-solo',
      'coin-solo', 'air-solo', 'traffic-solo', 'songless', 'puzzle', 'snake', 'mines'],
  )
  assert.deepEqual(
    filterShelfSections({ section: 'special', query: 'openfront' }).map(({ id }) => id),
    ['special'],
  )
  assert.deepEqual(filterShelfSections({ section: 'multiplayer' }).map(({ id }) => id), ['multiplayer'])
  assert.deepEqual(filterShelfSections({ section: 'solo', query: 'no such game' }), [])
})
```

The expected Solo ordering follows the existing `solo` array after Special-only cards are removed.

- [ ] **Step 2: Run the tests and confirm the exports are missing**

Run: `node --test shared/catalog.test.mjs`

Expected: FAIL because `gameShelfSections` and `filterShelfSections` are not exported.

- [ ] **Step 3: Add explicit catalog sections and pure filtering**

Build section arrays from the existing `multiplayer` and `solo` entries. Exclude `bandle-multiplayer` from Multiplayer; exclude `bandle`, `rhythm-plus`, and `adarkroom` from Solo; include those plus `openFrontGame` in Special. Preserve each original card ID and add the `multi` presentation flag to multiplayer-capable cards.

```js
export function filterShelfSections({ section = 'all', query = '' } = {}) {
  const needle = query.trim().toLowerCase()
  return gameShelfSections
    .filter((item) => section === 'all' || item.id === section)
    .map((item) => ({
      ...item,
      games: item.games.filter((game) =>
        `${game.name} ${game.description} ${game.reference || ''}`
          .toLowerCase()
          .includes(needle),
      ),
    }))
    .filter((item) => item.games.length > 0)
}
```

- [ ] **Step 4: Run the catalog tests**

Run: `node --test shared/catalog.test.mjs`

Expected: PASS with no duplicate IDs and the exact Special membership.

- [ ] **Step 5: Commit the catalog unit**

Stage only `shared/catalog.mjs` and `shared/catalog.test.mjs`; commit as `feat: define exclusive game shelf sections`.

---

### Task 2: Add a durable, idempotent play-count store

**Files:**
- Create: `server/play-counts.js`
- Create: `server/play-counts.test.js`

**Interfaces:**
- `createPlayCountStore({ file, gameIds })` returns:
  - `getAll()` → plain object from known game ID to non-negative integer.
  - `record(gameId, eventId)` → `{ count, duplicate }`.
- Default file: sibling `club-play-counts.json` beside the resolved `CLUB_SESSION_FILE`, or beside the existing `.club-sessions.json` default.
- `eventId` accepts 1–128 URL-safe characters from `[A-Za-z0-9._:-]`.
- `record` is synchronous and atomic within the documented single-process server. It must not mutate in-memory totals before the file replacement succeeds.

- [ ] **Step 1: Write the failing store tests**

Import `createPlayCountStore` and `defaultPlayCountFile` from `./play-counts.js` in the test module. Assert `defaultPlayCountFile(join(directory, 'club-sessions.json'))` equals `join(directory, 'club-play-counts.json')`.

```js
const first = store.record('snake', 'run-1')
assert.deepEqual(first, { count: 1, duplicate: false })
assert.deepEqual(store.record('snake', 'run-1'), { count: 1, duplicate: true })
assert.equal(store.record('snake', 'run-2').count, 2)
assert.deepEqual(store.record('snake', 'run-1'), { count: 1, duplicate: true })
assert.equal(store.record('openfront', 'run-1').count, 1)
assert.deepEqual(createPlayCountStore({ file, gameIds }).getAll(), {
  snake: 2,
  openfront: 1,
})
```

Add these separate `node:test` cases as well:

```js
test('missing files initialize every known ID to zero', () => {
  assert.deepEqual(store.getAll(), { snake: 0, openfront: 0 })
})
test('repeated submissions for one key increment once', () => {
  const results = Array.from({ length: 20 }, () => store.record('snake', 'shared-run'))
  assert.equal(store.getAll().snake, 1)
  assert.equal(results.filter(({ duplicate }) => !duplicate).length, 1)
})
test('new known cards are zero when reading an older valid counter file', () => {
  const initial = createPlayCountStore({ file, gameIds: ['snake'] })
  initial.record('snake', 'run-1')
  const expanded = createPlayCountStore({ file, gameIds: ['snake', 'openfront', 'new-card'] })
  assert.deepEqual(expanded.getAll(), { snake: 1, openfront: 0, 'new-card': 0 })
})
test('unknown cards and malformed persisted data throw without changing the file', () => {
  assert.throws(() => store.record('unknown-card', 'run-1'))
  assert.throws(() => store.record('snake', 'invalid event id'))
  writeFileSync(file, '{broken')
  assert.throws(() => createPlayCountStore({ file, gameIds }).getAll())
  assert.equal(readFileSync(file, 'utf8'), '{broken')
})
test('failed writes do not mutate in-memory totals', () => {
  const blocked = join(directory, 'missing-parent', 'counts.json')
  const unavailable = createPlayCountStore({ file: blocked, gameIds })
  assert.throws(() => unavailable.record('snake', 'run-1'))
  assert.deepEqual(unavailable.getAll(), { snake: 0, openfront: 0 })
})
```

Use a fresh `mkdtemp` directory and `t.after(() => rm(directory, { recursive: true, force: true }))` per test so no repository data is touched.
Import `mkdtempSync`, `readFileSync`, `rmSync`, and `writeFileSync` from `node:fs`, `tmpdir` from `node:os`, and `join` from `node:path`. Create each directory with `mkdtempSync(join(tmpdir(), 'play-counts-'))` and clean it with `t.after(() => rmSync(directory, { recursive: true, force: true }))`. Each test creates its own `file`, `directory`, `gameIds = ['snake', 'openfront']`, and `store`.

- [ ] **Step 2: Run the store tests and confirm failure**

Run: `node --test server/play-counts.test.js`

Expected: FAIL because `server/play-counts.js` does not exist.

- [ ] **Step 3: Implement lazy validation and atomic persistence**

Load the file on first read/write; a missing file yields zero counts. `loadValidatedState()` returns a complete in-memory count object, filling omitted current IDs with zero. Validate the stored version, counts, and processed event-key map. Allow a valid older file to omit newly introduced known card IDs and initialize those totals to zero; reject unknown stored card IDs. Store each processed key’s resulting count, not just `true`, so retrying an old event returns its original result even after later starts. Write a new state to a unique `wx` temporary file with mode `0600`, then rename it over the counter file. On parse or write errors, throw without overwriting the original file or changing the in-memory state.

Export `defaultPlayCountFile(sessionFile = process.env.CLUB_SESSION_FILE || resolve('.club-sessions.json'))`, returning `join(dirname(resolve(sessionFile)), 'club-play-counts.json')`. This shares the configured session file’s parent directory without adding another environment setting.
Use the on-disk shape `{ version: 1, counts: { [gameId]: number }, processed: { [gameIdAndEventId]: resultingCount } }`, with event keys formatted as `${gameId}:${eventId}`. Validate each total as a non-negative safe integer, every stored count key against the supplied known IDs, and every processed key/value against the known card ID, event-ID pattern, and that card’s total. Since card IDs do not contain `:`, parse a processed key at its first colon; colons after it remain part of the valid event ID. Leave malformed files untouched.
Import `mkdtempSync`, `readFileSync`, `rmSync`, `writeFileSync`, `renameSync`, and `unlinkSync` from `node:fs`; `randomBytes` from `node:crypto`; and `dirname`, `join`, and `resolve` from `node:path`.

```js
function writeAtomically(file, state) {
  const temporary = `${file}.${randomBytes(8).toString('hex')}.tmp`
  try {
    writeFileSync(temporary, JSON.stringify(state), { mode: 0o600, flag: 'wx' })
    renameSync(temporary, file)
  } catch (error) {
    try { unlinkSync(temporary) } catch {}
    throw error
  }
}

function record(gameId, eventId) {
  const current = loadValidatedState()
  const key = `${gameId}:${eventId}`
  if (Object.hasOwn(current.processed, key))
    return { count: current.processed[key], duplicate: true }
  const next = structuredClone(current)
  next.counts[gameId] += 1
  next.processed[key] = next.counts[gameId]
  writeAtomically(file, next)
  state = next
  return { count: next.counts[gameId], duplicate: false }
}
```

- [ ] **Step 4: Run the store tests**

Run: `node --test server/play-counts.test.js`

Expected: PASS, including reconstruction from the same file and duplicate events.

- [ ] **Step 5: Commit the store unit**

Stage only `server/play-counts.js` and `server/play-counts.test.js`; commit as `feat: persist idempotent game play counts`.

---

### Task 3: Add the authenticated read/write API

**Files:**
- Create: `server/play-count-routes.js`
- Create: `server/play-count-routes.test.js`
- Modify: `server/index.js`
- Modify: `README.md` — document the sibling counter file’s persistent-volume and single-instance requirements.

**Interfaces:**
- `registerPlayCountRoutes(app, { store, allowedOrigins, gameIds })`.
- `GET /api/play-counts` responds `{ counts }`.
- `POST /api/play-counts/:gameId/start` accepts `{ eventId }` and responds `{ count, duplicate }`.
- Invalid body/game/event returns `400`; a missing POST origin or any supplied untrusted origin returns `403`; store failures return `503`.
- Both routes set `Cache-Control: private, no-store`. Allowed cross-origin requests return the exact `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`.

- [ ] **Step 1: Add route tests before registering the route**

Create an Express test server with `createAccessGate({ password: 'test-only-password', production: false, sessionFile })`, mount `gate.middleware`, then register the play-count routes with `allowedOrigins: ['http://localhost:5173']` and `gameIds: ['snake', 'openfront']`. Save and temporarily set `process.env.CLIENT_ORIGIN = 'http://localhost:5173'` so the existing login middleware accepts the test login Origin; restore the previous value with `t.after`. Use the existing login flow from `server/access.test.js` to obtain the cookie. Assert:

```js
const request = (path, { origin, body, cookie: sessionCookie = cookie } = {}) =>
  fetch(`${base}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(sessionCookie ? { Cookie: sessionCookie } : {}),
      ...(origin ? { Origin: origin } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
assert.equal((await request('/api/play-counts', { cookie: '' })).status, 401)
assert.deepEqual(await (await request('/api/play-counts')).json(), {
  counts: { snake: 0, openfront: 0 },
})
assert.deepEqual(await (await request('/api/play-counts/snake/start', {
  origin: 'http://localhost:5173', body: { eventId: 'run-1' },
})).json(), { count: 1, duplicate: false })
assert.deepEqual(await (await request('/api/play-counts/snake/start', {
  origin: 'http://localhost:5173', body: { eventId: 'run-1' },
})).json(), { count: 1, duplicate: true })
const malformed = await fetch(`${base}/api/play-counts/snake/start`, {
  method: 'POST',
  headers: {
    Cookie: cookie,
    Origin: 'http://localhost:5173',
    'Content-Type': 'application/json',
  },
  body: '{',
})
assert.equal(malformed.status, 400)
```

Also submit twenty `fetch` POSTs concurrently after the first `run-1` write, using one new event ID:

```js
const parallel = await Promise.all(Array.from({ length: 20 }, () =>
  request('/api/play-counts/snake/start', {
    origin: 'http://localhost:5173', body: { eventId: 'run-parallel' },
  }).then((response) => response.json()),
))
assert.equal(parallel.filter(({ duplicate }) => !duplicate).length, 1)
assert.ok(parallel.every(({ count }) => count === 2))
```

Then assert the total remains two. Also assert that GET from an allowed Origin returns the exact CORS headers and `Vary: Origin`; a supplied hostile Origin on GET or POST returns `403`; a POST with no Origin returns `403`; an unknown card and invalid or missing event ID return `400`; malformed JSON returns `400`; an allowed-origin `OPTIONS` preflight returns `204` with the exact origin, credentials, methods, and content-type headers; and GET/POST/preflight responses include `Cache-Control: private, no-store` where applicable.

Register a second route-test app with a store whose `getAll()` and `record()` both throw. Assert the authorized GET and valid allowed-origin POST each return `503`, include `Cache-Control: private, no-store`, and never return a fabricated count.

- [ ] **Step 2: Run route tests and confirm failure**

Run: `node --test server/play-count-routes.test.js`

Expected: FAIL because the route module and endpoints do not exist.

- [ ] **Step 3: Implement the route module and register it after access middleware**

Set `Cache-Control: private, no-store` before parsing so malformed-body responses are also uncached. Use `express.json({ limit: '2kb', type: 'application/json' })`. Reject any supplied origin outside `allowedOrigins`; additionally reject a POST with no `Origin`. Set exact-origin CORS headers and `Vary: Origin` only for an allowed supplied origin. Handle allowed-origin `OPTIONS` preflight for GET/POST and `Content-Type`. Catch store errors and return `503` without a local fallback.

Import `express` and `{ originAllowed }` from `../shared/origin-rules.mjs` in `server/play-count-routes.js`. In `server/index.js`, build `gameIds` from `gameShelfSections`, instantiate one store using `defaultPlayCountFile()`, and call `registerPlayCountRoutes(app, { store, allowedOrigins, gameIds })` after `app.use(access.middleware)`. In the existing README persistence note, add that `club-play-counts.json` is written beside `CLUB_SESSION_FILE`, so the existing persistent-volume and single-backend-instance requirements also apply to shared play counts; add no new environment variable or provider.

```js
export function registerPlayCountRoutes(app, { store, allowedOrigins, gameIds }) {
  const json = express.json({ limit: '2kb', type: 'application/json' })
  app.use('/api/play-counts', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store')
    const origin = req.get('origin')
    if (origin && !originAllowed(origin, allowedOrigins)) return res.status(403).end()
    if (req.method === 'POST' && !origin) return res.status(403).end()
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      return res.status(204).end()
    }
    next()
  })
  app.get('/api/play-counts', (_req, res) => {
    try { return res.json({ counts: store.getAll() }) }
    catch { return res.status(503).json({ error: 'Play counts are unavailable.' }) }
  })
  app.post('/api/play-counts/:gameId/start', json, (req, res) => {
    if (!gameIds.includes(req.params.gameId))
      return res.status(400).json({ error: 'Unknown game ID.' })
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(req.body?.eventId || ''))
      return res.status(400).json({ error: 'Invalid event ID.' })
    try { return res.json(store.record(req.params.gameId, req.body.eventId)) }
    catch {
      return res.status(503).json({ error: 'Play counts are unavailable.' })
    }
  })
  app.use('/api/play-counts', (error, _req, res, _next) =>
    res.status(400).json({ error: 'Invalid play-count request.' }),
  )
}
```

- [ ] **Step 4: Run route and store tests**

Run: `node --test server/play-counts.test.js server/play-count-routes.test.js`

Expected: PASS for persistence, origin, authorization, and failure cases.

- [ ] **Step 5: Commit the route unit**

Stage only the route module/tests, API registration hunks, and the README persistence-note hunk; commit as `feat: expose private play count API`.

---

### Task 4: Count authoritative multiplayer session starts

**Files:**
- Modify: `server/index.js`
- Create: `server/play-counts-starts.integration.test.js`
- Modify: `server/bandle.integration.test.js` — assert Bandle multiplayer starts count once per accepted session.

**Interfaces:**
- Internal accepted starts call `store.record(gameId, randomUUID())` once after the game start succeeds.
- A failed store write is logged and does not undo an already-started game.
- The recorded ID is the room type/card ID. The start is not recorded per socket or player.

- [ ] **Step 1: Write a server integration test for non-starts and starts**

Follow `server/private-socket.test.js` to choose a free port, spawn `server/index.js` with `PORT`, a temporary `CLUB_SESSION_FILE`, and `CLIENT_ORIGIN` set to the test base URL, log in with a test club password, and connect two Socket.IO clients with the returned cookie. Assert:
1. Counts stay zero after room creation, joining, and lobby configuration.
2. A non-host start attempt while the room is in the lobby leaves `strategy` at zero.
3. Starting a strategy room as host changes `strategy` from zero to one.
4. The other player’s state update does not add a second count.
5. A repeated start action while the room is already active does not count.
6. Returning the host to the lobby and starting again changes the count to two.
7. Refresh/rejoin in a lobby leaves counts unchanged.
8. Songless Live room creation increments `songless-multiplayer` once; later rounds and `restart` actions do not add another count.
9. In a second server process, keep the session file in a writable temporary directory but create a directory at the sibling `club-play-counts.json` path. Login must still work; a valid strategy start still reaches `playing`, a play-count API POST returns `503`, and no local fallback appears.

In `server/bandle.integration.test.js`, point `CLUB_SESSION_FILE` at a temporary directory sibling before spawning the server. Assert `bandle-multiplayer` is zero after room creation/join, one after the first accepted host start, still one after advancing to another round, and two after returning to the lobby and starting again. The test may retain its existing `GAME_ARCHIVE_ROOT` skip condition.

- [ ] **Step 2: Run the integration test and confirm it fails**

Run: `node --test server/play-counts-starts.integration.test.js`

Expected: FAIL because the play-count endpoint is not registered and no valid start count is available.

- [ ] **Step 3: Instrument the accepted Socket.IO start transition**

Track whether the incoming action is a valid start from a lobby. After the game-specific start function succeeds and before acknowledging/broadcasting, record once. Do not instrument room creation, join, option actions, gameplay actions, or transitions where the game remains in the lobby.

For Songless Live, call the same recorder immediately after `beginSongless(room)` succeeds in the create handler. This is its actual session start, not a lobby.

```js
const startedFromLobby = data.type === 'start' && room.phase === 'lobby'
// Run the existing game-specific start branch.
if (startedFromLobby && room.phase !== 'lobby')
  recordStartedSession(room.type, randomUUID())
```

Place the accepted-transition check around the complete action dispatch so it also observes the separate Bandle multiplayer branch. Failed branches return before the check; do not count Songless Live's later `restart` rounds.

- [ ] **Step 4: Verify integration and process-restart persistence**

Run: `node --test server/play-counts-starts.integration.test.js`

The test must stop and respawn the server using the same temporary `CLUB_SESSION_FILE`, then GET `/api/play-counts` and assert the recorded strategy total remains `2`. The failed-write case must leave the game active, return `503` for the failed POST, and emit a server-side error.

- [ ] **Step 5: Commit the multiplayer start unit**

Stage only the server start changes and both relevant integration-test changes; commit as `feat: count multiplayer game session starts`.

---

### Task 5: Count Bandle solo starts at the server boundary

**Files:**
- Modify: `server/games/bandle.js`
- Modify: `server/index.js` — pass the shared store into `registerBandle`.
- Create: `server/bandle-solo-start.test.js` — focused in-memory start-route coverage independent of archive fixtures.
- Later caller update: `client/src/games/Bandle.jsx` in Task 7.

**Interfaces:**
- `registerBandle(app, rooms, { ..., playCounts })`.
- The solo start request includes the same `eventId` if retried.
- Retrying an active `eventId` returns the original `sessionId` and does not create another solo session.
- Count only after a valid Bandle session and first round have been created.

- [ ] **Step 1: Write a Bandle solo route test**

Register Bandle against a two-track in-memory catalog and a temporary count store. POST a valid mode/options/event ID and assert the response contains a `sessionId` and Bandle total is one. Repeat the request with the same event ID and assert the response has the same `sessionId` and the Bandle total remains one. Missing or invalid event IDs must return `400`; a request rejected for no matching tracks must leave the total unchanged.

- [ ] **Step 2: Run the focused Bandle test and confirm failure**

Run: `node --test server/bandle-solo-start.test.js`

Expected: FAIL because the start route does not yet record an event ID.

- [ ] **Step 3: Add server-side idempotent counting**

Validate `eventId` before creating the session. Keep an in-memory `eventId -> sessionId` map alongside the existing two-hour solo-session lifetime and prune its mappings when sessions expire. If an unexpired event ID already maps to a session, call `playCounts.record('bandle', eventId)` again (the store makes this safe), then return the existing session view without calling `startSoloRound` again. This lets a retry recover a transient count write failure without creating another run. For a new event, call `startSoloRound`, insert the session and event mapping, then call `playCounts.record('bandle', eventId)`. Keep store errors from turning an already-created Bandle session into a false start failure; log them and return the actual session response. The client stores one event ID for the pending explicit start attempt and reuses it after a timeout or lost response; clear it only after a successful response.

- [ ] **Step 4: Run Bandle tests**

Run: `node --test server/bandle-solo-start.test.js server/bandle-media.test.js`

Expected: PASS. The focused in-memory start-route test must run and pass without `GAME_ARCHIVE_ROOT`; the media test creates its own temporary archive fixture.

- [ ] **Step 5: Commit Bandle route coverage**

Stage only Bandle route hunks, the `registerBandle` store argument, and the focused test; commit as `feat: count Bandle solo starts once`.

---

### Task 6: Add the client start-event helper

**Files:**
- Create: `client/src/play-counts.mjs`
- Create: `client/src/play-counts.test.mjs`

**Interfaces:**
- `createPlayEventId()` returns a UUID.
- `reportPlayStart({ serverUrl = getDefaultServerUrl(), gameId, eventId, fetchImpl = globalThis.fetch })` POSTs to `/api/play-counts/:gameId/start` with credentials and the unchanged event ID.
- Return the server count on success and `null` on a network/API failure. Do not read or write browser storage.

- [ ] **Step 1: Write helper request tests**

Assert `createPlayEventId()` matches the UUID format. Stub `fetchImpl`, call `reportPlayStart` twice with the same event ID, and assert both requests use the same encoded game path, `POST`, `credentials: 'include'`, JSON content type, and identical body. Also call it without `serverUrl` in the Node test environment and assert the request uses `http://localhost:3001`; add tests for a failed HTTP response and a thrown fetch or JSON parse failure returning `null`.

- [ ] **Step 2: Run the helper tests and confirm failure**

Run: `node --test client/src/play-counts.test.mjs`

Expected: FAIL because the helper module does not exist.

- [ ] **Step 3: Implement the small helper**

Generate UUIDs through `globalThis.crypto.randomUUID()`. Keep the event ID supplied by the caller unchanged across retries. `getDefaultServerUrl()` uses the existing `VITE_SERVER_URL` when set, otherwise `location.origin` in production and `http://localhost:3001` in development; guard access to `location` so the helper can be imported by Node tests. Catch transport and parse failures and return `null`.

```js
function getDefaultServerUrl() {
  const env = import.meta.env || {}
  if (env.VITE_SERVER_URL) return env.VITE_SERVER_URL
  if (env.PROD && typeof location !== 'undefined') return location.origin
  return 'http://localhost:3001'
}

export async function reportPlayStart({
  serverUrl = getDefaultServerUrl(),
  gameId,
  eventId,
  fetchImpl = globalThis.fetch,
}) {
  try {
    const response = await fetchImpl(`${serverUrl}/api/play-counts/${encodeURIComponent(gameId)}/start`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId }),
    })
    return response.ok ? (await response.json()).count : null
  } catch {
    return null
  }
}
```

- [ ] **Step 4: Run the helper tests**

Run: `node --test client/src/play-counts.test.mjs`

Expected: PASS with no `localStorage` reads or writes.

- [ ] **Step 5: Commit the client helper**

Stage only `client/src/play-counts.mjs` and its test; commit as `feat: add client play start reporting`.

---

### Task 7: Wire ordinary solo starts and the Bandle caller

**Files:**
- Create: `client/src/game-start-boundaries.mjs`
- Create: `client/src/game-start-boundaries.test.mjs`
- Modify: `client/src/games/Fermi.jsx`
- Modify: `client/src/games/TileFit.jsx`
- Modify: `client/src/games/WordHunt.jsx`
- Modify: `client/src/games/CoinMaze.jsx`
- Modify: `client/src/games/AirHockey.jsx`
- Modify: `client/src/games/TrafficJam.jsx`
- Modify: `client/src/games/Songless.jsx`
- Modify: `client/src/games/AirHockeyDuel.jsx`
- Modify: `client/src/games/Bandle.jsx`
- Test: `client/src/play-counts.test.mjs`

**Interfaces:**
- `isFreshRunId(previousRunId, nextRunId)` returns true only for a non-empty run ID different from the previous one.
- Report the exact shelf IDs: Fermi `fermi-solo`, Block Blast `tile-solo`, Word Hunt `hunt-solo`, Coin Maze `coin-solo`, Tomb of the Mask `air-solo`, Traffic Jam `traffic-solo`, Songless `songless`, and Air Hockey Duel `air-hockey-duel`.
- Each fresh solo start creates one event ID and reports only after a playable run/session is successfully created.
- Multiplayer room start remains server-owned; room-mode components do not report client solo events.
- Bandle solo includes `eventId` in its existing `/api/bandle/solo/start` request.

- [ ] **Step 1: Write a failing fresh-run boundary test**

Create `client/src/game-start-boundaries.test.mjs` and test:

```js
assert.equal(isFreshRunId(null, 'run-1'), true)
assert.equal(isFreshRunId('run-1', 'run-1'), false)
assert.equal(isFreshRunId('run-1', ''), false)
```

- [ ] **Step 2: Run the boundary test and confirm failure**

Run: `node --test client/src/game-start-boundaries.test.mjs`

Expected: FAIL because `game-start-boundaries.mjs` does not exist.

- [ ] **Step 3: Implement the predicate and wire successful start callbacks**

Implement `isFreshRunId`, then call `reportPlayStart` from the fresh-run creation handlers for Fermi (`fermi-solo`), Block Blast (`tile-solo`), Word Hunt (`hunt-solo`), Coin Maze (`coin-solo`), Tomb of the Mask (`air-solo`), Traffic Jam (`traffic-solo`), Songless (`songless`), and Air Hockey Duel (`air-hockey-duel`). Use a unique, non-repeating run ID if the run exposes one; otherwise create a UUID once for that start. Do not use a deterministic puzzle/level seed by itself when it can repeat across separate runs. Do not call from render, saved-run restoration, settings, pause/resume, or room components. Add `eventId` to Bandle’s request body while retaining its loading/error behavior; keep the ID for retries of that same start request.

For Air Hockey Duel, count each new match started by `startMatch` or `restartMatch`; neither pause nor resume creates a new match count.

- [ ] **Step 4: Run helper and game-specific tests**

Run: `node --test client/src/play-counts.test.mjs client/src/game-start-boundaries.test.mjs client/src/games/Fermi.test.js client/src/games/fermi-run.test.js client/src/games/songless-scrub.test.mjs`

Expected: PASS. During the browser check in Task 10, verify each wired button starts one run and no page/lobby entry increments its card.

- [ ] **Step 5: Commit ordinary solo wiring**

Stage only the listed callers and helper test changes; commit as `feat: count fresh solo game runs`.

---

### Task 8: Wire implicit and special solo start boundaries

**Files:**
- Modify: `client/src/App.jsx`
- Modify: `client/src/games/Breakout.jsx`
- Modify: `client/src/games/SoloClassics.jsx`
- Modify: `client/src/games/RhythmPlus.jsx`
- Modify: `client/src/games/Bandle.jsx`
- Modify: `client/src/game-start-boundaries.mjs`
- Modify: `client/src/game-start-boundaries.test.mjs`

**Interfaces:**
- Report the exact shelf IDs: Breakout `breakout-solo`, Daily Five `puzzle`, Snake `snake`, Minesweeper `mines`, Rhythm Plus `rhythm-plus`, and A Dark Room `adarkroom`.
- `isFirstAcceptedAction({ accepted, alreadyStarted })` is true only for a newly accepted action; `isInitialRunActivation({ wasRunning, alreadyStarted, willRun, canStart = true })` is true only for a permitted transition into a fresh running state.
- `isFreshReadyLaunch({ solo, status, alreadyReported })`, `isFirstBoardReveal({ isSolo, isFreshBoard, action })`, and `isSuccessfulFreshAudioStart({ succeeded, resuming })` return true only for their named fresh-start conditions.
- `dailyFiveEventId(day, runId)` returns `daily-five:${day}:${runId}`. `dailyFiveSavedRunId(saved)` returns a non-empty `startRunId` only when the saved object also has at least one accepted guess.
- Daily Five event IDs are unique per local run and stable across refresh, not one shared ID per date. Persist the event ID alongside that day’s saved guesses; derive the submitted event key from `{ day, runId }`.
- Legacy guess arrays remain readable but have no retroactive count ID.
- Breakout, Snake, Minesweeper, and Rhythm Plus keep an event ID per fresh run, and use it only at the boundaries below.
- A Dark Room’s `iframe` is not mounted until the explicit entry action is selected.

- [ ] **Step 1: Add failing tests for each implicit boundary**

Extend `game-start-boundaries.test.mjs` to test all allowed start signals and non-start cases, including:

```js
assert.equal(isFirstAcceptedAction({ accepted: true, alreadyStarted: false }), true)
assert.equal(isFirstAcceptedAction({ accepted: false, alreadyStarted: false }), false)
assert.equal(isFirstAcceptedAction({ accepted: true, alreadyStarted: true }), false)
assert.equal(isInitialRunActivation({ wasRunning: false, alreadyStarted: false, willRun: true }), true)
assert.equal(isInitialRunActivation({ wasRunning: true, alreadyStarted: true, willRun: true }), false)
assert.equal(isFreshReadyLaunch({ solo: true, status: 'ready', alreadyReported: false }), true)
assert.equal(isFreshReadyLaunch({ solo: false, status: 'ready', alreadyReported: false }), false)
assert.equal(isFreshReadyLaunch({ solo: true, status: 'ready', alreadyReported: true }), false)
assert.equal(isSuccessfulFreshAudioStart({ succeeded: true, resuming: false }), true)
assert.equal(isSuccessfulFreshAudioStart({ succeeded: false, resuming: false }), false)
assert.equal(isSuccessfulFreshAudioStart({ succeeded: true, resuming: true }), false)
assert.equal(isFirstBoardReveal({ isSolo: true, isFreshBoard: true, action: 'reveal' }), true)
assert.equal(isFirstBoardReveal({ isSolo: true, isFreshBoard: true, action: 'flag' }), false)
assert.equal(isFirstBoardReveal({ isSolo: true, isFreshBoard: false, action: 'reveal' }), false)
assert.equal(isInitialRunActivation({ wasRunning: false, alreadyStarted: false, willRun: true, canStart: false }), false)
assert.equal(dailyFiveEventId('2026-12-22', 'local-run-a'), dailyFiveEventId('2026-12-22', 'local-run-a'))
assert.notEqual(dailyFiveEventId('2026-12-22', 'local-run-a'), dailyFiveEventId('2026-12-22', 'local-run-b'))
assert.notEqual(dailyFiveEventId('2026-12-22', 'local-run-a'), dailyFiveEventId('2026-12-23', 'local-run-a'))
assert.equal(dailyFiveSavedRunId({ guesses: ['CRANE'], startRunId: 'local-run-a' }), 'local-run-a')
assert.equal(dailyFiveSavedRunId(['CRANE']), null)
assert.equal(dailyFiveSavedRunId({ guesses: [], startRunId: 'local-run-a' }), null)
```

- [ ] **Step 2: Run the tests and confirm failure**

Run: `node --test client/src/game-start-boundaries.test.mjs`

Expected: FAIL because the implicit-boundary predicates and Daily Five ID helper have not been added.

- [ ] **Step 3: Wire the input-driven and special starts**

Implement `isFirstAcceptedAction`, `isInitialRunActivation`, `isFreshReadyLaunch`, `isFirstBoardReveal`, `isSuccessfulFreshAudioStart`, `dailyFiveEventId(day, runId)`, and `dailyFiveSavedRunId(saved)` in `game-start-boundaries.mjs`, and use those helpers in the component handlers. For Bandle, create one event ID with `createPlayEventId()` before the first start POST, retain it across retries, and clear it only after a successful response.

Implement these exact boundaries:
- Daily Five (`puzzle`) reports after the first valid accepted guess only. Save `{ guesses, startRunId }`; restore `saved.guesses` when `saved` is an object and restore `saved` directly for legacy `string[]` values. On a fresh first guess, create `startRunId` with `createPlayEventId()` and persist it alongside the accepted guess before reporting. If a saved `startRunId` exists after refresh, retry `dailyFiveEventId(day, startRunId)`; never create a second ID for the same saved daily run. A legacy saved run with guesses but no ID does not count retroactively. This ID-only local persistence is for idempotency; never persist a shared total in the browser.
- Breakout reports on the first Serve ball/board launch from `ready`; reset alone and pause/resume do not report.
- Snake reports on the first Play/Space/button/board-click transition into a fresh run; reset/settings do not report, and pause/resume does not count.
- Minesweeper reports on the first actual reveal of a fresh board; flags and flag-mode actions do not report.
- Rhythm Plus (`rhythm-plus`) reports only after `audio.play()` succeeds for a fresh chart run or new recording; a paused resume (`play(false)`) does not report.
- Bandle reports through the server start request with its single generated event ID.
- A Dark Room (`adarkroom`) requires the in-page entry button, then mounts the iframe and reports once for that explicit entry.
- OpenFront reports the outbound anchor click without preventing its existing target/link behavior.

- [ ] **Step 4: Run focused client tests**

Run: `node --test client/src/play-counts.test.mjs client/src/game-start-boundaries.test.mjs client/src/games/air-hockey-duel-feedback.test.mjs`

Expected: PASS. Do not count a setup screen, failed audio play, flag, invalid guess, refresh, or resumed session.

- [ ] **Step 5: Commit special start boundaries**

Stage only the listed components and tests; commit as `feat: count implicit and special game starts`.

---

### Task 9: Render the grouped shelf, shared values, and accessible styling

**Files:**
- Create: `client/src/GameShelf.jsx`
- Create: `client/src/GameShelf.test.mjs`
- Modify: `client/src/App.jsx`
- Modify: `client/src/club/unslop.css`

**Interfaces:**
- `GameShelf` receives `query`, `sectionFilter`, `counts`, `countsStatus`, `onQueryChange`, `onSectionChange`, `onSelectGame`, `onOpenFront`, and `openFrontUrl`.
- App requests counts from the server when the hub is shown, including after returning from a game. It displays `Loading plays` before the first response and `Plays unavailable` only when no successful count has ever been loaded. A failed refresh or start report preserves the last server-confirmed values; it never substitutes browser storage or optimistic totals.
- Each rendered section uses `aria-labelledby` pointing to its visible heading. All filter controls expose pressed state and visible names.
- Render the four visible filters **All**, **Solo**, **Multiplayer**, and **Special**; All shows all non-empty sections and each other filter shows only its matching section.
- Search changes expose a polite result-count status, including zero results.

- [ ] **Step 1: Write server-rendered shelf tests**

Use `vite.createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })` and `react-dom/server` as in `client/src/games/Fermi.test.js`. Render the shelf with known counts and assert all four filter labels and `aria-pressed` state; headings for Solo, Multiplayer, and Special; one `aria-labelledby` per section; `Plays: 0` and `Plays: 7`; OpenFront `Launches: 4`; and supporting text that external matches are not observed. Render empty search results and assert the status says `0 games` and uses a polite live region.

- [ ] **Step 2: Run the shelf test and confirm failure**

Run: `node --test client/src/GameShelf.test.mjs`

Expected: FAIL because `GameShelf.jsx` does not exist.

- [ ] **Step 3: Implement the shelf and connect App state**

Render the sections returned by `filterShelfSections`. Use text section badges and the visual classes `shelf-section--multiplayer` and `shelf-section--special`. Preserve each existing card’s route/action. Fetch `GET /api/play-counts` on hub entry/return with credentials; keep the last successful counts on refresh failure and show unavailable only before any successful response. Let the OpenFront anchor open normally while submitting its launch event.

- [ ] **Step 4: Add responsive, theme-aware section/card styles**

In `unslop.css`, add high-contrast border/background/accent treatments for Multiplayer and Special, a stable footer row at each card’s bottom, and breakpoints preserving the existing three/two/one-column layout. Keep the visible section text and labels in both themes.

- [ ] **Step 5: Run shelf and catalog tests**

Run: `node --test shared/catalog.test.mjs client/src/GameShelf.test.mjs`

Expected: PASS for membership, filtering, accessible labels, and count labels.

- [ ] **Step 6: Commit shelf rendering**

Stage only the component, tests, App, and shelf stylesheet; commit as `feat: group shelf and show shared play counts`.

---

### Task 10: Verify real interactions, responsiveness, and the full repository checks

**Files:** No additional code unless a verification failure identifies a relevant fix.

**Interfaces:** Verify through the actual client and server that displayed counts match server responses and that behavior stays within the approved spec.

- [ ] **Step 1: Run focused server and client tests**

Run:

```sh
node --test shared/catalog.test.mjs \
  client/src/play-counts.test.mjs \
  client/src/game-start-boundaries.test.mjs \
  client/src/GameShelf.test.mjs \
  server/play-counts.test.js \
  server/play-count-routes.test.js \
  server/play-counts-starts.integration.test.js \
  server/bandle-solo-start.test.js \
  server/bandle.integration.test.js
```

Expected: PASS. If an archive-dependent Bandle test is skipped without `GAME_ARCHIVE_ROOT`, the in-memory Bandle start-route test from Task 5 must execute and pass.

- [ ] **Step 2: Exercise the actual UI in Chromium**

Run `npm run dev:server` with `CLUB_SESSION_FILE` pointing into a newly created temporary directory outside the repository, then run `npm run dev:client`. This prevents test counts or sessions from writing beside project files. Use the attached OpenCode Chromium browser and manually size its viewport/window to 390px, 768px, and 1280px wide. At each width, verify all headings and filter labels, the Special color/text distinction, card footer visibility, and `document.documentElement.scrollWidth <= window.innerWidth`; check light and dark themes. If the attached Chromium viewport cannot be set to those widths, record the responsive sizes as unverified rather than substituting a Safari check or claiming CSS inspection proves them.

- [ ] **Step 3: Exercise start and non-start flows against the real API**

Compare `GET /api/play-counts` before and after:
1. Open every card and enter Bandle/Songless/game setup: no increment yet. Songless Live room creation is its actual session start and increments once.
2. Start each solo game: one increment on its exact shelf card (`fermi-solo`, `tile-solo`, `hunt-solo`, `coin-solo`, `air-solo`, `traffic-solo`, `songless`, `air-hockey-duel`, `breakout-solo`, `snake`, `mines`, `puzzle`, `bandle`, `rhythm-plus`, or `adarkroom`); return to the hub and confirm the card value.
3. Refresh/re-enter or resume a saved/paused run: no increment.
4. Create and join a multiplayer room: no increment; accepted start: one increment total across participants.
5. Reconnect after start: no increment; return to lobby and start a new session: one more increment.
6. Open A Dark Room’s card without selecting its entry action: no increment; select entry: one increment.
7. Click OpenFront’s link: `Launches` increases once while the card remains in the shelf; do not infer an external match start.

- [ ] **Step 4: Run the required complete checks**

Run:

```sh
npm test
npm run lint
npm run build
git diff --check
```

Expected: every command exits successfully. Report any existing or environment-dependent failure exactly; do not infer gameplay correctness from a build.

- [ ] **Step 5: Review every changed file and caller**

Review the full diff, API callers, persisted file format/path, count response handling, race/double-count behavior, authorization and origin checks, failed-write behavior, accessibility, color contrast, and mobile overflow. Confirm unrelated untracked work remains unstaged and untouched.

- [ ] **Step 6: Report the result without deployment**

Summarize implemented behavior and test evidence. State that the counts require the documented persistent backend volume and single-instance setup. Do not push, merge, deploy, or alter Jellyfin media.
