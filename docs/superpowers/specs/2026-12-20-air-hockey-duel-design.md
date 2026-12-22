# Air Hockey Duel Design

**Status:** Owner-approved; implementation present, but Task 8 verification is incomplete (not marked fully implemented).
**Date:** 2026-12-20

## Goal

Add a real-time, high-skill, single-player air hockey game to the Afterhours Game Club website. The player competes against a scripted bot. The physics and bot must run independently of rendering so the same deterministic simulation can run interactively in the website and headlessly for tests and benchmarks.

## Current context

The site already has an Air Hockey entry for a sliding-puck key maze, in both solo and multiplayer forms. That game remains unchanged. Air Hockey Duel is a separate solo catalog entry with no room or server-authoritative simulation.

The site uses React and Vite. Existing game rules live in browser-independent shared JavaScript modules, and the root test command currently targets the server workspace. The new pure modules will be testable with Node's built-in test runner and will receive a dedicated root test script.

## Approved product decisions and defaults

- Add a separate game named **Air Hockey Duel**; preserve the existing Air Hockey puzzle and its room behavior.
- Keep matches local to the browser. Do not add Socket.IO actions, server tick processing, or multiplayer.
- Use a first-to-seven-goals match. After a goal, reset puck and mallets to center/starting positions while preserving the score. Provide start, pause/resume, and restart controls.
- Use a responsive Canvas for the fast-moving board. React owns the surrounding screen, score/status, and controls. Pointer and touch steer the human mallet; keyboard input is an accessible alternative.
- Use top-left-origin world coordinates, with the bot on the top half and its own goal on the top end. The player controls the bottom half. Keep the orientation in configuration so the engine and bot do not rely on screen-specific assumptions.
- Use a 120 Hz fixed simulation step. The browser uses `requestAnimationFrame` only to accumulate fixed steps and draw interpolated state. Headless callers invoke the same tick directly.
- Track optional puck spin and apply spin damping / angular effects at contact, but do not enable translational Magnus curvature. Curved free-flight paths would invalidate the exact mirror-unfolded predictor. Linear drag is supported.

## Architecture and module boundaries

Keep the simulation, bot and benchmark free of React, DOM, Canvas, browser clocks, and network dependencies. Use small shared `.mjs` modules with explicit inputs and outputs:

- `shared/air-hockey-duel/config.mjs`: validated default world, goal, radii, restitution, drag, actuator limits, strategy thresholds and safety margin.
- `shared/air-hockey-duel/state.mjs`: initial match state, deterministic reset/score transitions, and state validation.
- `shared/air-hockey-duel/physics.mjs`: one deterministic 2D rigid-body tick, including mallet actuation, puck motion, collisions, walls and goal detection.
- `shared/air-hockey-duel/smoother.mjs`: puck-velocity and spin EMA, optional noisy-observation adapter, and immediate wall-reversal reset.
- `shared/air-hockey-duel/predictor.mjs`: analytical free-flight crossing, wall-bank and arrival-time calculations.
- `shared/air-hockey-duel/actuator.mjs`: acceleration- and velocity-limited mallet motion, reachable-time calculation, contact-point follow-through and safe detour pathing.
- `shared/air-hockey-duel/controller.mjs`: the four-state strategy machine and final safe command selection.
- `shared/air-hockey-duel/benchmark.mjs`: deterministic scripted-shot drills and mirrored bot-vs-bot runs.
- `client/src/games/AirHockeyDuel.jsx` and its CSS: Canvas rendering, input capture, match controls and accessible status.
- `shared/air-hockey-duel/*.test.mjs`: pure Node tests. Register a focused root script such as `npm run test:air-hockey-duel` without changing the meaning of existing `npm test`.

Integrate the new game through `shared/catalog.mjs` and `client/src/App.jsx`. Add or reuse an icon without renaming the existing Air Hockey entry. There are no server or shared room-rule changes in scope.

## State and tick contract

The engine owns the authoritative simulation state. Each tick exposes, at minimum:

- Puck center `(px, py)`, translational velocity `(pvx, pvy)`, radius, and optional angular velocity/spin.
- Bot mallet center `(mx, my)`, velocity `(mvx, mvy)`, and radius.
- Player mallet center and velocity.
- Table bounds, goal-opening bounds, half-table limits, effective puck-center wall limits, restitution, and configured drag.
- Match score, phase, elapsed simulation time/tick, and goal/reset events.

