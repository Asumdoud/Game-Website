# Breakout continuous controls, focus pause, and brick effects

**Date:** 2026-12-22
**Status:** Scope approved in chat; technical design pending owner review

## Goal

Make Breakout keyboard steering continuous while a direction key is held, connect solo Breakout to the site's shared focus-pause lifecycle, and add a small balanced set of brick-drop effects. Room state, collisions, paddle bounds, and effects remain authoritative in the shared/server game rules.

## Confirmed scope and behavior

- Left/Right and A/D move the paddle continuously while held.
- Pointer movement, click/tap serving, and existing launch/pause controls remain.
- Held input must be cleared on key release, blur/hidden page, pause, game over, restart, disconnect/lock, and unmount.
- Focus loss pauses only an active solo Breakout run. `ready`, manually paused, and `lost` states do not gain a focus-pause gate.
- Returning to the page does not resume automatically. The player must use the shared Resume gate.
- Pausing freezes physics, effect durations, and Breakout's timed canvas effects. Focus handling never pauses a Breakout room.
- Special-brick effects apply in solo, competitive rooms (per private board), and cooperative rooms (shared board). Room effects are created, stepped, caught, expired, and serialized by server-authoritative shared rules; clients cannot send effect outcomes.
- Do not alter Jellyfin media, push, merge, or deploy. Do not run or require Safari QA.

## Existing architecture and gap

`client/src/games/Breakout.jsx` already runs a requestAnimationFrame input pump. Solo play calls `breakoutStep` locally; room play sends paddle positions to the server. Keyboard controls currently move by a fixed 38 pixels per keydown. `shared/breakout-rules.mjs` owns paddle clamping, physics, collisions, and level state. `server/games/breakout.js` owns room state and calls the shared rules.

The shared focus-pause provider described by the existing design notes is not present in source. This work adds a generic provider/gate but enables it only on solo Breakout; other games and rooms remain unchanged.

## Design

### Continuous keyboard input

The board tracks the currently held left/right direction rather than applying movement in `keydown`. The existing animation-frame input pump computes elapsed frame time, moves at a fixed paddle speed (initial target: 480 board units per second), clamps the center to the current paddle bounds, and sends the resulting center through the existing `onMove` path. Frame delta is capped to avoid a large jump after a stalled frame. Key repeats do not add movement; holding both directions cancels movement.

The pump continues to be the timing source: solo calls shared rules locally; room clients send positions and the server remains the only room-state mutator. Pointer movement remains direct and does not change launch or pause semantics.

Release listeners and state transitions clear held directions. The implementation also resets the movement timestamp when input becomes inactive, so resuming cannot apply away-time as a large movement delta.

### Shared focus-pause lifecycle

Add a small shared provider/context and accessible Resume gate under `client/src/club/`. `App.jsx` enables it only for `page === 'breakout-solo'` with no room. The provider detects `window.blur` and hidden document visibility, tracks `window.focus` and visible-state recovery, latches the gate only when the registered adapter accepts a pause, and does not clear it on focus return. Resume is offered only when visible and focused, awaits the adapter, then clears the gate; failures remain gated and are shown accessibly.

Breakout registers a stable adapter. Its pause action accepts only `status === 'playing'`; therefore focus loss while ready, manually paused, or lost leaves that run unchanged and does not show a stale gate. Accepted pause freezes the shared-rule simulation and the canvas animation clocks; the adapter resumes only the run that focus-paused. Manual pause stays separate. Route/session changes clear the old provider state.

The room route does not register a focus adapter and remains server-authoritative and unpaused when an individual browser loses focus. Key state is still cleared locally on blur.

### Special bricks and effects

Each wall has exactly five special bricks (10% of 50), selected deterministically from the board seed so server and clients agree. A special brick is visibly marked. Destroying it spawns a falling capsule carrying that brick's effect. Capsules fall vertically; a paddle overlap catches and activates one, while a missed capsule expires below the playfield. Multiple capsules may be in flight, bounded by the five special bricks per wall.

The four equally likely effects are:

| Effect | Result | Duration |
| --- | --- | --- |
| Widen paddle | Paddle width +20% | 10 gameplay seconds |
| Narrow paddle | Paddle width -20% | 8 gameplay seconds |
| Slow ball | Ball speed -15% | 8 gameplay seconds |
| Fast ball | Ball speed +15% | 8 gameplay seconds |

Durations use simulation time and stop while paused. At most one paddle-size effect and one ball-speed effect are active at once. A new effect in the same category replaces the old one and starts its own duration; one paddle-size effect and one ball-speed effect may coexist. Effective width and speed are derived from the active effect rather than compounded on repeated hits. The base paddle remains 100 pixels, its active width is kept within the board, and collision/steering/bounce calculations use the same effective width.

Room clients send only paddle positions and ordinary controls. The server generates the seeded brick metadata, advances drops and timers, resolves catches, and applies effects through `breakoutStep`. For room calls, the server derives a bounded `dt` from its own monotonic clock so a shared/co-op board does not advance once per participant action; client-provided elapsed time is never trusted. The clock is rebased on launch, pause/resume, restart, and state reset. Solo continues using the existing local frame-step path.

### Reset and lifecycle

Restart creates a clean board with no active drops or effects, clears keyboard state, and resets timing anchors. Losing the final life prevents further automatic input or focus-pause transitions. Unmount cleans up animation frames, focus/visibility listeners, key listeners, and adapter registration.

## Testing and verification

- Add failing focused tests before implementation.
- Test continuous held-direction movement across frame durations; opposing keys, repeated keydown, boundary clamps, keyup, blur, pause, lock/game-over, restart, and unmount cleanup.
- Test the focus-pause state machine/provider for blur and hidden visibility, latching on return, active-run-only acceptance, manual-pause preservation, explicit resume, errors, and route reset. Verify solo-only App eligibility and that room Breakout is not focus-paused.
- Test deterministic special-brick layout, 10% frequency, drop spawn/catch/miss behavior, all four effects, duration expiry, replacement/independent categories, effective paddle collision/bounds, reset, and pause-frozen timers.
- Test server room actions for authoritative effect outcomes, separate competitive boards, shared cooperative effects, server-timed progression, and that client-supplied effect/timing fields are ignored or rejected.
- Run focused tests, `npm test`, `npm run lint`, `npm run build`, and `git diff --check`. Record gameplay not covered by automation; a passing build is not proof of gameplay.

## Out of scope

- Integrating the shared focus-pause provider into other games or bot rooms.
- Changing existing scoring, lives, room modes, or room pause permissions.
- Safari QA, physical-device claims, hosted verification, deployment, or publication.
