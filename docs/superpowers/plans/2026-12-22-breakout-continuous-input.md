# Breakout Continuous Input Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Breakout's arrow and A/D paddle controls move continuously while held and reliably release on every input lifecycle boundary.

**Architecture:** Keep the existing requestAnimationFrame pump and solo/room `onMove` path. Add a small client-side input controller that tracks physical key presses and integrates movement by elapsed frame time; keep all paddle clamping in board coordinates and let the server continue to own room state. Execute this plan before the focus-pause and brick-effects plans because all three modify `Breakout.jsx`.

**Tech Stack:** React 19, JavaScript ES modules, Node `node:test`, existing Breakout rules.

**Spec:** `docs/superpowers/specs/2026-12-22-breakout-controls-powerups-design.md`

## Global Constraints

- Preserve pointer movement, click/tap serving, launch, pause, and server-authoritative room state.
- Clear held directions on keyup, blur/hidden page, pause, game over, restart, disconnect/lock, and unmount.
- Do not run, request, or require Safari QA.
- Do not push, merge, deploy, or change Jellyfin media.

---

## File Map

- Create `client/src/games/breakout-input.mjs` for pure key tracking, frame-time movement, and browser lifecycle binding.
- Create `client/src/games/breakout-input.test.mjs` for deterministic input and listener-cleanup tests.
- Modify `client/src/games/Breakout.jsx` to consume the controller from its existing frame pump.

### Task 1: Test and implement the input controller

**Files:**
- Create: `client/src/games/breakout-input.test.mjs`
- Create: `client/src/games/breakout-input.mjs`

**Interfaces:**
- `createBreakoutInputController({ speed = 480, maxDeltaMs = 50 } = {})` returns `press(key)`, `release(key)`, `advance(center, timestamp, paddleWidth = 100)`, and `clear()`.
- Supported keys are `ArrowLeft`, `ArrowRight`, `a`, and `d`, case-insensitive. Opposite directions cancel. Aliases remain independently held until their own keyup.
- `subscribeBreakoutInputLifecycle(controller, { windowTarget, documentTarget })` handles keyup, blur, hidden visibility, and cleanup; it returns an idempotent unsubscriber.

- [ ] **Step 1: Add failing controller tests.** In `breakout-input.test.mjs`, test: a first frame establishes a timestamp; a held right key moves 12 board units over 25 ms at 480 units/second; two 12.5 ms frames equal one 25 ms frame; opposing keys cancel; releasing one alias preserves another held alias; a large frame is capped at 50 ms; left/right movement clamps at half the effective paddle width from each edge; and `clear()` removes held keys and resets the frame timestamp.

```js
test('advances a held paddle by elapsed frame time and clamps its center', () => {
  const input = createBreakoutInputController()
  input.press('ArrowRight')
  assert.equal(input.advance(360, 0), 360)
  assert.equal(input.advance(360, 25), 372)
  assert.equal(input.advance(600, 1000), 624)
})
```

- [ ] **Step 2: Run the focused test and verify the missing module fails.**

Run: `node --test client/src/games/breakout-input.test.mjs`

Expected: FAIL because `breakout-input.mjs` does not exist.

- [ ] **Step 3: Implement the controller.** Store raw normalized key aliases in a `Set`; compute direction from active aliases on every `advance`; cap elapsed time to `maxDeltaMs`; clamp to `[paddleWidth / 2, WIDTH - paddleWidth / 2]`; clear the timestamp as well as keys on `clear`.

- [ ] **Step 4: Add failing lifecycle tests.** Use small fake event targets with `addEventListener`, `removeEventListener`, and `dispatchEvent`; prove keyup releases movement, blur and hidden visibility clear it, a subsequent frame does not accumulate away-time, cleanup removes listeners, and cleanup is idempotent. Import `subscribeBreakoutInputLifecycle` before adding its implementation.

- [ ] **Step 5: Run the focused test and verify the lifecycle export is missing.**

Run: `node --test client/src/games/breakout-input.test.mjs`

Expected: FAIL because `subscribeBreakoutInputLifecycle` is not implemented.

- [ ] **Step 6: Implement lifecycle binding and run the test.** Bind `keyup`, `blur`, and `visibilitychange`; clear on hidden visibility; release only the exact key alias on keyup; remove listeners and clear state on cleanup.

Run: `node --test client/src/games/breakout-input.test.mjs`

Expected: PASS.

- [ ] **Step 7: Commit the tested controller.**

```bash
git add client/src/games/breakout-input.mjs client/src/games/breakout-input.test.mjs
git commit -m "feat: add continuous Breakout input controller"
```

### Task 2: Connect held input to the existing Breakout frame pump

**Files:**
- Modify: `client/src/games/Breakout.jsx`
- Test: `client/src/games/breakout-input.test.mjs`

**Interfaces:**
- `Board` owns one controller for its lifetime and uses `advance(paddleCenter.current, time, game.paddleWidth ?? 100)` in the existing requestAnimationFrame pump.
- Pointer movement clears keyboard ownership before applying its direct center; the RAF pump still sends `onMove` at the existing cadence so ball simulation continues when no direction key is held.

- [ ] **Step 1: Replace discrete keydown movement in `Breakout.jsx`.** Directional keydown calls `press` and prevents default without moving the paddle immediately. The board's existing frame pump applies `advance` and sends the new center. A window-level keyup listener releases keys even if the pointer leaves the canvas. Clear the controller synchronously on pause keys, pointer takeover, status changes out of `ready`/`playing`, lock/disconnect, restart generation changes, and unmount.

- [ ] **Step 2: Run focused tests and inspect the complete input lifecycle.**

Run: `node --test client/src/games/breakout-input.test.mjs`

Expected: PASS.

Review: verify no repeated keydown step remains; pointer and click/tap launch remain unchanged; paddle centers stay within bounds; an idle RAF still advances solo physics; room movement still sends only paddle positions through `breakout-input`; all listeners and animation frames are cancelled on unmount.

- [ ] **Step 3: Commit the integration.**

```bash
git add client/src/games/Breakout.jsx client/src/games/breakout-input.mjs client/src/games/breakout-input.test.mjs
git commit -m "feat: move Breakout paddle while keys are held"
```

### Task 3: Verify the continuous-input plan

- [ ] **Step 1: Run the focused controller tests.**

Run: `node --test client/src/games/breakout-input.test.mjs`

Expected: PASS.

- [ ] **Step 2: Run `npm run lint` and `npm run build`.**

Expected: no new lint diagnostics and a successful client build.

- [ ] **Step 3: Review `git diff --check` and the full plan diff.** Do not claim gameplay was verified by the build; record any untested gameplay in `RESUME.md` when this implementation stage is completed.
