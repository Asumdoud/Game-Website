# Air Hockey Duel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a responsive solo Air Hockey Duel against a scripted bot, backed by a deterministic headless physics engine and a staged, testable controller.

**Architecture:** Shared `.mjs` modules own state, physics, velocity estimation, prediction, bot strategy, actuation, and benchmarking. A React/Canvas game view drives the same fixed-timestep engine for local play, while Node tests and the benchmark import it directly without rendering or browser globals.

**Tech Stack:** Existing React 19/Vite client, browser Canvas and Pointer Events, shared JavaScript ES modules, Node built-in `node:test`, existing oxlint/Vite scripts.

**Spec:** `docs/superpowers/specs/2026-12-20-air-hockey-duel-design.md`

## Global Constraints

- The fixed simulation step is 120 Hz; rendering interpolates snapshots and never owns physics.
- The match is local and solo, first to seven goals; do not add multiplayer, server simulation, or Socket.IO actions.
- Keep the existing Air Hockey sliding-puck puzzle and its multiplayer mode unchanged.
- The bot occupies the top half and top goal; the human occupies the bottom half; store orientation in configuration rather than embedding screen direction in the engine.
- Keep physics, controller, and benchmark modules free of React, DOM, Canvas, browser clocks, and network dependencies.
- Support linear drag and damped/contact spin, but do not add translational Magnus curvature.
- Use bounded speed and acceleration, radius-inset collision bounds, continuous/high-speed-safe puck contacts, and the hard self-goal detour guard from the spec.
- Preserve existing working-tree changes and unrelated untracked files. Do not commit, push, or discard files unless the owner asks.
- After each reviewed implementation task, read the worktree's current `RESUME.md` and add a concise checkpoint with exact completed work, test commands/results, and next task; preserve all existing text. The user's local checkout has an unrelated `RESUME.md` modification that is not part of this isolated worktree; do not overwrite it when transferring results.

---

## File Structure

- Create `shared/air-hockey-duel/config.mjs` for validated world, collision, game, estimator, controller, actuator, and prediction defaults.
- Create `shared/air-hockey-duel/state.mjs` for match creation, seeded serve/reset state, score transitions, and state validation.
- Create `shared/air-hockey-duel/physics.mjs` for one fixed 1/120-second deterministic tick, puck/mallet/wall collisions, mallet caps, goals, and score events.
- Create `shared/air-hockey-duel/controller.mjs` for a safe HOME-only baseline first, then the four-state bot and transition memory in Task 6.
- Create `shared/air-hockey-duel/smoother.mjs` for EMA/noisy-observation input and bounce-reset logic.
- Create `shared/air-hockey-duel/predictor.mjs` for analytical line and goal crossings, drag-compensated arrival, wall-bank counts, and incoming velocity.
- Create `shared/air-hockey-duel/actuator.mjs` for reachable-time estimation, capped target velocity, contact follow-through, and self-goal detour paths.
- Create `shared/air-hockey-duel/benchmark.mjs` for seeded shot drills, mirrored bot self-play, metric aggregation, and a CLI.
- Create focused `shared/air-hockey-duel/*.test.mjs` files alongside these modules; run them through the root `test:air-hockey-duel` script.
- Create `client/src/games/AirHockeyDuel.jsx` and `client/src/games/air-hockey-duel.css` for the React shell, Canvas rendering, input, fixed-step accumulator, controls, and accessible score/status.
- Modify `shared/catalog.mjs`, `client/src/App.jsx`, and `client/src/club/ClubIcon.jsx` to add the distinct `air-hockey-duel` solo entry and route without changing `air-hockey`.
- Modify root `package.json` only to add the focused Node test script; the existing `npm test` remains server-workspace tests.
- Create `docs/air-hockey-duel-benchmark.md` for benchmark invocation, metric definitions, known limitations, and the future PPO wrapper boundary.
- Update `RESUME.md` after each reviewed task. Update `README.md`, `docs/game-controls.md`, and `IMPLEMENTATION_PROGRESS.md` from implemented behavior and actual final check results.

## Task 1: Build the Deterministic Physics Core and Safe Baseline Bot

**Files:**
- Create: `shared/air-hockey-duel/config.mjs`
- Create: `shared/air-hockey-duel/state.mjs`
- Create: `shared/air-hockey-duel/physics.mjs`
- Create: `shared/air-hockey-duel/controller.mjs`
- Create: `shared/air-hockey-duel/physics.test.mjs`
- Create: `shared/air-hockey-duel/controller.test.mjs`
- Modify: `package.json`

