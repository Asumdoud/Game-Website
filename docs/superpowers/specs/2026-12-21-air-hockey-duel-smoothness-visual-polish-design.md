# Air Hockey Duel Smoothness and Visual Polish Design

**Status:** Owner-approved design; implementation is being carried out from the reviewed plans.
**Date:** 2026-12-21
**Relationship:** This is a focused follow-up to `2026-12-20-air-hockey-duel-design.md`. It does not replace the original gameplay or physics contract.

## Goal

Make Air Hockey Duel feel smooth and visually finished while preserving deterministic gameplay, input responsiveness, accessibility, and the existing separation from the sliding-key Air Hockey maze.

The optimization must be evidence-led. Source audits identified repeated rendering and controller work, but did not measure browser frame pacing or establish that any one path causes visible choppiness.

## Scope

- `client/src/games/AirHockeyDuel.jsx` and `client/src/games/air-hockey-duel.css` for render scheduling, static artwork caching, input lifecycle, visual presentation, and match feedback.
- `shared/air-hockey-duel/` only where a benchmark shows meaningful controller or allocation cost and an equivalent implementation can be demonstrated.
- Relevant Duel tests, the benchmark documentation, and the Duel row/checkpoint in `IMPLEMENTATION_PROGRESS.md` and `RESUME.md`.
- Verify that the Duel remains discoverable as a distinct solo game. A local home-route text check showed the backend-unavailable message and no visible “Duel” label, but did not establish that the separate route is inaccessible.

## Out of scope

- Changing game rules, table geometry, difficulty ordering, or the bot's strategy quality target.
- Increasing the existing 240-step interception search budget or changing its analytical predictor.
- Removing or weakening the final actual-state anti-own-goal guard.
- Changing the existing sliding-key Air Hockey game, unrelated games, server behavior, or multiplayer architecture.
- Persistent particle systems, large animated overlays, or a broad site-wide visual redesign.
- Claims of physical-device, screen-reader, or hosted gameplay verification without testing those environments.

## Current evidence

- The browser loop uses a 120 Hz fixed simulation step, caps catch-up at eight steps, and caps a frame gap at 0.1 seconds. Bot decisions run inside the fixed-step loop, so one display frame can execute several decisions.
- `drawInterpolated` clears and redraws the static rink and creates its gradient on every animation frame. The animation frame is scheduled continuously, including ready, paused, and finished states.
- The controller already shares a lazy production-physics puck forecast across interception candidates. Candidate-specific mallet reach rollouts remain bounded by the existing 240-step total search budget and still perform swept-contact checks.
- Three independent read-only reviews found the static Canvas redraw, idle RAF work, candidate-specific reach work, and temporary object creation to be plausible optimization targets. These are hypotheses until measured in-browser.
- The isolated puck-forecast microbenchmark measured 4.74×–5.56× faster forecast steps, but it did not measure the full controller, browser rendering, frame pacing, or perceived smoothness.
- The last verified baseline was 90/90 Duel tests, 292 passed / 0 failed / 2 skipped for the full test suite, clean lint, and a successful build with the existing WordHunt chunk-size advisory.

## Approaches considered

1. **Measure-only/minimal:** Add profiling and fix only clearly measured hot spots. This is the lowest-risk path, but leaves the current static artwork and match feedback largely unchanged.
2. **Cached premium rink — selected:** Measure first, cache static rink decoration, stop unnecessary idle animation, then add restrained visual and event-driven accessibility polish. This directly addresses both smoothness and the requested graphics without making every frame more expensive.
3. **Animated neon makeover:** Add persistent glow, trails, particles, and large score effects. This could be more dramatic, but increases recurring paint work and can reduce contrast or distract from the puck. It is not recommended.

## Approved design

### Measure before tuning controller work

Record a before/after browser baseline using the same browser, display, viewport, and seeded match setup. Capture RAF callback work duration, fixed steps per frame, controller decision duration, long-frame counts, and the share of time spent in controller versus Canvas drawing.

If controller cost is material, optimize only candidate-independent repeated calculations, avoid work when a candidate is provably unreachable, or reduce measured allocation pressure. Keep deterministic candidate ordering, the 240-step total budget, exact production physics, swept contact, and the actual-state own-goal guard. Do not change thresholds or gameplay behavior merely to improve a synthetic timing result.

Diagnostics must be development-only, bounded in memory, and aggregated rather than logged per tick. Report measurement overhead and compare against a browser performance trace where possible.

### Cache static rink artwork and gate rendering work

Render the table surface, rails, center markings, goal mouths, and other nonmoving decoration into a backing-resolution canvas cache. Rebuild the cache only when CSS size, backing dimensions, table geometry, or device-pixel ratio changes. Use a regular detached canvas as the broadly compatible fallback rather than requiring `OffscreenCanvas`.

Each active animation frame should blit the cached rink and draw only dynamic mallets, puck, and brief feedback. Preserve the existing interpolation and fixed-step simulation behavior.

Keep the RAF loop active during play. In ready, paused, or finished phases, render once after a state change and then stop scheduling frames. Resize, device-pixel-ratio change, visibility restoration, and explicit state changes must invalidate or redraw as needed. Reset frame timestamps and the accumulator after hidden-tab transitions so resuming does not create a burst of catch-up simulation.

### Apply a restrained premium-rink art direction

