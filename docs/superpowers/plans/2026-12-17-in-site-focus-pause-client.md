# Client Focus-Pause and Local Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pause every in-site client-owned solo game on window blur or hidden-tab state and require an explicit Resume click before it continues.

**Architecture:** `App.jsx` determines whether the active route is an eligible solo game, then provides a shared focus-pause context and accessible resume gate. Each client-owned game suspends its own loops/audio and adjusts its time anchors on resume. Server-backed Bandle and CAH adapters are implemented in their own dependent plans.

**Tech Stack:** React 19, Vite, JavaScript ES modules, Node `node:test`, existing shared game-rule modules.

**Spec:** `docs/superpowers/specs/2026-12-17-in-site-focus-pause-design.md`

## Global Constraints

- Detect both `window.blur` and `document.visibilitychange` to hidden.
- The shared focus-paused state remains set when focus returns; a Resume action is required.
- Preserve manual pause state.
- Pause only in-site solo games or CAH sessions with exactly one human player; rooms with more human players continue normally.
- A Dark Room and OpenFront are out of scope.
- Do not run Safari checks.
- Do not rework game rules, scores, saved-run formats, or multiplayer fairness.
- Preserve unrelated worktree changes and media.

---

## File Map

- Create `client/src/club/game-focus-pause.mjs` for the pure focus-pause state machine and listener binding.
- Test it in `client/src/club/game-focus-pause.test.js`.
- Create `client/src/club/GameFocusPause.jsx` for the React context, adapter registration, and Resume gate.
- Create `client/src/club/game-focus-pause.css` for the accessible gate and paused-state styling.
- Modify `client/src/App.jsx` to determine eligibility, scope state to the active route/session, and wrap the existing shell.
- Modify solo-capable client game components and their existing shared rule modules to suspend active time without changing serialized run schemas.
- Keep Bandle server deadline changes in the Bandle plan and CAH bot-turn changes in the CAH plan.

## Task 1: Add and test the focus-pause state machine

**Files:**
- Create: `client/src/club/game-focus-pause.mjs`
- Test: `client/src/club/game-focus-pause.test.js`

**Interfaces:**
- `createFocusPauseState({ eligible, sessionKey, visible, focused, now })` returns `{ eligible, sessionKey, visible, focused, paused, pausedAt, error }`.
- `reduceFocusPause(state, action)` accepts `focus`, `visibility`, `session`, `resume-success`, and `resume-error` actions and returns the next state.
- `subscribeFocusPause({ windowTarget, documentTarget, dispatch })` subscribes to `blur`, `focus`, and `visibilitychange`, dispatches the matching actions, and returns a cleanup function.
- `invokeFocusPauseAdapter(adapter, event)` awaits the registered adapter with `{ type, durationMs, pausedAt }` and propagates its rejection to the provider.

- [ ] **Step 1: Write failing state-machine tests.** Cover: focus loss pauses an eligible session; hidden visibility pauses it; focus/visibility recovery does not clear the pause; an ineligible session never pauses; changing session resets the old gate but initializes paused if the new session is not focused; resume success clears only when visible and focused; resume errors keep the gate set.

```js
test('focus return does not clear a latched pause', () => {
  let state = createFocusPauseState({
    eligible: true, sessionKey: 'snake', visible: true, focused: true, now: 10,
  })
  state = reduceFocusPause(state, { type: 'focus', focused: false, now: 20 })
  state = reduceFocusPause(state, { type: 'focus', focused: true, now: 30 })
  assert.equal(state.paused, true)
  assert.equal(state.pausedAt, 20)
})
```

- [ ] **Step 2: Run the test and confirm it fails because the module/API is missing.**

Run: `node --test client/src/club/game-focus-pause.test.js`

Expected: FAIL with missing exports.

- [ ] **Step 3: Implement the reducer and event subscription.** Latch `pausedAt` only on the first eligible loss event, ignore duplicate blur/hidden events while already paused, and do not dispatch a resume transition from focus/visible events.

- [ ] **Step 4: Run the state-machine tests.**

Run: `node --test client/src/club/game-focus-pause.test.js`

Expected: PASS, including listener cleanup and no-pause behavior for an ineligible session.

## Task 2: Add the shared React gate and wire active-game eligibility

