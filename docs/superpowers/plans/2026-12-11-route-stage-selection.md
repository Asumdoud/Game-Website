# Route, Stage, and Difficulty Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add validated start-stage and route-length selection to the three staged route games, while preserving independent game-specific difficulty settings and current defaults.

**Architecture:** Put route-option normalization and selected-tier generation in the shared staged-run rules. Air Hockey and Traffic Jam use that lifecycle; Coin Maze applies the same options to its separate timed-chaser lifecycle. Multiplayer room options are host-selected and server-validated. A shared client control feeds solo setup and host lobbies, while best-time totals are partitioned by route configuration and per-puzzle records remain global.

**Tech Stack:** JavaScript ES modules, React 19, Vite, Node.js `node:test`, Socket.IO.

**Spec:** `docs/superpowers/specs/2026-12-11-route-stage-selection-design.md`

## Global Constraints

- Start tier and `stage` are zero-based in run data; the UI displays one-based tier numbers.
- A route has three tiers; `routeLength` is 1 through `3 - startStage` and does not wrap.
- Defaults remain start tier 1, route length 3, and Traffic Jam board size 6×6.
- Traffic Jam board size and Minesweeper Easy/Medium remain separate, pre-play difficulty choices.
- Do not add stage selectors to CAH, Bandle, games that only have rounds/clue reveals/endless play, or games without a defined difficulty.
- Keep legacy saves, default best-time records, server-authoritative multiplayer, and existing gameplay rules working.
- Add no dependencies. Preserve all unrelated working-tree changes; do not touch `openfront/` or duplicate `* 2.*` files.
- Do not deploy or publish. Do not commit or push unless the user explicitly asks.
- Verify browser gameplay in the in-app Chromium browser at a 390px CSS viewport where applicable; a build is not gameplay verification.

---

## File map

- `shared/staged-run.mjs` — validate route options, select the requested consecutive tier segment, advance to the selected route endpoint, and replay legacy/new saves.
- `shared/air-rules.mjs` and `shared/traffic-rules.mjs` — expose the shared route options; Traffic Jam also carries `boardSize`.
- `shared/coin-rules.mjs` — use the selected segment while preserving timed chase, pause, reset, and catch behavior.
- `server/games/staged-room.js` and `server/games/{air,coin,traffic}.js` — create authoritative runs with a common route-options object.
- `server/index.js` — initialize and expose lobby route settings; accept only validated host updates before start.
- `server/staged-run.test.js`, `server/{air-rules,coin-rules,traffic-rules}.test.js`, `server/{traffic,coin}.integration.test.js` — unit and real Socket.IO coverage.
- `client/src/games/route-setup.mjs` and `route-setup.test.js` — testable route-length choices and clamping behavior used by the UI.
- `client/src/games/RouteSetup.jsx` and `route-setup.css` — shared accessible controls for start tier and route length.
- `client/src/games/{AirHockey,CoinMaze,TrafficJam,TimedRoute}.jsx` and `air.css`, `coin.css`, `traffic.css` — solo setup, lobby controls, and clear tier/route progress labels.
- `client/src/games/best-times.js` and `best-times.test.js` — preserve per-puzzle times while keeping route totals specific to the selected route and difficulty.
- `RESUME.md` and `IMPLEMENTATION_PROGRESS.md` — record implementation state and only verified gameplay evidence.

## Task 1: Add shared route-option validation and staged-run support

**Files:**
- Modify: `shared/staged-run.mjs`
- Modify: `shared/air-rules.mjs`
- Modify: `shared/traffic-rules.mjs`
- Test: `server/staged-run.test.js`
- Test: `server/air-rules.test.js`
- Test: `server/traffic-rules.test.js`

**Interfaces:**
- Add `normalizeRouteOptions(options = {}, stageCount = 3)`, returning `{ startStage, routeLength }`. It validates integer `startStage` in `[0, stageCount - 1]`; an omitted `routeLength` defaults to `stageCount - startStage`; otherwise the length must be an integer in `[1, stageCount - startStage]`.
- `createAirRun(seed, now = Date.now(), options = {})` accepts `{ startStage, routeLength }`.
- `createTrafficRun(seed, now = Date.now(), options = {})` accepts `{ startStage, routeLength, boardSize = 6 }`.
- `stage` remains a zero-based offset into `puzzleIds`; `puzzleIds` contains only the selected tier segment.