**Interfaces:**
- `createDuelConfig(overrides = {}) -> config` deep-merges and validates defaults. Its exact shape is `fixedDt`, `table: {xMin, xMax, yMin, yMax, centerX, centerY, goalXMin, goalXMax, botHalf: {yMin, yMax}, playerHalf: {yMin, yMax}, puckCenterBounds: {xMin, xMax, yMin, yMax}}`, `puck: {radius, maxSpeed, drag, wallRestitution, spinDamping}`, `mallet: {radius, maxSpeed, maxAcceleration, safetyMargin}`, `match: {targetScore}`, plus `smoother`, `predictor`, and `controller` sections. Set `fixedDt` to `1 / 120` and `match.targetScore` to `7`.
- `createInitialState(config, seed = 1) -> state` returns `{tick, phase, score, puck, bot, player, serveDirection}` in `phase: 'ready'`. The puck exposes `{px, py, pvx, pvy, radius, spin}`; the bot exposes `{mx, my, mvx, mvy, radius}`; the player exposes `{hx, hy, hvx, hvy, radius}`.
- `startMatch(state)`, `pauseMatch(state)`, `resumeMatch(state)`, and `restartMatch(config, seed)` implement legal phase/reset transitions. `stepSimulation` does not advance a non-playing phase. A scored goal resets puck/mallet positions and launches a deterministic seeded serve while retaining score; reaching seven changes phase to `finished`.
- `createBotMemory(config) -> memory` initially returns `{strategy: 'HOME', stateTicks: 0}`; Task 3 adds the velocity/spin filter to this same memory.
- `chooseBotCommand(state, memory, config) -> {command: {vx, vy}, memory, diagnostics}` initially returns a safe capped HOME-guard velocity. Task 6 extends this same contract to the four states.
- `stepSimulation(state, {humanTarget, humanVelocityTarget, botCommand}, config) -> {state, events}` advances exactly one tick and emits goal/reset events. Browser input uses `humanTarget`; bot-vs-bot benchmarking uses `humanVelocityTarget`; physics caps both. It never reads wall-clock time.

- [ ] **Step 1: Write the failing deterministic physics tests**

Add tests for identical replay from the same seed/commands, mallet half-table clamps, acceleration/speed limits, wall bounce on the puck-center bounds, circle contact without overlap after resolution, goal-open versus closed-end behavior, score-to-seven completion, and center reset after a goal.

```js
function neutralCommands(config) {
  return {
    humanTarget: { x: config.table.centerX, y: config.table.playerHalf.yMax },
    botCommand: { vx: 0, vy: 0 },
  }
}

test('a puck crossing the top opening scores and resets', () => {
  const config = createDuelConfig({ puck: { drag: 0 } })
  const state = startMatch(createInitialState(config, 41))
  state.puck.px = (config.table.goalXMin + config.table.goalXMax) / 2
  state.puck.py = config.table.yMin + state.puck.radius + 0.1
  state.puck.pvy = -300
  const result = stepSimulation(state, neutralCommands(config), config)
  assert.equal(result.events[0].type, 'goal')
  assert.equal(result.events[0].scorer, 'player')
  assert.equal(result.state.score.player, 1)
  assert.equal(result.state.puck.py, config.table.centerY)
})
```

- [ ] **Step 2: Run the new tests and confirm they fail for missing engine exports**

Run: `node --test shared/air-hockey-duel/physics.test.mjs shared/air-hockey-duel/controller.test.mjs`
Expected: FAIL because the new modules and their exports do not exist yet.

- [ ] **Step 3: Implement validated config, match state, physics tick, and HOME baseline**

Use JSDoc typedefs for the state and command shapes. In `config.mjs`, define `DEFAULT_DUEL_CONFIG`, recursive `deepMerge`, `validateConfig`, and `derivePuckCenterBounds`; validate finite positive dimensions/radii and `0 <= restitution <= 1`, then derive puck-center bounds from table edges and puck radius. In `state.mjs`, define private `makeReadyState(config, serveDirection)` plus seeded serve and phase functions. In `physics.mjs`, keep `stepMallet`, `advancePuck`, `resolveCollisions`, and `scoreGoal` as private helpers. Let `stepMallet` accept a position-target or velocity-target command, apply configured bounds and caps, and return the next mallet state. Return a new state from each tick instead of mutating the input, implement radius-aware goal openings, and cap mallet acceleration and speed. In the baseline controller, add private `homeGuardPoint(puck, config)` to project the puck-to-own-goal-center bisector onto the crease; use the crease center for near-degenerate geometry. Keep the controller headless and return the contract above.

