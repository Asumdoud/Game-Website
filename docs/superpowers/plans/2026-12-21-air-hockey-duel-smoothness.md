# Air Hockey Duel Smoothness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce avoidable browser-loop work and establish measured frame-pacing evidence without changing Air Hockey Duel simulation semantics.

**Architecture:** Keep the 120 Hz shared physics and controller contracts intact. Add opt-in, bounded development telemetry to the React/Canvas loop, cache the static rink at backing resolution, and schedule idle rendering only on invalidation. Touch shared controller code only if the recorded profile crosses the explicit gate in Task 5.

**Tech Stack:** Existing React 19/Vite client, Canvas 2D, `requestAnimationFrame`, Node built-in `node:test`, Ardia Chromium CPU profiler, existing npm test/lint/build scripts.

**Spec:** `docs/superpowers/specs/2026-12-21-air-hockey-duel-smoothness-visual-polish-design.md`

## Global Constraints

- The browser loop uses a 120 Hz fixed simulation step, caps catch-up at eight steps, and caps a frame gap at 0.1 seconds.
- The controller uses one lazy production-physics puck forecast per decision and a total 240-step interception search budget.
- Keep deterministic candidate ordering, production physics, swept-contact checks, the analytical predictor, and the final actual-state own-goal guard unchanged.
- Cache and profiler work must not add recurring Canvas work or diagnostic allocations when profiling is disabled.
- Keep the simulation and controller free of React, DOM, Canvas, browser clocks, and network dependencies.
- Preserve all existing worktree changes and the separate sliding-key Air Hockey game. Do not stage, commit, push, merge, or deploy.

---

## File Structure

- Create `client/src/games/air-hockey-duel-profiler.mjs` for a bounded ring-buffer profiler with no browser globals.
- Create `client/src/games/air-hockey-duel-profiler.test.mjs` for deterministic percentile, wraparound, and frame-budget tests.
- Modify `client/src/games/AirHockeyDuel.jsx` to opt into profiling, cache static rink artwork, gate idle RAF work, and handle resize/DPR/visibility invalidation.
- Modify root `package.json` only to include the profiler Node test in `test:air-hockey-duel`.
- Modify `shared/air-hockey-duel/controller.mjs` and `controller.test.mjs` only if the Task 5 measurement gate is met.
- Update `docs/air-hockey-duel-benchmark.md`, `RESUME.md`, and the Air Hockey Duel row in `IMPLEMENTATION_PROGRESS.md` with actual results and remaining browser/device limits.

## Task 1: Add bounded opt-in frame profiling

**Files:**
- Create: `client/src/games/air-hockey-duel-profiler.mjs`
- Create: `client/src/games/air-hockey-duel-profiler.test.mjs`
- Modify: `client/src/games/AirHockeyDuel.jsx`
- Modify: `package.json`

**Interfaces:**
- `createDuelProfiler({capacity = 3600, budgetMs = 16.7} = {}) -> {recordFrame, snapshot}`.
- `recordFrame({frameIntervalMs, workMs, controllerMs, renderMs, fixedSteps, catchUpCapped})` stores one numeric sample in a fixed-capacity ring; it never logs or retains per-tick objects.
- `snapshot() -> {sampleCount, frameIntervalP50Ms, frameIntervalP95Ms, workP50Ms, workP95Ms, controllerP50Ms, controllerP95Ms, renderP95Ms, overBudgetFrames, controllerShareOfOverBudgetWork, catchUpCappedFrames, maxFixedSteps}` computes summary values only when requested. Percentiles use nearest-rank; controller share is the arithmetic mean of `controllerMs / workMs` over retained samples whose `workMs > budgetMs`, or `null` when none exist.

- [ ] **Step 1: Write profiler ring-buffer tests**

Add tests that record three samples into a capacity-three profiler, wrap the ring with a fourth sample, and assert the latest three are summarized. Also assert exact p50/p95, `overBudgetFrames`, `catchUpCappedFrames`, and `maxFixedSteps` for a small known sample set.