**Files:**
- Create: `client/src/club/GameFocusPause.jsx`
- Create: `client/src/club/game-focus-pause.css`
- Modify: `client/src/App.jsx`

**Interfaces:**
- `GameFocusPauseProvider({ eligible, sessionKey, children })` exposes context through `useGameFocusPause()`.
- `useGameFocusPause()` returns `{ paused, canResume, error, registerAdapter, requestResume }`.
- A registered adapter has signature `async ({ type, durationMs, pausedAt }) => void`, with `type` equal to `pause` or `resume`; registration returns an unregister callback.
- `requestResume()` awaits the active adapter before clearing pause. On rejection, it retains the gate and displays the error.

- [ ] **Step 1: Add pure helper tests.** Verify `invokeFocusPauseAdapter` awaits the adapter, passes the pause/resume event unchanged, and propagates rejection; verify `reduceFocusPause` keeps `paused` true after `resume-error`.
- [ ] **Step 2: Run the focused test and confirm the missing behavior fails.**

Run: `node --test client/src/club/game-focus-pause.test.js`

Expected: FAIL for adapter registration/resume cases.

- [ ] **Step 3: Implement the provider and accessible gate.** Show a `role="dialog"` gate with a named **Resume** button and any adapter error. Keep the app/game content inert while paused and apply `animation-play-state: paused !important` to app descendants. The gate must not call a game's manual pause toggle.
- [ ] **Step 4: In `App.jsx`, mark solo pages (`tile-solo`, `hunt-solo`, `coin-solo`, `air-solo`, `traffic-solo`, `songless`, `bandle`, `rhythm-plus`, `snake`, `mines`, and `puzzle`) eligible. Use the active page as the solo session key. Do not enable it for the hub or non-CAH rooms.**
- [ ] **Step 5: Render the provider around the existing `.app-shell`. For a CAH room, enable eligibility only outside the lobby when `room.players.filter((player) => !player.bot).length === 1`; use the room code as the session key.**
- [ ] **Step 6: Re-run focus-pause tests and run lint/build.**

Run: `node --test client/src/club/game-focus-pause.test.js`

Expected: PASS.

Run: `npm run lint`

Expected: PASS with no new diagnostics.

Run: `npm run build`

Expected: Vite build succeeds.

## Task 3: Freeze clocks in timed solo puzzle games

**Files:**
- Modify: `shared/word-hunt-rules.mjs`, `shared/tile-fit-rules.mjs`, `shared/staged-run.mjs`, `shared/coin-rules.mjs`
- Test: `server/word-hunt.test.js`, `server/tile-fit.test.js`, `server/staged-run.test.js`, `server/coin-rules.test.js`
- Modify: `client/src/games/WordHunt.jsx`, `client/src/games/TileFit.jsx`, `client/src/games/CoinMaze.jsx`, `client/src/games/AirHockey.jsx`, `client/src/games/TrafficJam.jsx`, `client/src/games/TimedRoute.jsx`

**Interfaces:**
- Add `shiftHuntRunForPause(run, durationMs)`, preserving the v1 saved shape while shifting `startedAt`, `deadline`, `endedAt` when present, and every history event's `at`.
- Add `shiftTileRunForPause(run, durationMs)`, preserving its current saved shape while shifting `startedAt`, `endedAt`, `last.at`, and every history event's `at`.
- Add `shiftStagedRunForPause(run, durationMs)`, preserving its current saved shape while shifting `startedAt`, `finishedAt`, and each log event's `at`; existing split elapsed values remain unchanged.
- Keep `resumeCoin(run, now)` as the coin-run resume interface; extend it so paused pursuit deadlines and `startedAt` exclude the pause while its event log remains restorable.

- [ ] **Step 1: Add failing rule tests.** For each helper, pause an active run for a known duration and assert the elapsed gameplay time is unchanged, active deadlines move by that duration, move/history ordering remains valid, and the shifted run can still be restored from its existing serialized format. For Coin Maze, verify chase events and the displayed total clock both exclude the pause.
- [ ] **Step 2: Run the targeted rule tests and confirm they fail.**

Run: `node --test server/word-hunt.test.js server/tile-fit.test.js server/staged-run.test.js server/coin-rules.test.js`