```js
export function createDuelConfig(overrides = {}) {
  const config = deepMerge(DEFAULT_DUEL_CONFIG, overrides)
  validateConfig(config)
  config.table.puckCenterBounds = derivePuckCenterBounds(config.table, config.puck.radius)
  return config
}
export function createInitialState(config, seed = 1) {
  const serveDirection = seed % 2 === 0 ? -1 : 1
  return makeReadyState(config, serveDirection)
}
export function stepSimulation(state, { humanTarget, humanVelocityTarget, botCommand }, config) {
  if (state.phase !== 'playing') return { state, events: [] }
  const humanCommand = humanVelocityTarget
    ? { velocity: humanVelocityTarget }
    : { target: humanTarget }
  const human = stepMallet(state.player, humanCommand, config.mallet, config.fixedDt)
  const bot = stepMallet(state.bot, botCommand, config.mallet, config.fixedDt)
  const puck = resolveCollisions(advancePuck(state.puck, config), human, bot, config)
  const { nextState, events } = scoreGoal({ ...state, player: human, bot, puck }, config)
  return { state: { ...nextState, tick: state.tick + 1 }, events }
}
export function chooseBotCommand(state, memory, config) {
  const target = homeGuardPoint(state.puck, config)
  const dx = target.x - state.bot.mx
  const dy = target.y - state.bot.my
  const distance = Math.hypot(dx, dy)
  const speed = Math.min(config.mallet.maxSpeed, distance / config.fixedDt)
  const command = distance > 0 ? { vx: dx / distance * speed, vy: dy / distance * speed } : { vx: 0, vy: 0 }
  return { command, memory, diagnostics: { strategy: 'HOME', reason: 'guard crease', target } }
}
```

- [ ] **Step 4: Add and run the focused root test script**

Add this root script without changing `test`:

```json
"test:air-hockey-duel": "node --test shared/air-hockey-duel/*.test.mjs"
```

Run: `npm run test:air-hockey-duel`
Expected: PASS for physics, deterministic reset/score, caps, and the baseline guard; the existing server test command remains untouched.

- [ ] **Step 5: Record the verified Task 1 checkpoint**

Read `RESUME.md` in this worktree and add one short Task 1 entry naming the engine/controller files, the exact focused test command and result, and Task 2 as next. Do not replace or reformat existing entries.

## Task 2: Add the Website Match Screen and Distinct Solo Entry

**Files:**
- Create: `client/src/games/AirHockeyDuel.jsx`
- Create: `client/src/games/air-hockey-duel.css`
- Create: `shared/air-hockey-duel/catalog.test.mjs`
- Modify: `RESUME.md`
- Modify: `shared/catalog.mjs`
- Modify: `client/src/App.jsx`
- Modify: `client/src/club/ClubIcon.jsx`

**Interfaces:**
- The component consumes `createDuelConfig`, `createInitialState`, `stepSimulation`, `createBotMemory`, and `chooseBotCommand` from the shared engine/controller.
- Each browser fixed step calls `chooseBotCommand(currentState, memory, config)` and then `stepSimulation(currentState, {humanTarget, botCommand: decision.command}, config)`; rendering consumes only returned state snapshots.
- The catalog ID and page route are exactly `air-hockey-duel`; the visible game name is `Air Hockey Duel`.

- [ ] **Step 1: Add a focused integration test for the catalog contract**

Add a Node test that imports `shared/catalog.mjs`, finds `air-hockey-duel` in `solo`, and asserts it is not in `multiplayer`, the old `air-solo` entry remains, and the new display name is `Air Hockey Duel`.

```js
const duel = solo.find((game) => game.id === 'air-hockey-duel')
assert.equal(duel.name, 'Air Hockey Duel')
assert.equal(multiplayer.some((game) => game.id === 'air-hockey-duel'), false)
assert.ok(solo.some((game) => game.id === 'air-solo'))
```

- [ ] **Step 2: Run the catalog test and confirm the new entry is absent**

Run: `node --test shared/air-hockey-duel/catalog.test.mjs`
Expected: FAIL because the separate catalog entry has not been added.

- [ ] **Step 3: Add the catalog card, page route, icon, and Canvas view**

Use a lazy import in `App.jsx`, add a new solo catalog object, add an explicit `ClubIcon` mapping using the existing circle-dot icon, and add an `air-hockey-duel` page branch without touching the existing Air Hockey imports/branch. In the component, keep simulation/memory/input/accumulator in refs; use `requestAnimationFrame` for fixed-step accumulation, cap catch-up ticks, resize for device-pixel ratio, and draw interpolated snapshots only. Define `drawInterpolated(context, previous, current, alpha, config)` as a render-only helper. Capture pointer/touch input on the board, clamp through physics, ignore keyboard shortcuts while text controls have focus, and show score, state, instructions and start/pause/restart controls in accessible DOM text.

