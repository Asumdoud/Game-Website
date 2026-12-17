# In-site focus pause for solo and bot games

**Date:** 2026-12-17
**Status:** Design for owner review

## Goal

When the browser window loses focus or the document becomes hidden, pause the active in-site solo game or one-human-versus-bots game completely. On return, keep it paused until the player explicitly chooses **Resume**. Focus loss must not alter an already-manually-paused game's state.

“Pause completely” covers gameplay clocks and deadlines, movement and simulation loops, bot turns, game audio, and game animations. It is not satisfied by hiding a game or pausing only its visible clock.

## Confirmed scope and behavior

- Detect both `window.blur` and `document.visibilitychange` to hidden.
- A focus-loss event pauses an active solo game or a CAH game with exactly one human player. The shared focus-paused state remains set when focus returns; a Resume action is required.
- Resume is available only while the document is visible and the window is focused. If the player switches away again, pause immediately.
- Preserve manual pause state. A game that was already paused does not start when the focus gate is cleared.
- Block game input and automatic progression while focus-paused.
- Pause server-authoritative time and bot progress for eligible solo/bot sessions as well as local client activity. Do not optimistically clear the pause if the server has not accepted Resume.
- If a server pause/resume request fails, remain locally gated and display an error; do not silently continue the client.
- A navigation/session change must not carry a stale pause gate into another game.

### In scope

- In-site solo games: Block Blast, Word Hunt, Coin Maze, Air Hockey, Traffic Jam, Songless, Bandle, Rhythm Plus, Snake, Minesweeper, and Daily Five.
- CAH practice and active CAH games with one human player and optional bots.
- The local UI and game assets needed to implement and verify these behaviors.

### Out of scope

- A Dark Room, per the owner's clarification.
- OpenFront, which is launched as a separate app/tab.
- Live games with more than one human player, including rooms that also contain bots. Their server-authoritative game clocks and turns continue independently of one player's focus.
- Reworking game rules, scores, saved-run formats, or multiplayer fairness.

## Architecture

### Shared focus-pause lifecycle

The Game Website shell owns the browser focus/visibility lifecycle and exposes a shared pause state to the active game. The active route and session determine eligibility: an in-site solo game is eligible; a CAH session is eligible only when it has exactly one human player. The hub and ineligible live-human rooms do not show a pause gate.

An eligible active game transitions from running to focus-paused when either focus-loss signal occurs. Returning to the page does not clear the state. An accessible pause gate offers **Resume**, which clears the shared state only after any required server acknowledgement. If the game route or session changes, discard the old session's gate.

The shared state is separate from a game's own manual pause state. Game adapters consult the shared state to suspend execution without toggling a manual pause/play flag.

### Game adapters

Each active solo game must honor the shared state in the code that owns its progress:

- Freeze simulation intervals, animation frames, movement, and input handling.
- Stop game audio and prevent autoplay or round transitions while paused.
- Suspend elapsed clocks and countdowns. On resume, shift local time anchors or deadlines by the paused duration so away time is not counted. Persist adjusted anchors where the run is saved.
- Freeze game-specific CSS animations while paused.
- Keep manually paused or finished runs in their existing state.

Existing copy that says a solo clock or chaser continues while the page is away must be updated to describe the new pause behavior.

### Server-authoritative games

- **Bandle solo:** add pause/resume operations to the existing solo-session API. Store the remaining gameplay deadline while paused and restore it on Resume. Do not transition the round to reveal while a valid focus pause is active.
- **CAH with one human:** add an authorized focus-pause action for the sole human player. `cardsTick` must not advance bots while paused. Preserve the remaining bot delay and restore it on Resume. Reject this operation for sessions with multiple human players.

The existing Bandle two-hour session expiry remains an infrastructure cleanup cap, not a gameplay clock; a session abandoned beyond that cap may still expire.

## Errors and recovery

Client-only games remain paused until an explicit Resume click. For server-backed games, a pause request failure is surfaced and the client stays gated, but server-side progression cannot be guaranteed to stop until the server receives the request. A Resume request failure keeps the game paused, allowing the player to retry rather than leaving client/server state inconsistent.

No pause or resume action is sent for a live-human multiplayer room. The server independently validates eligible CAH pause actions so a client cannot pause a match with other human players.

## Verification

- Unit-test the shared focus state for blur, hidden visibility, focus return, explicit Resume, repeated focus loss, and route/session reset.
- Test game adapters for paused clocks/deadlines, local movement/simulation suspension, input blocking, and preservation of manual pause.
- Test Bandle solo pause/resume deadline handling, including that a paused round cannot expire from gameplay time alone.
- Test CAH so bot ticks stop while an eligible session is paused, resume with the saved delay, and reject pause requests when multiple humans are present.
- Run the applicable unit/integration tests, `npm run lint`, and `npm run build`.
- Do not run Safari checks. Record browser gameplay/UI behavior as unverified unless covered by automated tests; a passing build is not evidence of gameplay correctness.

## Implementation boundary

Expected changes are limited to the Game Website's focus-pause lifecycle, adapters for the in-scope games, the Bandle and CAH server rules/API paths, focused tests, and project checkpoint/matrix records. Do not modify the A Dark Room vendored source, OpenFront, unrelated worktree changes, or media.