- [ ] **Step 1: Add failing selected-segment and bounds tests** in `server/staged-run.test.js`.

```js
test('stage-two route selection returns only the requested consecutive tiers', () => {
  const now = 1794430000000
  const full = createAirRun('selection-seed', now)
  const selected = createAirRun('selection-seed', now, { startStage: 1, routeLength: 2 })

  assert.deepEqual(selected.puzzleIds, full.puzzleIds.slice(1))
  assert.deepEqual(selected.puzzleIds.map((id) => airPuzzle(id).level), [1, 2])
  assert.equal(selected.startStage, 1)
  assert.equal(selected.routeLength, 2)
  assert.equal(selected.stage, 0)
  assert.throws(() => createAirRun('selection-seed', now, { startStage: 2, routeLength: 2 }), /route/i)
})
```

- [ ] **Step 2: Run the focused test and verify it fails for the missing behavior.**

Run: `node --test server/staged-run.test.js`
Expected: the new test fails because creation still produces all three tiers and has no route-option validation.

- [ ] **Step 3: Implement option normalization and route-relative progression.** Add the validated helper, select puzzle IDs for `startStage ... startStage + routeLength - 1`, and finish the shared route after `routeLength` stages rather than after hard-coded tier index 2. Keep the default selected IDs identical for a given seed. Version new saves while keeping replay of existing v1/v2 route saves unchanged. Update old test call sites that pass Traffic Jam's board size positionally to use `{ boardSize }`.

```js
export function normalizeRouteOptions({ startStage = 0, routeLength } = {}, stageCount = 3) {
  if (!Number.isInteger(startStage) || startStage < 0 || startStage >= stageCount)
    throw Error('Choose a valid starting stage.')
  const length = routeLength ?? stageCount - startStage
  if (!Number.isInteger(length) || length < 1 || length > stageCount - startStage)
    throw Error('Choose a route length that fits the remaining stages.')
  return { startStage, routeLength: length }
}
```

- [ ] **Step 4: Run shared and game-rule tests.**

Run: `node --test server/staged-run.test.js server/air-rules.test.js server/traffic-rules.test.js`
Expected: selected-tier, full-default route, seeded puzzle, legacy replay, board-size, and current movement tests pass.

- [ ] **Step 5: Add an endpoint test for a one-tier route** in `server/staged-run.test.js`: create `startStage: 2, routeLength: 1`, solve its single puzzle, and assert `splits.length === 1`, `finishedAt` is set, and another action is rejected. Run the same focused test command and confirm it passes.

## Task 2: Adapt Coin Maze to selected route lengths

**Files:**
- Modify: `shared/coin-rules.mjs`
- Test: `server/coin-rules.test.js`

**Interfaces:**
- `createCoinRun(seed, now = Date.now(), options = {})` accepts `{ startStage, routeLength }` and selects only those tier puzzles.
- New saves store route settings and a new version; v1 saves replay as the existing full route.

- [ ] **Step 1: Add failing tests** for a tier-2, length-2 route and a tier-3, length-1 route. Assert the selected puzzle levels are `[1, 2]` and `[2]`, respectively, and invalid `{ startStage: 2, routeLength: 2 }` is rejected.

```js
test('Coin Maze completes exactly the selected route segment and restores it', () => {
  let run = createCoinRun('coin-selection', start, { startStage: 1, routeLength: 2 })
  assert.deepEqual(run.puzzleIds.map((id) => coinPuzzle(id).level), [1, 2])
  run = finish(run, start)
  assert.equal(run.splits.length, 2)
  assert.notEqual(run.finishedAt, null)
  assert.deepEqual(restoreCoinRun(JSON.parse(JSON.stringify(run)), run.finishedAt + 100), run)
})
```