```jsx
const decision = chooseBotCommand(simRef.current, botMemoryRef.current, config)
botMemoryRef.current = decision.memory
const result = stepSimulation(simRef.current, {
  humanTarget: inputRef.current,
  botCommand: decision.command,
}, config)
simRef.current = result.state
drawInterpolated(contextRef.current, previousRef.current, result.state,
  accumulator / config.fixedDt, config)
```

- [ ] **Step 4: Run integration checks and manually exercise the new route**

Run: `npm run test:air-hockey-duel`, `npm run lint`, and `npm run build`.
Expected: PASS, with no change to the existing puzzle or room route. Start the local app and check the distinct card, mouse/touch and keyboard movement, top/bottom mallet clamps, goals, first-to-seven finish, pause/resume, restart, resize and accessible score/status. Record any unverified physical-device behavior accurately.

- [ ] **Step 5: Record the verified Task 2 checkpoint**

Read `RESUME.md` and append the route/UI files, exact tests/build/lint results, desktop/touch checks actually completed, and Task 3 as next.

## Task 3: Implement EMA Smoothing and Immediate Wall-Bounce Reset

**Files:**
- Create: `shared/air-hockey-duel/smoother.mjs`
- Create: `shared/air-hockey-duel/smoother.test.mjs`
- Modify: `shared/air-hockey-duel/controller.mjs`

**Interfaces:**
- `createVelocityFilter({alpha, spinAlpha}) -> filter` stores velocity/spin estimates and previous normal signs; callers pass config values explicitly.
- `updateVelocityFilter(filter, observation, bounds, options) -> {filter, velocity: {vx, vy}, spin, bounce: {x, y}}` optionally accepts injected observation noise but never changes engine state.
- `createBotMemory(config)` owns the filter so controller restarts/reset behavior is deterministic.

- [ ] **Step 1: Write tests for EMA, noisy observations, side bounce and corner bounce**

Test EMA arithmetic for vx/vy/spin, deterministic seeded observation noise for velocity and spin, immediate x reflection near a side wall, immediate y reflection near an end wall, simultaneous corner reversal, and no stale pre-bounce sign in the next estimate.

```js
const first = updateVelocityFilter(createVelocityFilter({ alpha: 0.5, spinAlpha: 0.5 }),
  { px: 400, py: 200, pvx: 100, pvy: 0, spin: 8 }, bounds, { noisy: false })
const bounce = updateVelocityFilter(first.filter,
  { px: bounds.xMax - 0.5, py: 200, pvx: -100, pvy: 0 }, bounds,
  { noisy: false, bounceEpsilon: 1 })
assert.equal(bounce.bounce.x, true)
assert.equal(bounce.velocity.vx, -100)
assert.equal(first.spin, 4)
```

- [ ] **Step 2: Run smoother tests and confirm the exports are missing**

Run: `node --test shared/air-hockey-duel/smoother.test.mjs`
Expected: FAIL because the smoother module does not yet exist.

- [ ] **Step 3: Implement the EMA and bounce-specific reset**

Blend vx/vy with `alpha` and spin with `spinAlpha`. Define private `detectWallReversal(filter, observation, bounds, epsilon)` and `applyObservationNoise(observation, noiseSource)` helpers in `smoother.mjs`. When position is within epsilon of a radius-inset bound and the normal sign reverses, replace that velocity component with the observed post-bounce component immediately; apply both axes at corners and continue spin EMA without reversal. Keep noise deterministic by requiring the caller to inject a seeded noise source.

```js
export function updateVelocityFilter(filter, observation, bounds, options = {}) {
  const observed = applyObservationNoise(observation, options.noiseSource)
  const bounce = detectWallReversal(filter, observed, bounds, options.bounceEpsilon)
  const velocity = {
    vx: bounce.x ? observed.pvx : filter.velocity.vx + filter.alpha * (observed.pvx - filter.velocity.vx),
    vy: bounce.y ? observed.pvy : filter.velocity.vy + filter.alpha * (observed.pvy - filter.velocity.vy),
  }
  const spin = filter.spin + filter.spinAlpha * (observed.spin - filter.spin)
  const nextFilter = { ...filter, velocity, spin, previousNormalSigns: readNormalSigns(observed, bounds) }
  return { filter: nextFilter, velocity, spin, bounce }
}
```

