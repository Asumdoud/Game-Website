# CAH Solo and Bot Focus-Pause Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop CAH server bot turns in a one-human game when its browser loses focus, and keep the game paused until that player explicitly resumes.

**Architecture:** Build on the shared `GameFocusPauseProvider` API from `2026-12-17-in-site-focus-pause-client.md`. The client registers an adapter for the active CAH session; the server authorizes pause/resume only when exactly one human player is present, suspends `cardsTick`, and restores the remaining bot delay on Resume.

**Tech Stack:** Express/Socket.IO, Node `node:test`, React 19, existing cards game rules and room views.

**Spec:** `docs/superpowers/specs/2026-12-17-in-site-focus-pause-design.md`

**Prerequisite:** Complete Tasks 1–2 of `2026-12-17-in-site-focus-pause-client.md` so the shared provider and registration API are available.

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

- Modify: `server/games/cards-game.js` to add authorized pause/resume actions and make `cardsTick` honor them.
- Test: `server/cards-rules.test.js` for eligibility, remaining bot delay, and phase behavior.
- Test: `server/cards.integration.test.js` for socket action and one-human-vs-bots behavior.
- Modify: `client/src/games/CardGame.jsx` to register the active room adapter.
- Modify: `client/src/App.jsx` only if needed to preserve the one-human eligibility/session key or provide server pause state to the shared gate.

## Task 1: Add failing CAH rule tests

**Interfaces:**
- `cardAction(room, player, { type: 'focus-pause' | 'focus-resume', roundId }, now)` is accepted only when `room.type === 'cards'`, a game is active, `player` is the only non-bot player, and `roundId` matches the current round.
- Store `focusPausedAt` and `botPauseRemainingMs` on the current game.
- Initialize both fields to `null` when each game state is created.
- `cardsTick(room, now)` returns `false` and makes no game changes while `focusPausedAt` is set.
- Resume sets `botDue = now + botPauseRemainingMs` and clears pause metadata.

- [ ] **Step 1: Add failing unit tests to `server/cards-rules.test.js`.** Create an active one-human-plus-two-bots room. Pause with 450 ms remaining, tick well beyond the original `botDue`, and assert no bot submission or winner selection occurs. Resume later and assert `cardsTick` is false one millisecond before the restored due time and true at the due time.
- [ ] **Step 2: Add rejection tests for a stale round ID and for a room with two human players.**
- [ ] **Step 3: Run the focused test and confirm it fails.**

Run: `node --test server/cards-rules.test.js`

Expected: FAIL because the new actions and `cardsTick` pause guard do not exist.

## Task 2: Implement server-authoritative CAH pause behavior

**Files:**
- Modify: `server/games/cards-game.js`
- Test: `server/cards-rules.test.js`

- [ ] **Step 1: Add `focus-pause` and `focus-resume` handling in `cardAction`.** Validate the active round and exactly-one-human condition before mutating game state. Do not permit a player in a multi-human game to pause everyone else.
- [ ] **Step 2: On first pause, store the current time and `Math.max(0, g.botDue - now)`; make duplicate pause idempotent.**
- [ ] **Step 3: Make `cardsTick` return before bot actions while paused. On Resume, restore the saved bot delay relative to `now`, clear pause fields, and make duplicate Resume idempotent.**

```js
if (g.focusPausedAt !== null) return false
```

- [ ] **Step 4: Keep phase transitions, player submissions, scores, and multiplayer bot behavior unchanged outside an eligible pause.**
- [ ] **Step 5: Re-run the focused rule tests.**

Run: `node --test server/cards-rules.test.js`

Expected: PASS, including existing Rando bot, practice, judging, and round-transition tests.

## Task 3: Wire the CAH client adapter and test the socket path

**Files:**
- Modify: `client/src/games/CardGame.jsx`
- Modify: `client/src/App.jsx` only if the provider's active room key or eligibility needs correction.
- Test: `server/cards.integration.test.js`

- [ ] **Step 1: In `CardGame`, register the current round's server adapter through `useGameFocusPause()`.** On pause/resume, send the matching `focus-pause`/`focus-resume` action and current `roundId`; propagate a server rejection so the shared gate stays paused.
- [ ] **Step 2: Verify the existing global gate blocks CAH controls while paused and that manual CAH state is not changed by focus loss.**
- [ ] **Step 3: Add an integration test that creates one human plus bots, pauses through the socket action, waits past the original bot due time, and confirms no bot action was broadcast until Resume.**
- [ ] **Step 4: Add an integration regression proving a multi-human room rejects the focus-pause action and continues its normal bot tick behavior.**
- [ ] **Step 5: Run the focused unit and integration tests.**

Run: `node --test server/cards-rules.test.js server/cards.integration.test.js`

Expected: PASS with bot pause/resume isolated to exactly-one-human rooms.

## Task 4: Verify and checkpoint CAH

- [ ] **Step 1: Run `npm test`, `npm run lint`, and `npm run build`; record exact outcomes and known environment-dependent failures.**
- [ ] **Step 2: Run `git diff --check` and update `RESUME.md` with the CAH pause state and next actions.**
- [ ] **Step 3: Do not run Safari checks or claim gameplay behavior was manually verified.**