- [ ] **Step 2: Run `node --test server/coin-rules.test.js` and verify the new test fails because Coin Maze always creates/finishes three tiers.**
- [ ] **Step 3: Normalize route options through `normalizeRouteOptions`, generate the selected IDs, and replace the fixed `stage === 2` completion condition with `stage === routeLength - 1`. Keep chaser timing indexed by the original tier (`startStage + stage`), not by route position. Rebuild the initial board from the current selected puzzle on catch/reset.**
- [ ] **Step 4: Update `restoreCoinRun` to validate/replay new route settings and continue accepting v1 saves as start tier 0 / length 3. Keep pause intervals and timed pursuit replay unchanged.**
- [ ] **Step 5: Run `node --test server/coin-rules.test.js` and confirm both new route tests and all existing chase, pause, reset, and replay tests pass.**

## Task 3: Partition route-best totals without splitting puzzle-best records

**Files:**
- Modify: `client/src/games/best-times.js`
- Test: `client/src/games/best-times.test.js`

**Interfaces:**
- `routeRecordKey({ startStage, routeLength, boardSize })`; return `default` for tier 1 / length 3 (and board size 6 when provided), otherwise a stable key containing every applicable setting.
- Extend `readRouteBestTimes(gameId, legacyKey, routeKey = 'default')` and `useRouteBestTimes(gameId, run, legacyKey, routeKey = 'default')`.
- Store shared `levels` plus `routeTotals`; keep the old top-level `total` as the default-route compatibility value. `mergeRunRecords(records, run, routeKey)` returns the selected route total while preserving other totals.

- [ ] **Step 1: Add failing tests** proving different route keys do not overwrite each other's totals and puzzle-best times stay shared.

```js
test('custom route totals stay separate from the default while puzzle bests are shared', () => {
  const current = { levels: {}, total: 90000, defaultTotal: 90000, routeTotals: { default: 90000 } }
  const run = { puzzleIds: ['tier-two'], splits: [{ elapsed: 25000 }], startedAt: 0, finishedAt: 25000 }
  const next = mergeRunRecords(current, run, 'start-1-length-1')

  assert.equal(next.total, 25000)
  assert.equal(next.routeTotals.default, 90000)
  assert.equal(next.routeTotals['start-1-length-1'], 25000)
  assert.equal(next.levels['tier-two'], 25000)
})
```

- [ ] **Step 2: Run `node --test client/src/games/best-times.test.js` and verify the new test fails because route totals are currently a single value.**
- [ ] **Step 3: Implement config-aware reads/writes. Read legacy `saved.total` or the legacy scalar key only for `routeKey === 'default'`; never use a full-route legacy total for a custom route. Keep `levels[puzzleId]` global across route configurations. Persist `routeTotals` and retain the default total alias for existing data.**
- [ ] **Step 4: Add tests for `routeRecordKey` uniqueness across start tier, length, and Traffic Jam board size, and for legacy default-total fallback. Run `node --test client/src/games/best-times.test.js` and confirm all pass.**

## Task 4: Add server-authoritative route settings to multiplayer rooms

**Files:**
- Modify: `server/index.js`
- Modify: `server/games/staged-room.js`
- Modify: `server/games/air.js`
- Modify: `server/games/coin.js`
- Modify: `server/games/traffic.js`
- Test: `server/traffic.integration.test.js`
- Test: `server/coin.integration.test.js`
- Test: `server/air-rules.test.js`
- Test: `server/coin-rules.test.js`
- Test: `server/traffic-rules.test.js`

**Interfaces:**
- Each staged room exposes `routeOptions: { startStage, routeLength }`, initially `{ startStage: 0, routeLength: 3 }`.
- Existing game-specific lobby actions (`air-options`, `coin-options`, `traffic-options`) accept an optional complete `routeOptions` object. Clients send both fields together; the server validates it with `normalizeRouteOptions` and accepts changes only from the host while the room is in `lobby`.
- `traffic-options` continues to accept `boardSize` separately. `createRunOptions(room)` returns one object, e.g. `{ ...room.routeOptions, boardSize: room.trafficBoardSize }`.