- [ ] **Step 4: Run the complete focused suite**

Run: `npm run test:air-hockey-duel`
Expected: PASS for physics and all estimator tests; repeated deterministic noisy runs produce identical estimates.

- [ ] **Step 5: Record the verified Task 3 checkpoint**

Read `RESUME.md` and add the smoother/filter behavior, exact focused test result, and Task 4 as next.

## Task 4: Implement Analytical Multi-Bank Crossing Prediction

**Files:**
- Create: `shared/air-hockey-duel/predictor.mjs`
- Create: `shared/air-hockey-duel/predictor.test.mjs`

**Interfaces:**
- `predictLineCrossings(puck, line, config) -> {crossings, overflow}` returns time-ordered `{x, y, tHit, incomingVelocity: {vx, vy}, bounceCount}` entries for `{axis: 'x'|'y', value}` within the configured horizon and fixed event bound.
- `predictGoalArrivals(puck, config, side) -> {arrivals, overflow}` reuses the same crossing math and rejects wall/end-wall paths that cannot legally score.
- `dragTravelTime(distance, speed, drag) -> number | null` uses `-log(1 - drag * distance / speed) / drag` for proportional drag and the zero-drag limit `distance / speed`.

- [ ] **Step 1: Write analytic and reference-simulation tests**

Cover zero-drag direct crossings, one and several side banks, crossing coordinate, arrival time, incoming sign/normal restitution, proportional drag inverse, zero-speed/unreachable line, goal opening versus closed end wall, and event-bound overflow. Build a test-only high-resolution free-flight reference and compare position/time/velocity against analytic results over deterministic seeded scenarios.

```js
const config = createDuelConfig({ puck: { drag: 0, wallRestitution: 1 } })
const result = predictLineCrossings(
  { px: 120, py: 200, pvx: -240, pvy: 120, radius: 12 },
  { axis: 'y', value: 500 },
  config,
)
assert.equal(result.overflow, false)
assert.ok(Math.abs(result.crossings[0].tHit - 2.5) < 1e-9)
assert.ok(result.crossings[0].bounceCount >= 1)
assert.ok(Number.isFinite(result.crossings[0].incomingVelocity.vx))
```

- [ ] **Step 2: Run predictor tests and confirm they fail before implementation**

Run: `node --test shared/air-hockey-duel/predictor.test.mjs`
Expected: FAIL because the predictor exports do not exist yet.

- [ ] **Step 3: Implement closed-form free flight and bounded side-wall event mapping**

Use radius-inset bounds and mirror-unfolded coordinates for the elastic/no-drag baseline. Implement private `solveBoundedAnalyticCrossings(puck, line, config)` and `crossingAtSegmentDistance(...)` helpers. Use closed-form drag travel/time for every segment. Apply restitution to the incoming wall-normal component and compute each bank's event directly; derive and validate the fixed maximum event count from config speed/horizon/table bounds. Return `overflow: true` instead of doing frame stepping or exceeding the validated work bound. Keep spin out of translational prediction.

```js
export function predictLineCrossings(puck, line, config) {
  const crossings = solveBoundedAnalyticCrossings(puck, line, config)
  return { crossings, overflow: crossings === null }
}
```

- [ ] **Step 4: Run analytic-vs-reference tests and the full focused suite**

Run: `node --test shared/air-hockey-duel/predictor.test.mjs` and `npm run test:air-hockey-duel`.
Expected: PASS for all direct, drag, bank, incoming-velocity and bound cases; reported differences remain within the test's explicit floating-point tolerance.

- [ ] **Step 5: Record the verified Task 4 checkpoint**

Read `RESUME.md` and add predictor coverage, exact comparison command/result, and Task 5 as next.

## Task 5: Add Reachability, Capped Actuation, Follow-Through, and the Safety Detour

**Files:**
- Create: `shared/air-hockey-duel/actuator.mjs`
- Create: `shared/air-hockey-duel/actuator.test.mjs`

**Interfaces:**
- `timeToTarget(mallet, target, limits) -> seconds | Infinity` estimates reach time under current velocity, acceleration cap and maximum speed.
- `planSafeDetour(mallet, puck, contactPoint, config) -> {waypoints, safe}` routes around the puck's inflated clearance disc and stays inside bot bounds.
- `createContactTarget(puck, shotNormal, config) -> {x, y, followThrough: {vx, vy}}` places contact at the puck center minus the shot normal times combined radii/contact gap, and returns a nonzero shot-normal follow-through velocity.
- `targetVelocityForWaypoint(mallet, waypoint, limits, dt, followThrough = null) -> {vx, vy}` returns a velocity target respecting speed and per-tick acceleration caps; after reaching the contact neighborhood, it retains forward follow-through instead of braking to zero on the puck.