```js
const profiler = createDuelProfiler({ capacity: 3, budgetMs: 16.7 })
profiler.recordFrame({ frameIntervalMs: 16.6, workMs: 5, controllerMs: 1, renderMs: 2, fixedSteps: 2, catchUpCapped: false })
profiler.recordFrame({ frameIntervalMs: 16.7, workMs: 20, controllerMs: 8, renderMs: 2, fixedSteps: 8, catchUpCapped: true })
profiler.recordFrame({ frameIntervalMs: 16.5, workMs: 10, controllerMs: 3, renderMs: 2, fixedSteps: 4, catchUpCapped: false })
profiler.recordFrame({ frameIntervalMs: 20, workMs: 12, controllerMs: 4, renderMs: 2, fixedSteps: 3, catchUpCapped: false })
assert.equal(profiler.snapshot().sampleCount, 3)
assert.equal(profiler.snapshot().frameIntervalP50Ms, 16.7)
assert.equal(profiler.snapshot().frameIntervalP95Ms, 20)
assert.equal(profiler.snapshot().workP50Ms, 12)
assert.equal(profiler.snapshot().workP95Ms, 20)
assert.equal(profiler.snapshot().overBudgetFrames, 1)
assert.equal(profiler.snapshot().controllerShareOfOverBudgetWork, 0.4)
assert.equal(profiler.snapshot().maxFixedSteps, 8)
```

- [ ] **Step 2: Run the profiler test and confirm the export is missing**

Run: `node --test client/src/games/air-hockey-duel-profiler.test.mjs`
Expected: FAIL because `air-hockey-duel-profiler.mjs` has not been created.

- [ ] **Step 3: Implement the fixed-capacity profiler**

Store each metric in fixed-size typed arrays and overwrite the oldest slot after capacity is reached. Validate constructor options as positive finite/safe values and sample fields as finite nonnegative numbers. Compute nearest-rank percentiles from a temporary sorted copy only inside `snapshot()`. Export only `createDuelProfiler`.

```js
export function createDuelProfiler({ capacity = 3600, budgetMs = 16.7 } = {}) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError('capacity must be positive')
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) throw new RangeError('budgetMs must be positive')
  const work = new Float64Array(capacity)
  const frameInterval = new Float64Array(capacity)
  const controller = new Float64Array(capacity)
  const render = new Float64Array(capacity)
  const steps = new Uint8Array(capacity)
  const capped = new Uint8Array(capacity)
  let cursor = 0
  let count = 0
  // recordFrame writes one sample; snapshot sorts copies and returns the declared summary shape.
}
```

- [ ] **Step 4: Run profiler tests and add them to the focused Duel script**

Run: `node --test client/src/games/air-hockey-duel-profiler.test.mjs`
Expected: PASS for wraparound, percentiles, counts, and invalid inputs.

Change only the existing `test:air-hockey-duel` script from `node --test shared/air-hockey-duel/*.test.mjs` to `node --test shared/air-hockey-duel/*.test.mjs client/src/games/air-hockey-duel-profiler.test.mjs`. Run `npm run test:air-hockey-duel` and expect all current Duel tests plus the new profiler tests to pass.

- [ ] **Step 5: Wire sampling behind a development-only query flag**

In `AirHockeyDuel.jsx`, instantiate the profiler only when `import.meta.env.DEV` is true and `new URLSearchParams(window.location.search).get('duelPerf') === '1'`. Around each controller call, accumulate `performance.now()` duration only when the profiler exists. Measure the RAF timestamp interval (0 for the first sample after start/reset), render duration, total callback work, fixed steps, and whether the catch-up cap was hit. Record exactly once per RAF callback, including one-shot idle invalidations.

Expose `window.__AIR_HOCKEY_DUEL_PERF__ = () => profiler.snapshot()` only while opted in; delete that same property during effect cleanup. Do not log per frame, add a production setting, or write samples to storage. Verify the profiler is absent on a normal page load and that its sample count remains bounded on an opted-in load.

## Task 2: Capture and record the unoptimized browser baseline

**Files:**
- Modify: `docs/air-hockey-duel-benchmark.md`
- Test: Ardia Chromium temporary-tab gameplay/profile check
- Scratch output: `$TMPDIR/air-hockey-duel-before.json` (do not add to Git)

**Interfaces:**
- Use the existing `air-hockey-duel` solo catalog entry and its visible source-defined route. Do not invent a URL if the entry cannot be reached; record that discovery blocker for the separate visual-polish plan.
- Read in-page aggregate measurements through `window.__AIR_HOCKEY_DUEL_PERF__()` while the temporary tab is open.

- [ ] **Step 1: Start the local client and open only a temporary preview tab**

Run: `npm run dev:client` with `run_in_background: true` in the worktree. Open a temporary Ardia tab at `http://127.0.0.1:5173/` and navigate using the visible Air Hockey Duel entry. Do not disturb or close the user's active tab.