- [ ] **Step 1: Add failing socket integration assertions** to `server/traffic.integration.test.js` for Air Hockey and Traffic Jam, and `server/coin.integration.test.js` for Coin Maze: a guest's settings action is rejected; the host can select tier 2 / length 2; invalid tier/length pairs are rejected; the lobby snapshot shows the chosen pair; and after start every competitive run or co-op team contains only tiers 2 and 3. For Traffic Jam, also assert board size 8 remains independent.

```js
const denied = await request(b, 'action', {
  type: 'air-options',
  routeOptions: { startStage: 1, routeLength: 2 },
})
assert.ok(denied.error)
await request(a, 'action', {
  type: 'air-options',
  routeOptions: { startStage: 1, routeLength: 2 },
})
assert.deepEqual(b.state.routeOptions, { startStage: 1, routeLength: 2 })
```

- [ ] **Step 2: Run the focused integration tests and verify they fail because the current lobby handlers ignore or reject route options.**

Run: `node --test server/traffic.integration.test.js server/coin.integration.test.js`

- [ ] **Step 3: Initialize `room.routeOptions`, include it in `snapshot`, extend game-specific host lobby handlers to validate the full option pair, and pass the result through `staged-room.js` into the three run constructors. Preserve mode settings and Traffic Jam board-size validation.**
- [ ] **Step 4: Run `node --test server/traffic.integration.test.js server/coin.integration.test.js server/air-rules.test.js server/coin-rules.test.js server/traffic-rules.test.js` and confirm host authorization, validation, route assignment, and existing room lifecycle tests pass.**

## Task 5: Add shared route setup to solo games

**Files:**
- Create: `client/src/games/route-setup.mjs`
- Test: `client/src/games/route-setup.test.js`
- Create: `client/src/games/RouteSetup.jsx`
- Create: `client/src/games/route-setup.css`
- Modify: `client/src/games/AirHockey.jsx`
- Modify: `client/src/games/CoinMaze.jsx`
- Modify: `client/src/games/TrafficJam.jsx`
- Modify: `client/src/games/TimedRoute.jsx`
- Modify: `client/src/games/air.css`
- Modify: `client/src/games/coin.css`
- Modify: `client/src/games/traffic.css`

**Interfaces:**
- `routeLengthOptions(startStage)` in `route-setup.mjs` returns only valid lengths; `updateRouteSettings(current, patch)` returns a normalized pair and clamps length when the start tier changes.
- `RouteSetup({ startStage, routeLength, onChange, disabled = false })` renders labeled numeric selects and calls `onChange({ startStage, routeLength })` with a valid complete pair.
- A stage change clamps the current route length to the remaining tiers. Initial setup defaults to `{ startStage: 0, routeLength: 3 }`.
- Solo start handlers call the run constructors with the selected options object. Traffic Jam passes `{ startStage, routeLength, boardSize }`.

- [ ] **Step 1: Write a failing pure-model test** in `client/src/games/route-setup.test.js` for valid route-length choices and clamping when the start tier changes.

```js
test('route setup exposes only remaining lengths and clamps after a later start tier', async () => {
  const setup = await import('./route-setup.mjs').catch(() => null)
  assert.ok(setup, 'route-setup.mjs should exist')
  assert.deepEqual(setup.routeLengthOptions(1), [1, 2])
  assert.deepEqual(
    setup.updateRouteSettings({ startStage: 0, routeLength: 3 }, { startStage: 1 }),
    { startStage: 1, routeLength: 2 },
  )
})
```