Expected: FAIL because the pause-shift helpers or full clock adjustment are absent.

- [ ] **Step 3: Implement the rule-level time shifting without adding a saved-run version or field.** Preserve already-recorded split durations and scoring.
- [ ] **Step 4: In `WordHunt` and `TileFit`, register pause adapters that suspend their clock/finish intervals immediately and shift active-run timestamps before Resume clears the shared gate. Persist the shifted active run.**
- [ ] **Step 5: In solo `TrafficJam` and `AirHockey`, shift the staged route on Resume. Keep `TimedRouteView`'s live server clock untouched for multiplayer rooms.**
- [ ] **Step 6: In `CoinSolo`, stop ticking on focus pause and call `resumeCoin` with the pause duration before resuming its 50 ms interval. Leave `CoinLive` server progression unchanged.**
- [ ] **Step 7: Update the Word Hunt, Timed Route, and Coin Maze hints that currently say time away continues; state that focus/hidden time is paused.**
- [ ] **Step 8: Re-run targeted rule tests and client focus-pause tests.**

Run: `node --test client/src/club/game-focus-pause.test.js server/word-hunt.test.js server/tile-fit.test.js server/staged-run.test.js server/coin-rules.test.js`

Expected: PASS; legacy v1/v2 restore tests remain green.

## Task 4: Freeze local game loops, clocks, and audio

**Files:**
- Modify: `client/src/games/SoloClassics.jsx`
- Modify: `client/src/games/Songless.jsx`
- Modify: `client/src/games/RhythmPlus.jsx`
- Test: `client/src/games/songless-scrub.test.mjs` and `client/src/club/game-focus-pause.test.js`

- [ ] **Step 1: Add failing tests for local suspension helpers.** Verify a Snake tick cannot advance while focus-paused, a Minesweeper elapsed clock excludes a pause, Songless autoplay is blocked while either hidden or unfocused, and Songless resume preserves the excerpt's play position.
- [ ] **Step 2: Run the focused tests and confirm the new cases fail.**

Run: `node --test client/src/club/game-focus-pause.test.js client/src/games/songless-scrub.test.mjs`

Expected: FAIL for the new pause/resume cases.

- [ ] **Step 3: Integrate `Snake` with the shared `paused` value without changing its manual `running` state. Gate its 130 ms interval and direction input while paused.**
- [ ] **Step 4: For `Minesweeper`, hold the shared pause duration and shift `game.start` on Resume; keep completed `elapsed` and best times unchanged.**
- [ ] **Step 5: Extend `useExcerptAudio` in Songless to suspend at the current Web Audio position, block hidden/unfocused autoplay transitions, and resume only from the explicit Resume gesture when playback was active before pause. Keep its existing stop/reveal behavior.**
- [ ] **Step 6: Replace Rhythm Plus's focus-loss call to the manual `pause()` function with shared suspension. Stop its frame loop and audio while focus-paused, clear held-key state, preserve the current phase/run, and restart from the explicit Resume click only if it was playing before focus loss.**
- [ ] **Step 7: Re-run the focused tests.**

Run: `node --test client/src/club/game-focus-pause.test.js client/src/games/songless-scrub.test.mjs`

Expected: PASS; manual pause remains distinct from focus pause.

## Task 5: Verify the client/local-game plan

**Files:**
- No new source files beyond Tasks 1–4.

- [ ] **Step 1: Run the focused shared-rule and client helper tests.**

Run: `node --test client/src/club/game-focus-pause.test.js client/src/games/songless-scrub.test.mjs server/word-hunt.test.js server/tile-fit.test.js server/staged-run.test.js server/coin-rules.test.js server/solo-rules.test.js`

Expected: PASS.

- [ ] **Step 2: Run the full server suite, lint, and client build.**

Run: `npm test`

Expected: Record exact pass/fail/skip counts and any environment-dependent fixture failures; do not call browser gameplay verified.

Run: `npm run lint`

Expected: PASS with no new diagnostics.

Run: `npm run build`

Expected: Vite build succeeds; record any existing warnings.

- [ ] **Step 3: Run `git diff --check`; update `RESUME.md` with exact verification and next actions. Do not change the game-completion matrix to imply behavioral QA. Do not run Safari checks.**
