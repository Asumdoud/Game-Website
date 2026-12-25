# Breakout Brick Effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add deterministic special bricks, catchable effect drops, and the approved four balanced Breakout powerups/debuffs in solo and room play.

**Architecture:** `shared/breakout-rules.mjs` owns seeded special-brick selection, drop physics, effect activation/expiry, effective paddle bounds, and collisions. Room clients continue sending ordinary paddle/control input only; `server/games/breakout.js` supplies server-derived frame time and applies shared rules, while the canvas only renders authoritative room state. Execute this plan after continuous input and focus pause because all three modify `Breakout.jsx`.

**Tech Stack:** JavaScript ES modules, Node `node:test`, React 19 canvas rendering.

**Spec:** `docs/superpowers/specs/2026-12-22-breakout-controls-powerups-design.md`

## Global Constraints

- Exactly five of 50 bricks are special per wall; special effects are equally likely from the approved four-effect set.
- Active effects last 10 gameplay seconds for wide paddle and 8 gameplay seconds for narrow paddle, slow ball, and fast ball.
- One effect per category is active at a time; a new effect replaces its same-category effect and resets that timer.
- Solo and both room modes use shared rules; room outcomes and elapsed time are server-authoritative.
- Pause freezes active effect durations and drops; restart resets all effect state.
- Do not run, request, or require Safari QA; do not push, merge, deploy, or change Jellyfin media.

---

## File Map

- Modify `shared/breakout-rules.mjs` for deterministic special-brick metadata and all drop/effect/collision/time rules.
- Modify `server/breakout.test.js` for shared rule regressions.
- Modify `server/games/breakout.js` for server-timed room stepping and reset clocks.
- Modify `server/breakout.integration.test.js` for competitive/cooperative room authority.
- Modify `client/src/games/Breakout.jsx` to draw special bricks/drops/effective paddle width and announce active effects.
- Modify `client/src/games/breakout.css` only if effect status needs layout styling.
- Create `client/src/games/Breakout.test.mjs` for effect status rendering from authoritative room state.

### Task 1: Test deterministic special-brick and effect state creation

**Files:**
- Modify: `server/breakout.test.js`
- Modify: `shared/breakout-rules.mjs`

**Interfaces:**
- `makeBricks(seed = 'solo')` returns 50 bricks with exactly five carrying a deterministic `effectType` from `widen-paddle`, `narrow-paddle`, `slow-ball`, or `fast-ball`; non-special bricks have `effectType: null`.
- `createBreakout(seed)` includes `drops: []` and `effects: { paddle: null, ball: null }`.
- `getBreakoutPaddleWidth(state)` returns the base width (100) modified by the active paddle effect and kept within the board width.

- [ ] **Step 1: Write failing deterministic setup tests.** Assert repeated `makeBricks('seed-a')` calls produce deeply equal metadata, another seed can produce a different layout, each output has 50 bricks and exactly five effects, and every effect type is valid. Assert new games start with no drops/effects and a 100-unit paddle.

```js
test('special brick selection is deterministic and exactly ten percent', () => {
  const first = makeBricks('seed-a')
  assert.deepEqual(makeBricks('seed-a'), first)
  assert.equal(first.length, 50)
  assert.equal(first.filter((brick) => brick.effectType !== null).length, 5)
})
```

- [ ] **Step 2: Run the focused test and confirm the missing state fails.**

Run: `node --test server/breakout.test.js`

Expected: FAIL because the existing bricks do not contain deterministic effects.

- [ ] **Step 3: Implement seeded special-brick metadata.** Use a deterministic seed-derived PRNG/shuffle in the shared module; do not use `Math.random` so server and solo state agree for a seed. Keep brick positions and IDs unchanged. Derive each level's wall seed from the board seed and level number so the same seed/level is reproducible but different levels can use different special-brick layouts.
- [ ] **Step 4: Run `server/breakout.test.js` and verify the new tests pass.**

Run: `node --test server/breakout.test.js`

Expected: PASS.

### Task 2: Test and implement capsule/effect simulation

**Files:**
- Modify: `server/breakout.test.js`
- Modify: `shared/breakout-rules.mjs`

**Interfaces:**
- `breakoutStep(state, input = {}, dt = 1)` remains the only rules entry point; the room server passes its own bounded `dt`.
- A destroyed special brick creates a drop `{ id, effectType, x, y }`; drops fall vertically at 2.5 board units per simulation frame and are removed when caught or missed. A drop is caught when its 14-unit-tall capsule overlaps the paddle horizontally as its bottom reaches the paddle top.
- `effects.paddle` and `effects.ball` are either `null` or `{ type, remaining }`; durations are simulation frames (600 for wide, 480 for the other effects, at 60 frames/second).
- `getBreakoutPaddleWidth(state)` is used by input clamping, paddle collision, and rendering.

- [ ] **Step 1: Add failing rule tests.** Put a special brick at index 0 and move the ball through its bounds; assert it is destroyed and one matching capsule appears at its center. Repeat with an ordinary brick and assert no drop. Seed a playing state with a capsule centered over the paddle and assert it activates once; seed a capsule past `HEIGHT` and assert it expires. Also cover drop movement scaling with `dt`, the exact multipliers/durations, same-category replacement/reset, coexistence of paddle and ball categories, duration decrement only while `playing`, and exact state preservation while `paused`.
- [ ] **Step 2: Run the focused tests and confirm they fail.**

Run: `node --test server/breakout.test.js`

Expected: FAIL because drops/effects are not implemented.

