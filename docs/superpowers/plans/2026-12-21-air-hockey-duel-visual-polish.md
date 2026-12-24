# Air Hockey Duel Visual Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Air Hockey Duel a clear premium-rink visual hierarchy and make match events and controls easier to understand without distracting from puck play.

**Architecture:** Keep the shared deterministic simulation authoritative. Use its existing goal events to derive one accessible announcement and a brief visual cue; keep static art in the cache delivered by the smoothness plan. Retain pointer and keyboard controls, adding only lifecycle cleanup and concise instructions.

**Tech Stack:** Existing React 19/Vite UI, Canvas 2D and CSS, shared goal events, Node built-in `node:test`, Ardia browser verification.

**Spec:** `docs/superpowers/specs/2026-12-21-air-hockey-duel-smoothness-visual-polish-design.md`

## Global Constraints

- The browser loop uses a 120 Hz fixed simulation step, caps catch-up at eight steps, and caps a frame gap at 0.1 seconds.
- The match remains browser-local, solo, and first-to-seven; the existing sliding-key Air Hockey game remains unchanged.
- Keep the Canvas focusable and preserve pointer/touch steering, keyboard steering, score/status, and start/pause/resume/restart behavior.
- Keep feedback event-driven, concise, and limited to one polite announcement per goal or match completion.
- Use static cached decoration and brief motion only. Honor reduced-motion preferences and keep the puck and score visually dominant.
- Preserve existing worktree changes. Do not stage, commit, push, merge, or deploy.

---

## File Structure

- Create `client/src/games/air-hockey-duel-feedback.mjs` for pure goal-event-to-copy mapping.
- Create `client/src/games/air-hockey-duel-feedback.test.mjs` for scorer, score, match-complete, and invalid-event cases.
- Modify `client/src/games/AirHockeyDuel.jsx` for event consumption, the cue, accessible announcements, control hints, and lost-input cleanup.
- Modify `client/src/games/air-hockey-duel.css` for the premium rink palette/details, cue presentation, disabled state, and reduced-motion rules.
- Modify root `package.json` only to include the new pure feedback test in `test:air-hockey-duel`.
- Modify `shared/catalog.mjs` and `client/src/App.jsx` only if the healthy-browser route check proves that the existing Duel solo entry has no visible entry point.
- Update `docs/game-controls.md`, `RESUME.md`, and the Air Hockey Duel row in `IMPLEMENTATION_PROGRESS.md` only to match behavior actually implemented and tested.

## Task 1: Derive concise goal announcements from physics events

**Files:**
- Create: `client/src/games/air-hockey-duel-feedback.mjs`
- Create: `client/src/games/air-hockey-duel-feedback.test.mjs`
- Modify: `package.json`

**Interfaces:**
- `goalAnnouncement(event, targetScore) -> string | null` accepts the current `{type: 'goal', scorer, score: {player, bot}}` physics event and configured target score.
- Return `null` for non-goal or malformed events; otherwise return one concise announcement containing scorer, score, and winner when the target score is reached.

- [ ] **Step 1: Write tests for player, bot, win, and invalid events**

```js
assert.equal(
  goalAnnouncement({ type: 'goal', scorer: 'player', score: { player: 3, bot: 2 } }, 7),
  'You scored. You 3, Bot 2.',
)
assert.equal(
  goalAnnouncement({ type: 'goal', scorer: 'bot', score: { player: 6, bot: 7 } }, 7),
  'Bot scored and wins. You 6, Bot 7.',
)
assert.equal(goalAnnouncement({ type: 'reset' }, 7), null)
assert.equal(goalAnnouncement({ type: 'goal', scorer: 'player', score: { player: 2 } }, 7), null)
```

- [ ] **Step 2: Run the feedback test and confirm the export is missing**

Run: `node --test client/src/games/air-hockey-duel-feedback.test.mjs`
Expected: FAIL because `air-hockey-duel-feedback.mjs` does not exist yet.

- [ ] **Step 3: Implement the pure event formatter**

Reject non-goal events, unknown scorer values, missing score objects, score fields that are not nonnegative safe integers, and invalid target scores. Format score using the authoritative `player` and `bot` event fields. Append “and wins” only when the event scorer’s score is at least `targetScore`.

```js
export function goalAnnouncement(event, targetScore) {
  if (event?.type !== 'goal' || !event.score) return null
  if (event.scorer !== 'player' && event.scorer !== 'bot') return null
  if (!Number.isSafeInteger(event.score.player) || event.score.player < 0) return null
  if (!Number.isSafeInteger(event.score.bot) || event.score.bot < 0) return null
  if (!Number.isSafeInteger(targetScore) || targetScore < 1) return null
  const scorer = event.scorer === 'player' ? 'You' : 'Bot'
  const winner = event.score[event.scorer] >= targetScore
  return `${scorer} scored${winner ? ' and wins' : ''}. You ${event.score.player}, Bot ${event.score.bot}.`
}
```