- [ ] **Step 1: Write reachability, cap, contact, and full-path safety tests**

Check zero-distance and finite-distance reach times, a target reachable exactly at the acceleration/speed transition, speed and acceleration caps from nonzero velocity, contact offset/follow-through direction, safe left/right detour choice, bot-bound rejection, and sampled swept mallet clearance at every segment. Include both puck-behind-mallet and normal approach states.

```js
const command = targetVelocityForWaypoint(mallet, waypoint, limits, config.fixedDt)
assert.ok(Math.hypot(command.vx, command.vy) <= limits.maxSpeed + 1e-9)
assert.ok(Math.hypot(command.vx - mallet.mvx, command.vy - mallet.mvy)
  <= limits.maxAcceleration * config.fixedDt + 1e-9)
```

- [ ] **Step 2: Run actuator tests and confirm they fail before implementation**

Run: `node --test shared/air-hockey-duel/actuator.test.mjs`
Expected: FAIL because the actuator exports do not exist yet.

- [ ] **Step 3: Implement acceleration-aware timing and safe route geometry**

Compute travel time from the distance component along the target direction using acceleration until max speed, then constant-speed travel; account for projected current velocity and braking when the waypoint is behind the mallet. Keep private `buildClockwiseAndCounterClockwiseRoutes`, `sweptPathHasClearance`, and `shortestRoute` helpers in `actuator.mjs`. For safety, inflate the puck by both radii plus margin, compute tangent points for both route directions, reject routes outside bot bounds, and select the shorter collision-free route. Return `safe: false` if neither route exists. The controller must then guard/retreat, not pursue the puck.

```js
export function planSafeDetour(mallet, puck, contactPoint, config) {
  const candidates = buildClockwiseAndCounterClockwiseRoutes(mallet, puck, contactPoint, config)
  const safeRoutes = candidates.filter((route) => sweptPathHasClearance(route, puck, config))
  return safeRoutes.length
    ? { waypoints: shortestRoute(safeRoutes), safe: true }
    : { waypoints: [], safe: false }
}
```

- [ ] **Step 4: Run actuator tests and all existing focused tests**

Run: `node --test shared/air-hockey-duel/actuator.test.mjs` and `npm run test:air-hockey-duel`.
Expected: PASS, including the complete sampled-path clearance invariant and caps when the mallet starts with nonzero velocity.

- [ ] **Step 5: Record the verified Task 5 checkpoint**

Read `RESUME.md` and record reachable-time/cap/contact/detour test results and Task 6 as next.

## Task 6: Upgrade the Controller to Four Hysteretic Strategy States

**Files:**
- Modify: `shared/air-hockey-duel/controller.mjs`
- Create: `shared/air-hockey-duel/controller.test.mjs` or extend its Task 1 tests

**Interfaces:**
- `createBotMemory(config) -> {strategy, stateTicks, smoother}` stores state-machine and velocity/spin filter memory.
- `chooseBotCommand(state, memory, config) -> {command, memory, diagnostics}` returns `{vx, vy}` plus diagnostics `{strategy, reason, target, tHit, tMallet}`.
- Private `selectHystereticStrategy(state, velocity, memory, config) -> {strategy, stateTicks}`, `commandForStrategy(strategy, state, velocity, spin, config) -> {target, followThrough, reason, tHit, tMallet}`, and `enforceOwnGoalDetour(state, decision, config) -> {target, followThrough, safe, reason}` define the transition/command/guard boundaries used inside `controller.mjs`.
- Strategy labels are exactly `HOME`, `INTERCEPT`, `CLEAR`, and `BANK_ATTACK`; the safety check is a hard command guard after state selection, not a fifth strategy.

- [ ] **Step 1: Add transition and target-selection tests before replacing the baseline**

Test each state entry, each hysteresis exit boundary, minimum hold/debounce, incoming fast-shot crossing selection, reachable intercept (`tMallet <= tHit`), unreachable defensive fallback, slow/stalled own-half clear, direct open-corner attack, human-covered corner choosing a bank, and moving-away HOME guard.

```js
const decision = chooseBotCommand(incomingState, memory, config)
assert.equal(decision.diagnostics.strategy, 'INTERCEPT')
assert.ok(decision.diagnostics.tMallet <= decision.diagnostics.tHit)
assert.ok(Number.isFinite(decision.command.vx) && Number.isFinite(decision.command.vy))
```

- [ ] **Step 2: Run controller tests and confirm the current HOME-only baseline fails**