- [ ] **Step 2: Run `node --test client/src/games/route-setup.test.js` and confirm it fails with the intended missing-module assertion, not a test-loader error.**
- [ ] **Step 3: Implement `route-setup.mjs` using `normalizeRouteOptions` from `shared/staged-run.mjs`; make `routeLengthOptions` enumerate valid counts and `updateRouteSettings` clamp an existing length when only the start tier changes. Re-run the model test and confirm it passes.**
- [ ] **Step 4: Implement `RouteSetup` with labels “Start stage” and “Stages to play”, one-based visible stage values, options 1–3 for start stage, and only the model-provided route lengths.**
- [ ] **Step 5: Render the component in all three solo setup views. Show setup before a new route; preserve board-size selection on Traffic Jam. An active run keeps its settings frozen; the explicit abandon/change-route action opens setup without overwriting the saved run until the player starts the replacement.**
- [ ] **Step 6: Update shared and Coin Maze in-run progress to show both original tier and selected-route position, e.g. `Tier 2 / 3 · Route 1 / 2`; update stage headings, splits, and end-of-route text to use the selected route length.**
- [ ] **Step 7: Run focused tests: `node --test server/staged-run.test.js server/coin-rules.test.js client/src/games/route-setup.test.js client/src/games/best-times.test.js`. Then run `npm run build` and `npm run lint` to catch UI integration errors.**
- [ ] **Step 8: In the in-app Chromium browser at a 390px CSS viewport, verify each game's setup labels/options, route-length clamping, start-tier behavior, one-stage completion, and that abandoning setup/reloading does not silently replace the saved run.**

## Task 6: Add lobby controls and multiplayer progress labels

**Files:**
- Modify: `client/src/games/AirHockey.jsx`
- Modify: `client/src/games/CoinMaze.jsx`
- Modify: `client/src/games/TrafficJam.jsx`
- Modify: `client/src/games/TimedRoute.jsx`
- Modify: `client/src/games/air.css`
- Modify: `client/src/games/coin.css`
- Modify: `client/src/games/traffic.css`

**Interfaces:**
- Each lobby passes `room.routeOptions` to `RouteSetup`; host/connection state disables edits when the client is not the connected host.
- Each lobby's existing action handler emits its game-specific options event with `{ routeOptions: { startStage, routeLength } }`. Traffic Jam continues to send `boardSize` independently.

- [ ] **Step 1: Add the shared route controls to Air Hockey, Coin Maze, and Traffic Jam lobbies; retain existing race/co-op controls and Traffic Jam's board-size selector.**
- [ ] **Step 3: Add live status/standings that distinguish original tier from position within the selected route and finish only after the selected final tier.**
- [ ] **Step 4: Run the real-client integration tests** from Task 4 and verify selected route settings reach both participants and the correct final tier ends race/co-op matches. Then smoke-test race and co-op lobbies in the in-app Chromium browser at a 390px CSS viewport; confirm only the connected host can edit settings and Traffic Jam board size remains independent.

## Task 7: Full verification and project checkpoints

**Files:**
- Modify: `RESUME.md`
- Modify: `IMPLEMENTATION_PROGRESS.md`

**Interfaces:**
- No new runtime interfaces. Documentation must report only tested behavior and must list any remaining unverified gameplay or device checks.

- [ ] **Step 1: Run all automated checks.**

Run: `npm test`
Expected: all server rules and integration tests pass.

Run: `node --test client/src/games/best-times.test.js`
Expected: best-time migration and route-partition tests pass.

Run: `npm run lint`
Expected: project source, server, shared rules, functions, and wake-worker lint cleanly.

Run: `npm run build`
Expected: Vite production build succeeds; record any existing advisory without treating it as a gameplay result.

- [ ] **Step 2: Complete the browser gameplay matrix at a 390px CSS viewport.** Verify for each route game: default tier-1/full-length run; tier-2/length-2 run that displays tiers 2 and 3 and ends after tier 3; tier-3/length-1 run; refresh/resume; and abandoning to setup without replacing the save until a new route starts. For Traffic Jam, repeat route setup with 6×6 and 8×8 to verify board size is independent. In two browser clients, verify host route selection, guest read-only settings, and the same selected route in competitive and co-op modes. Confirm Minesweeper Easy/Medium, CAH, and Bandle are unchanged.

- [ ] **Step 3: Update `IMPLEMENTATION_PROGRESS.md` and `RESUME.md`.** Record the feature only after tests and manual checks pass; list exact commands, browser coverage, remaining physical-device/hosted gaps, and the next concrete project task. Do not alter Jellyfin media, deploy, or publish.

- [ ] **Step 4: Check the final diff and working tree** with `git --no-pager diff --check`, `git --no-pager diff --stat`, and `git --no-optional-locks status --short`. Confirm pre-existing changes and untracked OpenFront duplicate files are untouched. Do not commit or push unless explicitly requested.