- [ ] **Step 3: Implement the rules using current state fields.** Derive paddle width from base width and active paddle effect; clamp paddle left edge using the current width and center-based input; use that width for collision and bounce offset. Apply ball speed effect to movement distance, not stored base velocity, so expiry/replacement cannot compound velocity. Move drops at a fixed vertical rate, catch them by paddle overlap, and expire missed ones below `HEIGHT`.
- [ ] **Step 4: Decrement active effect durations only while simulation status is `playing`.** Let each effect apply through the elapsed step, then expire it when remaining time reaches zero. Ensure `dt` is finite and capped by the existing rule.
- [ ] **Step 5: Run shared rule tests and review reset behavior.**

Run: `node --test server/breakout.test.js`

Expected: PASS, including level reset, life loss, wall collision, brick collision, paddle bounds, and pause invariants.

### Task 3: Keep room time and effects server-authoritative

**Files:**
- Modify: `server/games/breakout.js`
- Modify: `server/breakout.test.js`
- Modify: `server/breakout.integration.test.js`

**Interfaces:**
- `breakoutAction(room, player, data, now = performance.now())` ignores client-supplied elapsed-time/effect outcome fields and derives `dt = clamp((now - lastStepAt) * 60 / 1000, 0, 2)` on the server.
- `room.game.lastStepAt` stores independent clocks for competitive player boards and one clock for the cooperative shared board.
- Pause/resume and restart rebase the relevant clock so paused time is not simulated.

- [ ] **Step 1: Write failing room tests with injected server times.** In co-op, send two inputs at the same `now` and prove the ball advances once, then advance `now` by about 16.67 ms and prove one more frame. In competitive mode, prove one player's clock does not advance the other player's board. Send forged `dt`, `effects`, and drop/catch fields and prove they do not alter authoritative state. Assert pause/resume and restart do not apply elapsed away-time.
- [ ] **Step 2: Run the room tests and confirm they fail against input-count stepping.**

Run: `node --test server/breakout.test.js server/breakout.integration.test.js`

Expected: FAIL because room actions currently use one fixed physics step per action.

- [ ] **Step 3: Add server-owned board clocks.** Initialize clocks in `startBreakout`, select the correct per-player/shared state in `breakoutAction`, compute clamped `dt` exclusively from the injected/server monotonic `now`, and call `breakoutStep` with that value. Rebase on transitions into/out of paused state and on restart; never read a `dt` value from `data`.
- [ ] **Step 4: Run focused server tests and confirm authority.**

Run: `node --test server/breakout.test.js server/breakout.integration.test.js`

Expected: PASS for single board progression, cooperative input, competitive isolation, and forged client fields.

- [ ] **Step 5: Commit the server-authoritative rules and room changes.**

```bash
git add shared/breakout-rules.mjs server/games/breakout.js server/breakout.test.js server/breakout.integration.test.js
git commit -m "feat: add authoritative Breakout brick effects"
```

### Task 4: Render effect state and verify client integration

**Files:**
- Modify: `client/src/games/Breakout.jsx`
- Modify: `client/src/games/breakout.css`
- Create: `client/src/games/Breakout.test.mjs`

- [ ] **Step 1: Add a failing rendering regression.** Follow `client/src/games/Fermi.test.js`: create a Vite SSR server, load `Breakout.jsx`, render a cooperative room snapshot with `{ effects: { paddle: { type: 'widen-paddle', remaining: 600 }, ball: null }, drops: [] }`, then assert the HTML contains the accessible “Wide paddle” status and “10 seconds remaining” text.

Run: `node --test client/src/games/Breakout.test.mjs`

Expected: FAIL because Breakout does not render effect status yet.

- [ ] **Step 2: Implement canvas rendering.** Mark special bricks visibly without changing their collision geometry; draw falling capsules; draw the paddle at `getBreakoutPaddleWidth(game)`; use the same effective half-width for pointer clamping, paddle-center synchronization, and serve/pause input defaults; render authoritative room state rather than locally simulating room drops/effects. Add concise accessible text for active effect names and durations.
- [ ] **Step 3: Run the client rendering regression.**

Run: `node --test client/src/games/Breakout.test.mjs`

Expected: PASS.

- [ ] **Step 4: Verify solo and room restarts clear all visible effect state.** Extend rule/integration tests to assert `drops` is empty, effects are null, and a new wall uses deterministic special-brick metadata.
- [ ] **Step 5: Run focused client and server tests.**

Run: `node --test server/breakout.test.js server/breakout.integration.test.js client/src/games/breakout-input.test.mjs client/src/club/game-focus-pause.test.mjs client/src/games/breakout-focus-adapter.test.mjs`

Expected: PASS.

- [ ] **Step 6: Commit the client rendering and regression.**

```bash
git add client/src/games/Breakout.jsx client/src/games/breakout.css client/src/games/Breakout.test.mjs
git commit -m "feat: render Breakout brick effects"
```

### Task 5: Verify the brick-effects plan

- [ ] **Step 1: Run the focused Breakout rule and room integration tests.**

Run: `node --test server/breakout.test.js server/breakout.integration.test.js`

Expected: PASS.

- [ ] **Step 2: Run the full required checks.**

Run: `npm test`

Run: `npm run lint`

Run: `npm run build`

Run: `git diff --check`

Expected: all succeed; record any baseline warnings/failures exactly.

- [ ] **Step 3: Review the complete diff for timing, collisions, bounds, authority, reset, and effect handling.** Record gameplay and physical/hosted verification that remains untested in `RESUME.md`; do not infer successful gameplay from passing tests/build.