- [ ] **Step 4: Add the feedback test to the focused Duel test command**

Update `test:air-hockey-duel` to include `client/src/games/air-hockey-duel-feedback.test.mjs` alongside the shared and profiler tests. Run `node --test client/src/games/air-hockey-duel-feedback.test.mjs` and `npm run test:air-hockey-duel`; expect all formatter and existing Duel tests to pass.

## Task 2: Show one goal cue and one accessible announcement

**Files:**
- Modify: `client/src/games/AirHockeyDuel.jsx`
- Modify: `client/src/games/air-hockey-duel.css`

**Interfaces:**
- The frame loop consumes `result.events` only for `event.type === 'goal'` and calls `goalAnnouncement(event, config.match.targetScore)` once for that result.
- React stores at most the current goal cue and announcement; it does not update accessibility text per simulation tick.

- [ ] **Step 1: Write a focused event-consumption test or browser assertion**

Use the pure formatter tests from Task 1 as the data contract. Verify with a real in-game goal that one score transition changes the live-region text once and ordinary fixed-step frames do not change it. Do not add a production test hook to synthesize UI events. If a real goal cannot be produced in the available browser, report announcement delivery as unverified rather than treating formatter tests as UI evidence.

- [ ] **Step 2: Consume the goal event without changing simulation flow**

Immediately after `stepSimulation`, inspect events only when `result.events.length > 0`, using a `for...of` loop to select the `goal` event without allocating a callback on every fixed simulation step. If present, create one cue using `goalAnnouncement` and the returned score. Keep `previousRef`, `currentRef`, and the fixed-step accumulator behavior unchanged. Do not add extra `setState` calls for non-goal steps.

```js
const result = stepSimulation(before, commands, config)
let goalEvent = null
if (result.events.length > 0) {
  for (const event of result.events) {
    if (event.type === 'goal') {
      goalEvent = event
      break
    }
  }
}
if (goalEvent) {
  const message = goalAnnouncement(goalEvent, config.match.targetScore)
  if (message) setGoalCue({ id: `${result.state.tick}-${goalEvent.score.player}-${goalEvent.score.bot}`, message })
}
```

- [ ] **Step 3: Add a compact visible cue and a single polite live region**

Place the visible cue outside the Canvas hit area or in a non-obscuring score region. Add one `aria-live="polite"` and `aria-atomic="true"` node whose text changes only on a goal. Keep the existing phase/status text separate so it does not duplicate score announcements. Clear the visible cue after 1,200 ms with a cleaned-up timer; retain the announcement text until the next goal so assistive technology receives a stable update.

```jsx
{goalCue && <p className="duel-goal-cue" key={goalCue.id}>{goalCue.message}</p>}
<p className="visually-hidden" aria-live="polite" aria-atomic="true">{goalAnnouncementText}</p>
```

- [ ] **Step 4: Verify scoring and match completion once in browser**

Use an existing deterministic test fixture or the game route to reach one player goal, one bot goal, and the seventh point. Verify visible text and one live-region update per event. If live scoring cannot be produced in the browser, do not infer success from the pure formatter test; record that interaction as unverified.

## Task 3: Harden input lifecycle and clarify controls

**Files:**
- Modify: `client/src/games/AirHockeyDuel.jsx`
- Modify: `client/src/games/air-hockey-duel.css`
- Modify: `docs/game-controls.md`

- [ ] **Step 1: Add cleanup for lost capture and window blur**

Keep the existing pointer-down/move/up/cancel behavior. Add `onLostPointerCapture` to clear `pointerHeld`, and add a `window` blur listener in an effect that clears held keys and pointer state without resetting the stored pointer target or teleporting the mallet. Remove the listener in cleanup.

```js
function releaseHeldInput() {
  inputRef.current.pointerHeld = false
  keysRef.current.clear()
}
```

- [ ] **Step 2: Add a concise board control hint and disabled-state explanation**

Show “Tap or drag to move. Focus the board and use arrows or WASD.” near the board before or during the first match. Keep it out of the Canvas and score area at narrow widths. When the difficulty slider is disabled during play, show a visible and accessible reason; do not change the existing rule that a paused match allows a new selected profile.

- [ ] **Step 3: Verify input release and keyboard focus in Ardia**

