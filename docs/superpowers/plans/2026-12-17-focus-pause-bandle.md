# Bandle Solo Focus-Pause Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Freeze the Bandle solo round deadline and currently playing audio while focus-paused, then resume only after the player clicks Resume.

**Architecture:** Build on the shared `GameFocusPauseProvider` API from `2026-12-17-in-site-focus-pause-client.md`. The Bandle solo API stores remaining gameplay time on pause and restores the deadline only after Resume; the client pauses the audio engine and registers its server adapter with the shared gate.

**Tech Stack:** Express, Node `node:test`, React 19, existing BandleAudioEngine/Web Audio implementation.

**Spec:** `docs/superpowers/specs/2026-12-17-in-site-focus-pause-design.md`

**Prerequisite:** Complete Task 2 of `2026-12-17-in-site-focus-pause-client.md` so `useGameFocusPause()` and `registerAdapter()` are available.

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

- Modify: `server/games/bandle.js` to preserve and restore the remaining solo deadline.
- Test: `server/games/bandle-rules.test.js` for paused deadline behavior.
- Test: `server/bandle.integration.test.js` for the existing solo HTTP action route.
- Modify: `client/src/games/Bandle.jsx` to register pause/resume and suspend audio.
- Test: `server/bandle-audio.test.js` for focus-adapter behavior using the existing fake Web Audio context.

## Task 1: Specify paused Bandle solo deadline behavior in failing tests

**Interfaces:**
- Add exported pure server helpers `pauseBandleSolo(session, now)` and `resumeBandleSolo(session, now)` that mutate the supplied session and return it. Pause stores `Math.max(0, session.game.deadline - now)` as `session.remainingMs`; Resume sets `session.game.deadline = now + session.remainingMs` and clears pause metadata.
- `soloAction(session, { type: 'focus-pause' | 'focus-resume' }, now)` routes through those helpers.
- `soloView(session, now)` exposes whether the session is paused and reports remaining gameplay seconds without expiring a paused round.

- [ ] **Step 1: Add failing tests to `server/games/bandle-rules.test.js`.** Cover pausing with 7,000 ms remaining, crossing the original deadline while paused without ending the round, resuming at a later time with exactly 7,000 ms restored, and idempotent duplicate pause/resume requests.

```js
pauseBandleSolo(session, 10_000)
assert.equal(session.remainingMs, 7_000)
resumeBandleSolo(session, 90_000)
assert.equal(session.game.deadline, 97_000)
```
- [ ] **Step 2: Run the focused test and confirm the expected failure.**

Run: `node --test server/games/bandle-rules.test.js`

Expected: FAIL because solo pause operations are not implemented.

## Task 2: Implement server-side Bandle pause/resume

**Files:**
- Modify: `server/games/bandle.js`
- Test: `server/games/bandle-rules.test.js`

- [ ] **Step 1: Add the pause fields to a solo session and implement the two pure helpers.** Clamp remaining time at zero; keep the existing two-hour `expiresAt` cleanup cap unchanged.
- [ ] **Step 2: Handle focus pause/resume actions before the ordinary deadline-expiry check in `soloAction`.** A paused session must not transition to reveal when `now >= game.deadline`.
- [ ] **Step 3: Update `soloView` and the solo GET route to preserve paused state and avoid automatic expiry from the gameplay deadline while paused.**
- [ ] **Step 4: Re-run Bandle rule tests.**

Run: `node --test server/games/bandle-rules.test.js`

Expected: PASS for normal deadline expiry and new paused deadline cases.

- [ ] **Step 5: Add an integration test to `server/bandle.integration.test.js`.** Start a solo session, send the focus-pause operation through `/api/bandle/solo/:id/action`, GET the session and assert it remains paused. The deterministic rule test covers crossing the original deadline; the integration test then sends Resume and verifies the server reports an active round.
- [ ] **Step 6: Run the Bandle integration test.**

Run: `node --test server/bandle.integration.test.js`

Expected: PASS, or record the existing missing-private-media fixture skip/failure exactly without treating it as a pause regression.

## Task 3: Connect Bandle's client and audio engine to the shared gate

**Files:**
- Modify: `client/src/games/Bandle.jsx`
- Test: `server/bandle-audio.test.js`

- [ ] **Step 1: Add `createBandleFocusAudioAdapter(engine)` to `client/src/games/bandle-audio.js`.** The adapter captures `engine.playing` on focus pause, calls `engine.pause()`, and calls `engine.play()` on Resume only when playback was active before focus loss. Test both the playing and manually-paused cases in `server/bandle-audio.test.js`.
- [ ] **Step 2: Implement the BandleSolo server adapter.** Register it only while a solo session is active; on `pause`, post `{ type: 'focus-pause' }` to the existing action endpoint; on `resume`, post `{ type: 'focus-resume' }` and reject the adapter if the server rejects the request.
- [ ] **Step 3: Compose the server adapter with `createBandleFocusAudioAdapter`.** Pause the local engine immediately on focus loss. After server acknowledgement on the explicit Resume gesture, resume audio only if it was active before focus loss; a manually paused excerpt stays stopped.
- [ ] **Step 4: Ensure a failed server pause/resume keeps the shared gate active and surfaces the existing Bandle error path.**
- [ ] **Step 5: Run the focused client/helper and server tests.**

Run: `node --test server/games/bandle-rules.test.js server/bandle.integration.test.js server/bandle-audio.test.js`

Expected: PASS, with unavailable archive-backed media tests recorded as environment limitations rather than ignored.

## Task 4: Verify and checkpoint Bandle

- [ ] **Step 1: Run `npm test`, `npm run lint`, and `npm run build`; record exact outcomes and known environment-dependent failures.**
- [ ] **Step 2: Run `git diff --check` and update `RESUME.md` with the Bandle pause state and next actions.**
- [ ] **Step 3: Do not run Safari checks or claim gameplay/audio behavior was manually verified.**
