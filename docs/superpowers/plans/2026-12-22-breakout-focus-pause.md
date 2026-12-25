# Breakout Solo Focus-Pause Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the missing shared focus-pause provider and connect it to active solo Breakout without changing room pause behavior.

**Architecture:** The app shell owns focus/visibility state and an accessible Resume gate. A registered game adapter decides whether a focus loss can pause; Breakout accepts only an active `playing` run, freezes its simulation and timed canvas clocks, and resumes only after an explicit visible/focused Resume action. Execute after the continuous-input plan because both modify `Breakout.jsx`; execute before the brick-effects plan for the same reason.

**Tech Stack:** React 19, JavaScript ES modules, Node `node:test`, existing Breakout rules.

**Spec:** `docs/superpowers/specs/2026-12-22-breakout-controls-powerups-design.md`

## Global Constraints

- Focus loss pauses only active solo Breakout; `ready`, manual `paused`, and `lost` states do not acquire a focus gate.
- Returning focus never resumes automatically. The shared gate must wait for an explicit Resume action.
- Never send focus-pause actions to Breakout rooms; clear local held keyboard state on blur.
- Freeze Breakout simulation and its timed canvas effects while paused.
- Do not run, request, or require Safari QA; do not push, merge, deploy, or change Jellyfin media.

---

## File Map

- Create `client/src/club/game-focus-pause.mjs` for pure state transitions and browser listener binding.
- Create `client/src/club/game-focus-pause.test.mjs` for state, event, cleanup, and route-reset tests.
- Create `client/src/club/GameFocusPause.jsx` for context, adapter registration, inert game content, and the accessible Resume gate.
- Create `client/src/club/game-focus-pause.css` for the gate and paused shell.
- Create `client/src/games/breakout-focus-adapter.mjs` and its test for active-run-only pause acceptance.
- Modify `client/src/App.jsx` to scope provider eligibility to solo Breakout.
- Modify `client/src/games/Breakout.jsx` to register the adapter and freeze visual clocks.

### Task 1: Test and implement shared focus state

**Files:**
- Create: `client/src/club/game-focus-pause.test.mjs`
- Create: `client/src/club/game-focus-pause.mjs`

**Interfaces:**
- `createFocusPauseState({ eligible, sessionKey, visible = true, focused = true, now = 0 })` returns `{ eligible, sessionKey, visible, focused, paused, pausedAt, error }`.
- `reduceFocusPause(state, action)` handles `focus`, `visibility`, `pause`, `resume-success`, `resume-error`, and `session`.
- `subscribeFocusPause({ windowTarget, documentTarget, dispatch })` listens to `blur`, `focus`, and `visibilitychange` and returns cleanup.
- `canResumeFocusPause(state)` is true only when the state is eligible, latched paused, visible, and focused.
- `invokeFocusPauseAdapter(adapter, type)` awaits `adapter.pause()` or `adapter.resume()` and propagates rejection.

- [ ] **Step 1: Write failing state tests.** Include active eligible pause latching on `pause`; blur/hidden update focus or visibility without resuming; focus/visible return leaves `paused` latched; ineligible state cannot pause; `resume-success` clears only when visible and focused; `resume-error` keeps the gate; and a new session clears the previous pause/error state without creating a pause before the new game is active.

```js
test('focus return leaves a latched pause until resume succeeds', () => {
  let state = createFocusPauseState({
    eligible: true, sessionKey: 'breakout-solo', visible: true, focused: true, now: 10,
  })
  state = reduceFocusPause(state, { type: 'pause', now: 20 })
  state = reduceFocusPause(state, { type: 'focus', focused: true })
  assert.equal(state.paused, true)
  state = reduceFocusPause(state, { type: 'resume-success' })
  assert.equal(state.paused, false)
})
```

- [ ] **Step 2: Run the tests and verify they fail because the module is absent.**

Run: `node --test client/src/club/game-focus-pause.test.mjs`

Expected: FAIL with missing exports.