Run: `node --test shared/air-hockey-duel/controller.test.mjs`
Expected: FAIL on the new INTERCEPT/CLEAR/BANK_ATTACK transition cases while the existing HOME baseline tests still pass.

- [ ] **Step 3: Implement state hysteresis and integrate predictor/actuator/safety**

Evaluate the previous state with separate enter/exit thresholds and a fixed `stateHoldTicks`. Priority is safety guard first, then reachable incoming INTERCEPT, slow own-half CLEAR, BANK_ATTACK when an offensive shot is available, and HOME otherwise. For HOME, project the line from puck center through own-goal center onto the configured crease line; if no stable intersection exists, guard the crease center. For INTERCEPT, query crossings before the crease and compare `timeToTarget` against each `tHit`; use the safest reachable candidate. For CLEAR and BANK_ATTACK, create an offset contact point behind the puck opposite the shot normal and carry a nonzero follow-through velocity along the shot normal. Apply `planSafeDetour` whenever the puck is behind the mallet toward the bot's own goal; while detouring, use the next safe waypoint and defer follow-through. If no safe route exists, return a capped retreat-to-HOME command. Include the chosen state and reason in diagnostics.

```js
export function chooseBotCommand(state, memory, config) {
  const estimate = updateVelocityFilter(memory.smoother, state.puck,
    config.table.puckCenterBounds, config.smoother)
  const transition = selectHystereticStrategy(state, estimate.velocity, memory, config)
  const decision = commandForStrategy(transition.strategy, state, estimate.velocity, estimate.spin, config)
  const safe = enforceOwnGoalDetour(state, decision, config)
  const command = targetVelocityForWaypoint(state.bot, safe.target, config.mallet,
    config.fixedDt, safe.followThrough)
  const nextMemory = { ...memory, strategy: transition.strategy,
    stateTicks: transition.stateTicks, smoother: estimate.filter }
  return { command, memory: nextMemory,
    diagnostics: { strategy: transition.strategy, reason: safe.reason,
      target: safe.target, tHit: decision.tHit, tMallet: decision.tMallet } }
}
```

- [ ] **Step 4: Run controller tests plus seeded safety and cap regressions**

Run: `node --test shared/air-hockey-duel/controller.test.mjs` and `npm run test:air-hockey-duel`.
Expected: PASS for the four state transitions, reachability, all motion caps, and seeded trajectories with no self-goal-clearance breach.

- [ ] **Step 5: Record the verified Task 6 checkpoint**

Read `RESUME.md` and record the four-state controller, safety invariant/cap tests, exact commands/results, and Task 7 as next.

## Task 7: Add Reproducible Headless Benchmarks and PPO Boundary Notes

**Files:**
- Create: `shared/air-hockey-duel/benchmark.mjs`
- Create: `shared/air-hockey-duel/benchmark.test.mjs`
- Create: `docs/air-hockey-duel-benchmark.md`

**Interfaces:**
- `runScriptedShotDrill({seed, trials, config}) -> result` returns trial counts, saves, goals, accuracy inputs, and self-goal count.
- `runSelfPlay({seed, pointsToWin, config}) -> result` runs mirrored bot configurations through the same `stepSimulation` and controller functions. A private `mirrorStateForBottomBot(state, config)` reflects y positions about `centerY`, swaps mallet roles and score perspective, and negates vertical velocities; reflect the returned command's y component back and pass it as `humanVelocityTarget`.
- `runBenchmark({seed = 1, trials = 200, config}) -> report` reports save rate, shot accuracy, self-goal count, total ticks and measured ticks/second.
- `summarizeBenchmark({incoming, saves, attempts, goals, ownGoals}) -> report` is exported for exact denominator tests and computes explicit counts/ratios; private `summarizeRuns({seed, drills, selfPlay, ticksPerSecond})` merges side-aware results, and `measureHeadlessRate(config, ticks) -> ticksPerSecond` times only an outside-the-tick benchmark loop.
- CLI: `node shared/air-hockey-duel/benchmark.mjs --seed 42 --trials 200` prints one JSON report and exits nonzero only for invalid arguments or an engine error.

- [ ] **Step 1: Write metric-denominator and seed-repeatability tests**

Use small deterministic fixtures with known blocked shots, scored attempts and self-goals to assert the exact numerators/denominators. Run the same seed twice and assert the same game metrics; do not assert wall-clock throughput.

```js
const report = summarizeBenchmark({ incoming: 4, saves: 3, attempts: 5, goals: 2, ownGoals: 1 })
assert.equal(report.saveRate, 3 / 4)
assert.equal(report.shotAccuracy, 2 / 5)
assert.equal(report.selfGoalCount, 1)
```