`stepSimulation(state, commands, config)` advances exactly one fixed `dt` and returns the next state plus events. It must not read wall-clock time or global random state. Any randomized scenario receives an explicit seed. Bot updates read the exact engine state each tick and return a bounded velocity target plus diagnostic strategy/reason; the physics tick owns final movement and collision resolution. Pointer coordinates are transformed to world coordinates before becoming a human command, and the physics layer clamps the player's mallet to the player half.

Use swept collision or an equivalently verified high-speed-safe method for puck/rail and puck/mallet contacts so a fast puck cannot pass through a mallet between ticks. Resolve the goal opening separately from end-wall segments: crossing an end line inside the puck-radius-adjusted opening scores, while a crossing outside it bounces. Apply wall restitution to the normal component and preserve tangential velocity unless the configured contact model explicitly says otherwise.

## Browser loop and rendering

The UI keeps a simulation accumulator. Each animation frame adds elapsed display time, runs zero or more exact fixed ticks, and renders an interpolated snapshot. Cap catch-up work to prevent a spiral of death. On visibility loss or pause, stop simulation time and reset the display timestamp on resume rather than simulating a large hidden-tab gap. Resize the Canvas to the board's CSS dimensions and device-pixel ratio without changing world-space physics.

The board must remain usable on desktop and touch widths. Include keyboard controls, visible instructions, focusable controls, and screen-reader-readable score/status text; Canvas pixels alone are not the accessible representation of match state.

## Velocity smoothing and bounce handling

Use an EMA for puck translational velocity and angular spin by default, with an optional deterministic noisy-observation input path for tests/future perception experiments. The engine state itself remains exact; noise affects only the estimator input. Return smoothed `(vx, vy, spin)` without changing the engine state.

Before a wall bounce, compare the current puck position with effective radius-inset wall bounds and compare observed/estimated velocity direction with the prior estimate. When the puck is within configured epsilon and the normal component reverses, immediately reflect/reset that filter component to the post-bounce velocity instead of blending across the discontinuity. Handle corners by applying both axes. Spin continues through its EMA because a wall-normal translational reversal is not a spin reversal. Test spin smoothing, noisy observations, and that velocity does not retain an impossible pre-impact sign or smear the bounce over later ticks.

## Analytical trajectory prediction

Use radius-inset side-wall bounds and a mirror-unfolded horizontal coordinate to find exact future crossings without frame-by-frame simulation. Return the requested defense/intercept line crossing coordinate, arrival time, and incoming velocity, including the correct direction after any number of side banks. The same helper must support selecting the earliest valid intercept before the crease and predicting goal-line arrivals.

For zero drag, use direct linear distance/time equations. For proportional linear drag `dv/dt = -k v`, use the closed-form displacement `s(t) = (v0/k) * (1 - exp(-k*t))` and its inverse for arrival time; use the zero-drag limit when `k` is zero. Treat side-wall events analytically and account for configured normal restitution in the incoming velocity. The predictor must do constant bounded work independent of rendered or simulated frame count: no frame stepping, no unbounded bounce loop, and no iterative solver with an unbounded stopping condition. Set explicit maximum prediction horizon and speed bounds, derive a fixed maximum wall-event count from those limits, and reject the prediction safely if the validated bound is exceeded. Each segment uses closed-form travel/time equations; output must match the continuous model to the documented floating-point tolerance.

Translational spin curvature is off. Spin can decay and change angular/contact response but must not alter free-flight center trajectory. If curved spin is later requested, it requires a separate numerical prediction model and invalidates this exact predictor contract.

## Bot strategy and actuation

Keep exactly four explicit strategy states, with separate transition logic and configurable hysteresis thresholds:

- **HOME:** guard the crease along the puck-to-own-goal-center angle bisector when the puck is on the opponent half or moving away.
- **INTERCEPT:** for an incoming threatening shot, query analytical crossing candidates before the crease. Prefer the earliest reachable point where the acceleration/velocity-limited mallet arrival time is no greater than puck `t_hit`; otherwise choose a safe defensive fallback rather than an impossible chase.
- **CLEAR:** for a slow or stalled puck on the bot half, approach from the safe contact side and choose a shot normal toward the opponent half or a safe side-wall lane.
- **BANK_ATTACK:** align behind the puck so the contact normal targets an open goal corner away from the human mallet, or a single-wall bank into the goal when the direct lane is covered.

Use enter/exit thresholds and a short state hold/debounce to prevent rapid flicker. Safety is a hard command guard applied after strategy selection and before output; it cannot be bypassed by any state.