- [ ] **Step 3: Implement the reducer, `canResumeFocusPause`, `invokeFocusPauseAdapter`, and listener subscription.** Ignore duplicate pause actions and never clear a latched pause on focus or visibility return. Await adapter calls and propagate rejection. Clean up all three event listeners and verify subscription cleanup can be called more than once.

- [ ] **Step 4: Add event-binding and cleanup tests, then run the suite.**

Run: `node --test client/src/club/game-focus-pause.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit the tested focus state.**

```bash
git add client/src/club/game-focus-pause.mjs client/src/club/game-focus-pause.test.mjs
git commit -m "feat: add focus-pause state machine"
```

### Task 2: Test active-only Breakout focus adapter

**Files:**
- Create: `client/src/games/breakout-focus-adapter.mjs`
- Create: `client/src/games/breakout-focus-adapter.test.mjs`

**Interfaces:**
- `createBreakoutFocusAdapter({ getGame, pause, resume })` returns `{ pause(), resume() }`.
- `pause()` returns `false` and calls no callback unless `getGame().status === 'playing'`; accepted pause is remembered so a later `resume()` invokes the matching resume callback once.
- `isBreakoutFocusPauseEligible(page, room)` returns true only for the solo Breakout route with no room.

- [ ] **Step 1: Write failing adapter tests.** Assert only `playing` accepts a pause; ready/manual-paused/lost reject it; duplicate pause/resume calls do not toggle twice; and `isBreakoutFocusPauseEligible('breakout-solo', null)` is true while `isBreakoutFocusPauseEligible('room', { type: 'breakout' })` is false.
- [ ] **Step 2: Run the adapter test and confirm the missing module failure.**

Run: `node --test client/src/games/breakout-focus-adapter.test.mjs`

Expected: FAIL with missing exports.

- [ ] **Step 3: Implement the adapter and route predicate.** Use an internal `focusPaused` flag; on an accepted pause call the supplied pause callback and return `true`; on non-active status return `false`; resume only after an accepted focus pause. Export `isBreakoutFocusPauseEligible(page, room)` that returns true only for solo Breakout with no room.
- [ ] **Step 4: Run both focused suites.**

Run: `node --test client/src/games/breakout-focus-adapter.test.mjs client/src/club/game-focus-pause.test.mjs`

Expected: PASS.

### Task 3: Add the shared provider and app eligibility

**Files:**
- Create: `client/src/club/GameFocusPause.jsx`
- Create: `client/src/club/game-focus-pause.css`
- Modify: `client/src/games/breakout-focus-adapter.mjs`
- Modify: `client/src/App.jsx`
- Modify: `client/src/club/game-focus-pause.test.mjs`

**Interfaces:**
- `GameFocusPauseProvider({ eligible, sessionKey, children })` exposes context through `useGameFocusPause()`.
- `useGameFocusPause()` returns `{ paused, canResume, error, registerAdapter, requestResume }`.
- `registerAdapter({ pause, resume })` returns an unregister function. A pause returning `false` does not show a gate; an accepted pause latches the state. Resume awaits the adapter and clears state only on success.

- [ ] **Step 1: Add failing provider coordination tests.** Test `isBreakoutFocusPauseEligible` for solo versus room routes; `invokeFocusPauseAdapter` awaiting and propagating rejection; adapter `false` leaving the state unpaused; accepted pause latching through focus return; Resume blocked until visible and focused; and resume rejection retaining the gate with an error.
- [ ] **Step 2: Run the focused tests and confirm provider/API cases fail.**

Run: `node --test client/src/club/game-focus-pause.test.mjs client/src/games/breakout-focus-adapter.test.mjs`

Expected: FAIL for the provider cases.

- [ ] **Step 3: Implement provider adapter handling.** Subscribe to browser events; on first focus loss call the registered adapter and latch only if it accepts; ignore duplicate blur/hidden events; keep focus state separate from the game's manual pause; on Resume await the adapter before dispatching success; on failure keep the gate and expose an accessible error.
- [ ] **Step 4: Implement the accessible gate.** Put app content in an inert, `aria-hidden` surface while paused. Render a named `role="dialog"` with a Resume button, disabled until `canResumeFocusPause(state)` is true. Restore focus to the previously active game element after successful Resume.
- [ ] **Step 5: Wire `App.jsx`.** Wrap the shell in the provider with `eligible={isBreakoutFocusPauseEligible(page, room)}` and a session key tied to the active page. Do not enable it for any room or other game route.
- [ ] **Step 6: Run the focused focus-pause tests and verify the client build.**

Run: `node --test client/src/club/game-focus-pause.test.mjs client/src/games/breakout-focus-adapter.test.mjs`

Expected: PASS.

Run: `npm run build`

Expected: Vite build succeeds.

### Task 4: Connect solo Breakout and freeze its clocks

**Files:**
- Modify: `client/src/games/Breakout.jsx`
- Modify: `client/src/games/breakout-focus-adapter.test.mjs`

**Interfaces:**
- `resume()` calls its callback only after an accepted focus pause and only while `getGame()` is `paused` with `resumeStatus === 'playing'`.

- [ ] **Step 1: Add a regression for stale resume state.** After an accepted focus pause, change the supplied game state to `paused` with `resumeStatus: 'ready'`; assert the adapter does not invoke its resume callback.
- [ ] **Step 2: Run the focused test and confirm the stale resume case fails.**

Run: `node --test client/src/games/breakout-focus-adapter.test.mjs`

Expected: FAIL until the adapter validates `resumeStatus`.

- [ ] **Step 3: Validate resume state in the adapter.** Require a remembered focus pause, `status === 'paused'`, and `resumeStatus === 'playing'` before calling resume; keep the remembered state if validation fails so it can be retried if appropriate.
- [ ] **Step 4: Register the adapter only for solo Breakout.** Keep current game and action callbacks in refs so paddle updates do not unregister/re-register the adapter. The pause callback sends the existing local pause transition; the resume callback toggles only a state whose `resumeStatus` is `playing`. Room Breakout returns no adapter.
- [ ] **Step 5: Freeze canvas animation clocks.** Stop scheduling draw frames while paused. Record pause time and shift wall-reveal and impact timestamps by the paused duration on resume so animations do not jump forward while paused.
- [ ] **Step 6: Run focused input/focus tests and inspect the lifecycle.**

Run: `node --test client/src/games/breakout-input.test.mjs client/src/club/game-focus-pause.test.mjs client/src/games/breakout-focus-adapter.test.mjs`

Expected: PASS.

Review: ready/lost/manual-pause states must not get an automatic gate; active solo pause must freeze `breakoutStep` and render clocks; Resume must be explicit; room gameplay must not get a focus pause; listeners, RAF callbacks, and adapter registration must clean up on unmount.

- [ ] **Step 7: Commit the integration.**

```bash
git add client/src/App.jsx client/src/club/GameFocusPause.jsx client/src/club/game-focus-pause.css client/src/club/game-focus-pause.mjs client/src/club/game-focus-pause.test.mjs client/src/games/Breakout.jsx client/src/games/breakout-focus-adapter.mjs client/src/games/breakout-focus-adapter.test.mjs
git commit -m "feat: pause solo Breakout on focus loss"
```

### Task 5: Verify the focus-pause plan

- [ ] **Step 1: Run all focused input and focus tests.**

Run: `node --test client/src/games/breakout-input.test.mjs client/src/club/game-focus-pause.test.mjs client/src/games/breakout-focus-adapter.test.mjs`

Expected: PASS.

- [ ] **Step 2: Run `npm test`, `npm run lint`, and `npm run build`.** Record the exact test result and existing warnings.
- [ ] **Step 3: Run `git diff --check` and review the full diff.** Do not claim browser gameplay or focus handling is verified by compilation alone; record remaining UI/gameplay gaps in `RESUME.md`.