- [ ] **Step 2: Profile the current implementation for 60 seconds**

Open the game with `?duelPerf=1`, choose Unbeatable before starting, and run ordinary play plus several hard incoming-shot sequences for at least 60 seconds. In the same temporary tab run `ardia browse profiler start`, then run `ardia browse profiler stop "$RAYCAST_THREAD_TMPDIR/air-hockey-duel-before.json"`. Read the in-page profiler snapshot and record the Ardia CPU profile's top hot functions. If the Duel route or profiler hook is absent, stop and report that blocker rather than guessing a route or fabricating numbers.

- [ ] **Step 3: Record the baseline with its setup**

Add the browser, OS/display refresh rate, viewport, difficulty, sample count, frame-interval p50/p95, callback-work p50/p95, controller p50/p95, render p95, over-budget callback count, mean controller share of over-budget callback work, capped catch-up count, and profiler trace path (temporary only) to a new “Browser frame-pacing diagnostic” subsection in `docs/air-hockey-duel-benchmark.md`. State that this is a local browser measurement, not a cross-device guarantee.

## Task 3: Cache the static rink at backing resolution

**Files:**
- Modify: `client/src/games/AirHockeyDuel.jsx`

**Interfaces:**
- Keep `drawInterpolated(context, previous, current, alpha, config)` as the dynamic draw entry point.
- Add a private `ensureRinkCache(canvas, config)` helper that returns a detached canvas whose backing dimensions match the visible canvas.

- [ ] **Step 1: Implement static artwork rendering into a detached canvas**

Extract the background fill, rink gradient, border, center markings, and goal-mouth geometry from `drawInterpolated` into `drawStaticRink(cacheContext, config)`. `ensureRinkCache` creates `document.createElement('canvas')`, sets `width` and `height` to the visible canvas backing dimensions, applies the same world-to-backing transform as the visible context, and redraws only when the cache dimensions or table geometry change.

```js
function drawStaticRink(context, config) {
  const { table } = config
  const width = table.xMax - table.xMin
  const height = table.yMax - table.yMin
  context.fillStyle = '#081722'
  context.fillRect(table.xMin, table.yMin, width, height)
  // Draw the existing gradient, border, center markings, and goal mouths here once per cache build.
}
```

- [ ] **Step 2: Blit the rink cache before dynamic entities**

At the start of `drawInterpolated`, reset the visible context to identity, clear the backing canvas, and `drawImage(rinkCache, 0, 0)`. Restore the world-to-backing transform, then draw only interpolated mallets, puck, and any dynamic cue. Remove gradient construction and static rink strokes from the per-frame path.

```js
context.setTransform(1, 0, 0, 1, 0, 0)
context.clearRect(0, 0, canvas.width, canvas.height)
context.drawImage(rinkCache, 0, 0)
context.setTransform(scaleX, 0, 0, scaleY, -table.xMin * scaleX, -table.yMin * scaleY)
drawMallet(context, botX, botY, mallet.radius, botColor, botHighlight)
drawMallet(context, playerX, playerY, mallet.radius, playerColor, playerHighlight)
drawPuck(context, puckX, puckY, puck.radius)
```

- [ ] **Step 3: Check cache alignment in Ardia at two DPR settings**

Use the temporary preview tab at device scale 1 and 2. Compare visible table bounds, goals, center circle, mallet centers, and puck centers before and after resizing. Expected: no clipping, blur beyond normal browser scaling, or world-coordinate shift; static artwork rebuilds once per backing-size change.

## Task 4: Gate idle RAF work and handle resize/visibility invalidation

**Files:**
- Modify: `client/src/games/AirHockeyDuel.jsx`

- [ ] **Step 1: Keep continuous scheduling only while phase is playing**

Keep fixed simulation steps and interpolation inside the existing RAF callback. Schedule the next RAF only when `viewRef.current.phase === 'playing'`. When ready, paused, or finished, render once and set the RAF handle to null. Add a single invalidation function used by phase/score changes, resize, and DPR changes so an idle screen always receives its final draw.

```js
function requestDuelRender() {
  if (rafRef.current !== null) return
  rafRef.current = requestAnimationFrame((timestamp) => {
    rafRef.current = null
    drawCurrentState(timestamp)
    if (viewRef.current.phase === 'playing') startDuelLoop()
  })
}
```

- [ ] **Step 2: Rebuild backing dimensions and cache on resize or DPR change**