For CLEAR, INTERCEPT and BANK_ATTACK, target a contact point offset from the puck by at least the combined radii plus a small contact gap. Plan approach and follow-through along the desired shot normal so contact has nonzero forward velocity instead of stopping on the puck center. Every commanded velocity is capped by maximum speed and per-tick acceleration. The engine also clamps bot position to its half-table region.

### Anti-self-goal hard constraint

Express the rule relative to the configured own-goal direction, not a hard-coded screen axis. If the puck is behind the bot mallet toward the bot's own goal, do not issue direct linear pursuit toward the puck. Inflate the puck by `R_puck + R_mallet + safety_margin`, construct left/right clearance routes around that disc, and choose a collision-free arc/detour that reaches the goal-side approach point. Verify the full swept mallet path maintains the clearance, including under acceleration-limited motion. If neither detour is feasible within bot bounds, retreat to a safe guard point and do not contact the puck. Test the invariant over complete simulated trajectories, not only on the initial target.

## Headless benchmark and future RL boundary

The headless harness runs thousands of ticks per second without rendering or browser globals. It provides seeded scripted incoming-shot drills and bot-vs-bot self-play with each bot configured for its own side. Report trial counts and:

- Save rate: successfully blocked/cleared incoming scripted shots divided by incoming trials.
- Shot accuracy: goals scored divided by bot offensive shot attempts.
- Self-goal count: goals scored into the bot's own opening.

Include enough scenario metadata and seed information to reproduce regressions. Do not assert a gameplay-quality threshold before collecting a baseline; correctness gates are deterministic tests for prediction, caps, collision, state transitions and the hard safety invariant.

Document a future PPO wrapper at the headless boundary: normalized observation vector from exact or deliberately noisy state, bounded target-velocity action, deterministic reset/seed, and rewards for scoring/saves with strong penalties for conceding/self-goals. PPO itself, model files, training services and learned-policy runtime are out of scope.

## Staged implementation and verification

Do not move to the next stage until the current stage's focused tests pass and its integration is reviewed.

1. **Shared config/types, headless physics loop and playable screen.** Add state/config and deterministic fixed tick, mallet controls, collisions, walls/goals, match score/reset, and the Canvas browser loop. Verify boundary, collision, goal-opening, mallet-half and deterministic replay tests; build the site and manually smoke-test input, score, pause and restart.
2. **Velocity smoother.** Add EMA, noisy input mode, side/corner bounce reset. Test noise-free convergence, noisy stability, immediate normal reversal, corner behavior and no stale sign after bounce.
3. **Mirror-unfolded predictor.** Add direct crossing and arrival results, drag/restitution behavior, and multi-bank handling. Compare predicted coordinates/time/incoming velocity against high-resolution physics scenarios across seeded cases, including multiple side banks and near-wall epsilon cases.
4. **Strategy/controller and safety actuator.** Add the four states, hysteresis, reachable interception, clear/bank choices, capped path-following and self-goal detour guard. Test state transitions, `t_mallet <= t_hit` selection, unreachable fallback, max speed/acceleration, contact follow-through, and swept-clearance/no-self-goal invariants.
5. **Benchmark and RL notes.** Add reproducible shot drills and self-play metrics, validate metric denominators on known fixtures, and document the PPO wrapper boundary. Run the full `npm test`, `npm run lint`, and `npm run build`; manually test desktop and touch gameplay. A passing build or physics test is not evidence that the rendered game plays well.

## Acceptance criteria

- Air Hockey Duel is a separate solo entry and the current Air Hockey puzzle/room game remains unchanged.
- Interactive browser play and headless benchmarks invoke the same deterministic engine and fixed tick.
- The engine publishes all bot-relevant state and constraints on every tick and applies commands without teleporting.
- EMA bounce reset is immediate; analytical multi-bank crossings, times and incoming velocities match reference simulation within documented numerical tolerances.
- The controller has the four explicit states and hysteresis, chooses reachable intercepts when available, and has safe fallback behavior when not.
- No bot command or resulting mallet trajectory violates the anti-self-goal clearance rule; velocity and acceleration caps hold on every tick.
- Seeded headless drills/self-play report save rate, shot accuracy and self-goal count, and future PPO integration remains possible without changing the physics or UI modules.
- Focused tests, repository lint/build/full tests pass, and real desktop/touch gameplay is separately checked and recorded.

## Out of scope

Online matches, server-side simulation, WebSocket bot control, browser perception hooks, learned/RL bot training, Magnus-curved puck flight, changes to the existing sliding-puck Air Hockey game, and claims of physical-air-hockey parity beyond the documented simplified 2D collision model.