Use a dark, quiet surround around a brighter frosted-ice play surface. Add crisp inset rails, legible center and goal geometry, and subtle static surface detail. Give the two mallets distinct, color-safe accents and clearer layered rims; keep the puck the highest-contrast moving object. Build depth with restrained edge highlights and small shadows rather than broad persistent blur.

Keep decorative texture and lighting in the static cache. Dynamic play should have no continuous particles or large overlay effects. The design must preserve visual hierarchy at narrow widths and keep the score, puck, and goal mouths easy to read.

### Clarify goals and control state accessibly

Consume the existing goal event once per score transition. Show a compact scorer/serve cue and a restrained score emphasis, then clear it without covering the puck. Use one polite live announcement per goal or match completion, not per simulation tick. Provide a reduced-motion presentation with no pulsing or moving decorative cue.

Keep pointer and keyboard control. Clear held-input state on lost pointer capture, pointer cancellation, and window blur. Add a short initial control hint that does not cover the active puck, and make the paused/disabled difficulty state legible. Preserve the existing focus outline and keyboard operation.

## Data flow and component boundaries

- The shared simulation remains authoritative for puck, mallet, score, phase, and goal/reset events.
- React continues to own controls and accessible status. It receives only meaningful phase, score, and goal-event changes, not per-tick render state.
- The Canvas renderer reads the current and previous simulation snapshots, draws cached static artwork, and interpolates dynamic objects as it does today.
- Performance counters are isolated from production game state and do not affect controller inputs or simulation results.
- Any controller optimization remains in browser-independent shared modules and must preserve the existing physics and guard contracts.

## Testing and verification

1. Capture an in-browser before baseline on a 60 Hz desktop display if available: at least 60 seconds of active play, including ordinary motion and a high-difficulty incoming-shot sequence. Record p50/p95 callback work and display-frame intervals, long frames above 16.7 ms, catch-up step counts, controller time, and rendering time.
2. Verify the static cache rebuilds on size and DPR changes, remains visually aligned with the world-coordinate transform, and does not blur or clip goals and rails.
3. Verify idle states render after start/pause/resume/restart and resize but do not keep an unnecessary animation loop running. Verify background-tab return does not advance hidden simulation time or cause an eight-step catch-up burst.
4. Verify pointer capture loss, cancellation, blur, keyboard focus, responsive control layout, and one goal announcement per score transition. Check reduced-motion behavior in a real browser. Physical touch and assistive-technology claims remain open until tested on those targets.
5. Keep existing seeded physics/controller behavior intact. If shared controller code changes, compare deterministic traces, the 1,500-trial profile matrix, and all focused safety/contact tests against the current baseline.
6. Run `npm run test:air-hockey-duel`, `npm test`, `npm run lint`, `npm run build`, and `git diff --check`. Preserve and report any unrelated integration-test flake separately from Duel failures.
7. Re-check the app's actual Duel entry point with a healthy local preview. If the route is not visibly reachable, make only the smallest catalog/shelf change needed to expose the existing distinct solo entry.

## Acceptance criteria

- At the same host and display settings, the optimized game does not regress the measured frame-pacing baseline. On a 60 Hz target, report p50/p95 frame intervals and work time, and explicitly report any recurring callbacks over the 16.7 ms budget rather than hiding them behind averages.
- Static rink decoration is not recomputed on every active frame, and ready/paused/finished states do not run a continuous RAF loop without a pending visual invalidation.
- The table reads as a polished rink while the puck, goals, score, and player mallet remain easy to distinguish at desktop and narrow viewport sizes.
- Score/serve feedback is event-driven, concise, and announced once. Reduced-motion settings remove decorative motion.
- Keyboard and pointer control remain responsive and held input is cleared after cancellation, lost capture, or window blur.
- Physics, candidate ordering, the interception step budget, deterministic benchmarks, and the actual-state own-goal guard remain unchanged unless a separately reviewed test demonstrates an equivalent semantics-preserving optimization.
- All required focused tests, full tests, lint, and build pass. Browser and device verification is recorded separately; passing tests or build does not establish gameplay smoothness on all devices.

## Risks and mitigations

- **Cache invalidation misses a DPR or layout change:** observe size changes, check DPR on visibility restoration, and test resize/reopen cases.
- **Static caching introduces coordinate or scaling artifacts:** use the same world-to-backing transform, rebuild on backing-size changes, and compare browser screenshots at multiple DPR values.
- **Idle-loop gating misses a state transition:** centralize invalidation on phase/score changes and add browser checks for every control transition.
- **Instrumentation distorts timing:** keep sampling development-only, bounded, and sparse; corroborate with browser performance traces.
- **Visual polish hurts contrast or motion comfort:** keep the puck and score dominant, use color plus luminance/rim differences, and honor reduced-motion preferences.
- **Controller micro-optimization changes play:** require deterministic trace and seeded-matrix equivalence plus existing swept-contact and own-goal regressions.

## Implementation boundary

This design was approved by the owner. Its implementation plans are `docs/superpowers/plans/2026-12-21-air-hockey-duel-smoothness.md` followed by `docs/superpowers/plans/2026-12-21-air-hockey-duel-visual-polish.md`; the second must not start until the first is reviewed because both share the Canvas renderer. Do not stage, commit, push, merge, or deploy without a separate request.