Retain `ResizeObserver` and window resize support. Recompute backing width/height from the current CSS rectangle and `window.devicePixelRatio`; rebuild the rink cache only when those values change. Add a one-shot `matchMedia('(resolution: <current DPR>dppx)')` change listener that re-arms itself after each DPR change. On visibility restoration, compare DPR, resize if needed, clear the accumulator, reset both simulation and profiler interval timestamps, request one draw, then resume the continuous loop only if phase is playing.

- [ ] **Step 3: Verify state transitions and hidden-tab recovery**

In Ardia, exercise ready → start → pause → resume → restart → finished, resizing during ready and paused states, then hide and restore the temporary tab during play. Expected: one redraw for idle state changes, no repeated RAF while idle, no hidden simulation time, no catch-up burst beyond the existing cap, and a visible puck/mallet immediately after resume.

## Task 5: Tune controller work only when the measured gate is met

**Files:**
- Modify only if gated: `shared/air-hockey-duel/controller.mjs`
- Test only if gated: `shared/air-hockey-duel/controller.test.mjs`
- Modify: `docs/air-hockey-duel-benchmark.md`

**Interfaces:**
- `chooseBotCommand(state, memory, config, difficulty?)` and its command, memory, and diagnostics shape remain unchanged.
- Existing `reachableInterceptCandidate`, `canReachIntercept`, forecast segments, candidate order, and 240-step budget remain the comparison contract.

- [ ] **Step 1: Apply the explicit controller-work gate**

Only tune shared controller code if measured controller p95 per RAF exceeds 2 ms, or `controllerShareOfOverBudgetWork` is at least 0.25 with one or more over-budget samples. The share is the mean fraction of callback work spent in controller decisions for retained callbacks whose total work exceeds the frame budget. If neither condition holds, make no controller edits and record that the controller was not the measured limiting path.

- [ ] **Step 2: Add a regression before any gated optimization**

For a qualifying hot path, extend `controller.test.mjs` with deterministic fixtures for reachable direct interception, side-wall bank interception, unreachable crossing, and own-goal guard override. Record the current expected candidate/strategy/command values before changing implementation.

```js
const decision = chooseBotCommand(state, createBotMemory(config), config, profile)
assert.equal(decision.diagnostics.strategy, expected.strategy)
assert.equal(decision.diagnostics.reason, expected.reason)
assert.deepEqual(decision.command, expected.command)
```

- [ ] **Step 3: Optimize only repeated candidate-independent calculations**

Prefer hoisting fixed configuration/geometry calculations and rejecting candidates before entering their rollout when the existing reach-time bound proves they cannot succeed. Do not alter predicted puck segments, candidate order, swept-contact fraction, step accounting, or safety guard. Do not introduce mutable global caches or cross-tick memoization.

- [ ] **Step 4: Verify semantic equivalence and record the gate outcome**

Run `npm run test:air-hockey-duel`. If controller code changed, rerun the 1,500-trial matrix for seeds 71, 202, and 2401 across all five profiles and compare all aggregate counts with `docs/air-hockey-duel-benchmark.md`. Re-profile the same browser run and record before/after p50/p95 results. Expected: focused tests pass and seeded counts are unchanged; otherwise revert only the gated optimization and retain the verified cache/scheduling work.

## Task 6: Final validation and checkpoint

**Files:**
- Modify: `docs/air-hockey-duel-benchmark.md`
- Modify: `RESUME.md`
- Modify: `IMPLEMENTATION_PROGRESS.md`

- [ ] **Step 1: Run all project checks**

Run: `npm run test:air-hockey-duel`, `npm test`, `npm run lint`, `npm run build`, and `git diff --check`.
Expected: Duel tests, full tests, lint, build, and whitespace checks pass. Record any unrelated full-suite integration flake and retry result separately. Do not claim browser smoothness from Node tests or build output.

- [ ] **Step 2: Re-profile the same browser scenario and viewport**

Repeat the exact Task 2 60-second scenario and compare p50/p95, over-budget frames, controller/render shares, catch-up counts, and the recorded CPU hot stacks. Expected: no frame-pacing regression and less repeated static-rink work. Report the actual values, including any remaining callbacks over 16.7 ms.

- [ ] **Step 3: Update the checkpoint without removing prior history**

Append the exact commands/results, measured browser setup and before/after timings, any controller gate decision, remaining physical-device/accessibility gaps, and next action to `RESUME.md`, `docs/air-hockey-duel-benchmark.md`, and the Duel progress row. Preserve unrelated checkpoint text and leave Git uncommitted.