- [ ] **Step 2: Run benchmark tests and confirm the runner is absent**

Run: `node --test shared/air-hockey-duel/benchmark.test.mjs`
Expected: FAIL because the benchmark module and metric aggregator do not yet exist.

- [ ] **Step 3: Implement drill/self-play runner and write PPO notes**

Make scenario generation seed-driven, use the same controller and `stepSimulation` as the browser, and measure throughput outside the pure tick. Emit counts alongside ratios so denominators are auditable. The markdown notes must specify normalized state observations, bounded target-velocity actions, deterministic reset/seed, save/score rewards and strong own-goal/conceded-goal penalties; explicitly state that PPO training/runtime is not included.

```js
export function runBenchmark({ seed = 1, trials = 200, config = createDuelConfig() } = {}) {
  const drills = runScriptedShotDrill({ seed, trials, config })
  const selfPlay = runSelfPlay({ seed, pointsToWin: config.match.targetScore, config })
  const totalTicks = drills.ticks + selfPlay.ticks
  const ticksPerSecond = measureHeadlessRate(config, totalTicks)
  return summarizeRuns({ seed, drills, selfPlay, ticksPerSecond })
}
```

- [ ] **Step 4: Run focused benchmark tests and the CLI**

Run: `node --test shared/air-hockey-duel/benchmark.test.mjs` and `node shared/air-hockey-duel/benchmark.mjs --seed 42 --trials 200`.
Expected: PASS; CLI prints valid JSON containing trial counts, save rate, shot accuracy, self-goal count and throughput. Do not claim a quality threshold from the first baseline.

- [ ] **Step 5: Record the verified Task 7 checkpoint**

Read `RESUME.md` and record benchmark seed/command, metric output, test result, PPO-note path, and Task 8 as next.

## Task 8: Finish Project Documentation and Verify the Full Game

**Files:**
- Modify: `README.md`
- Modify: `docs/game-controls.md`
- Modify: `IMPLEMENTATION_PROGRESS.md`
- Modify: `RESUME.md`
- Modify: `docs/superpowers/specs/2026-12-20-air-hockey-duel-design.md`

**Interfaces:**
- Documentation must call the new game `Air Hockey Duel` and distinguish it from the existing Air Hockey sliding-puck maze.
- Progress entries record exact commands/results and distinguish automated success from tested gameplay.
- The design spec status becomes owner-approved and implemented only after all required checks finish.

- [ ] **Step 1: Update the game list and player controls from the implemented UI**

Add a separate Air Hockey Duel row to the README playable-games table, and document pointer/touch, keyboard, pause, restart and first-to-seven rules in `docs/game-controls.md`. Leave the existing Air Hockey puzzle description and room controls intact.

- [ ] **Step 2: Run all test, lint and build checks**

Run: `npm run test:air-hockey-duel`, `npm test`, `npm run lint`, and `npm run build`.
Expected: all commands PASS. Record any pre-existing/environment failure verbatim and distinguish it from the Air Hockey result; do not report a passing build as proof of gameplay.

- [ ] **Step 3: Verify desktop and touch-width match flow**

Start the existing local site using `npm run dev:server` and `npm run dev:client`. Play several complete first-to-seven matches at desktop and touch widths; check pointer capture, keyboard focus, goal/reset, score, pause/resume, restart, resize, hidden-tab resume, and that the existing maze still launches. Record the browser/device and any untested physical-device behavior.

- [ ] **Step 4: Update project status without overwriting existing work**

Read the current modified `RESUME.md` before editing it. Preserve its existing changes and add only the Air Hockey Duel status, completed checks, remaining gameplay gaps, and next action. Add an honest row/status to `IMPLEMENTATION_PROGRESS.md`. Update the spec status only after verification. Leave unrelated OpenFront, media, and untracked files untouched.

## Final Self-Review Checklist

- Physics and UI use the same fixed-step `stepSimulation`; headless tests import no UI modules.
- Filter tests cover noisy observations and side/corner bounce resets.
- Predictor tests cover direct/multiple banks, exact crossing/time/incoming velocity, drag, restitution, and a proven fixed event bound.
- Tests cover all four strategy states, hysteresis, reachable intercept, safe fallback, caps, follow-through and full-path no-self-goal clearance.
- Benchmarks expose reproducible denominators and self-play; PPO is documentation only.
- Integration preserves the existing Air Hockey puzzle and its room path; final docs do not imply physical-device verification unless it happened.