On the temporary game tab, hold and drag, release outside the board, trigger pointer cancellation, switch focus to a form control, and blur the browser window. Verify no stuck pointer/keys, no board focus loss on ordinary drag, and correct arrow/WASD movement after refocusing the Canvas. Check the hint and disabled state at desktop and narrow viewport widths.

- [ ] **Step 4: Update controls documentation from the tested behavior**

In `docs/game-controls.md`, update only the Duel section to describe tap/drag, keyboard focus, start/pause behavior for difficulty, and the goal cue. Keep the sliding-key Air Hockey section unchanged. Re-read that section and verify every statement matches the component.

## Task 4: Apply the premium-rink visual pass

**Files:**
- Modify: `client/src/games/AirHockeyDuel.jsx`
- Modify: `client/src/games/air-hockey-duel.css`

**Interfaces:**
- Static geometry is drawn through the rink-cache path from the smoothness plan; this task must not reintroduce static draw calls in the per-frame path.
- Dynamic puck and mallets remain world-coordinate Canvas objects and do not affect collision radii or simulation state.

- [ ] **Step 1: Add layered but low-cost rink details to the static draw**

In `drawStaticRink`, use a dark navy surround, a brighter frosted surface, a narrow inset rail with a second low-opacity bevel line, crisp center line/circle, and clearly bounded dark goal mouths. Add a few low-opacity straight grain/highlight strokes once during cache creation. Use the backing-resolution transform already established by the smoothness plan.

```js
context.fillStyle = '#071723'
context.fillRect(table.xMin, table.yMin, width, height)
context.fillStyle = surfaceGradient
context.fillRect(table.xMin + railInset, table.yMin + railInset, width - 2 * railInset, height - 2 * railInset)
context.strokeStyle = 'rgba(26, 70, 88, 0.48)'
context.lineWidth = railBevelWidth
context.strokeRect(table.xMin + railInset, table.yMin + railInset, width - 2 * railInset, height - 2 * railInset)
```

- [ ] **Step 2: Refine dynamic piece contrast without persistent particle work**

Use distinct cobalt/cyan and coral mallet accents with both hue and luminance/rim differences. Give each mallet a dark outer rim, restrained inner highlight, and small crisp shadow. Give the puck a bright warm-white center and two thin contrasting rims. Keep all radii visual-only; do not change `config.mallet.radius` or `config.puck.radius`.

- [ ] **Step 3: Add reduced-motion and high-contrast-safe cue styling**

Keep the score cue brief and small. Under `@media (prefers-reduced-motion: reduce)`, remove its animation and transition while preserving the text and contrast. Ensure focus outlines remain visible against the new board/surround colors and the cue never covers the puck.

- [ ] **Step 4: Compare screenshots at desktop and narrow widths**

Use Ardia at one desktop width and at 390 CSS pixels. Verify rail and goal proportions, puck visibility, score wrapping, control placement, and keyboard focus. Expected: no horizontal overflow and no text, board, or effect competing with the puck. Do not claim physical-touch or screen-reader validation from viewport emulation.

## Task 5: Verify the visible Duel entry and finish the UI checkpoint

**Files:**
- Modify only if needed: `shared/catalog.mjs`, `client/src/App.jsx`
- Modify: `RESUME.md`
- Modify: `IMPLEMENTATION_PROGRESS.md`

- [ ] **Step 1: Check the healthy local home route for the Duel entry**

Start the local client and, if the route requires it, server with the existing root scripts. Confirm whether the `air-hockey-duel` solo item is visible and opens the Canvas. If the healthy home route still omits it, use the existing catalog ID and route mapping to add the smallest visible solo entry; do not alter the existing `air-hockey` entry.

- [ ] **Step 2: Run full verification**

Run: `npm run test:air-hockey-duel`, `npm test`, `npm run lint`, `npm run build`, and `git diff --check`.
Expected: all focused tests, full tests, lint, build, and whitespace checks pass. Report any unrelated full-suite integration failure and retry separately.

- [ ] **Step 3: Record actual visual, accessibility, and device evidence**

Update `RESUME.md`, `IMPLEMENTATION_PROGRESS.md`, and the Duel controls documentation with the route, viewport, event, reduced-motion, and input checks actually performed. Keep physical touch, screen-reader behavior, hidden-tab recovery, and complete-match play marked open if not exercised on their real targets. Leave all files uncommitted.

## Execution order

Run the smoothness plan before this plan because both plans modify `AirHockeyDuel.jsx` and the cached rink renderer. Do not run tasks from the two plans in parallel. Finish and review one task before beginning the next.
