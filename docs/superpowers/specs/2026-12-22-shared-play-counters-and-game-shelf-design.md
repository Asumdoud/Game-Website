# Shared Play Counters and Game Shelf Design

**Date:** 2026-12-22
**Status:** Approved; implementation has not started.

## Goal

Reorganize the home shelf into three mutually exclusive sections and display a
shared, persistent play count on every game card. A count represents one
started solo run or one started multiplayer session, not a card visit, menu,
lobby, player, refresh, or reconnect. OpenFront is external to the hub, so its
counter records outbound launch-link clicks and must be labelled as a launch
count.

## Existing constraints

- The React/Vite client uses the catalog in `shared/catalog.mjs`; `App.jsx`
  currently combines multiplayer cards, one OpenFront card, and solo cards in
  one grid. Its current category filtering derives membership from overlapping
  `multi` and `solo` flags.
- Multiplayer rooms and their authoritative starts are handled by the
  single-process Socket.IO server in `server/index.js`. Songless Live starts
  when its room is created; other multiplayer rooms start when the host's
  accepted `start` action leaves the lobby.
- Bandle solo starts through `POST /api/bandle/solo/start`.
- The club access middleware is registered before the regular game APIs.
  Production requires a club session; API responses should be private and
  uncached.
- Existing session and push persistence use atomic JSON-file replacement.
  Deployment notes require a persistent volume for durable files and one
  backend instance. The counter file will live beside the configured
  `CLUB_SESSION_FILE`, so it reuses that volume without a new provider,
  dependency, or environment setting. Durability is guaranteed only when
  `CLUB_SESSION_FILE` points at persistent storage. The documented one-instance
  constraint applies; shared-file writes across multiple backend instances are
  not supported.
- Existing local game progress remains local. It is not used for play counts.

## Shelf design

Use explicit section membership instead of inferring it from `solo` and `multi`
capabilities:

1. **Solo** — solo catalog cards other than Bandle, Rhythm Plus, and A Dark
   Room.
2. **Multiplayer** — multiplayer catalog cards other than Bandle.
3. **Special** — Bandle's existing solo and multiplayer cards, OpenFront,
   Rhythm Plus, and A Dark Room.

Bandle's solo and multiplayer cards remain separate so their existing modes,
routes, and actions are preserved. Every card entry belongs to exactly one
section. OpenFront remains an external-app card with both solo and multiplayer
capabilities.

The filters are **All**, **Solo**, **Multiplayer**, and **Special**. “All”
shows all non-empty sections. A selected section filter shows only that
section. Search applies to name, description, and reference text; sections
with no results are omitted. An accessible status reports the result count.

Each section is a labelled section with a visible heading. Cards use explicit
text for their category and a distinct section treatment. Multiplayer and
Special have different theme-aware colors; badges/headings remain visible so
color is not the only signal. The existing responsive grid is retained and
adjusted to avoid overflow at narrow viewport sizes.

Each card has a text footer of `Plays: N`, including zero. OpenFront instead
shows `Launches: N`, with supporting text that the count measures outbound
clicks and cannot observe a match inside OpenFront.

## Counting semantics

The counter key is the existing shelf card ID. This keeps separate solo and
multiplayer cards independently countable, including the two Bandle cards.
Every accepted event has a unique event ID and increments only once for the
pair of card ID and event ID.

### Solo starts

Clients report a new event only at an actual start boundary, with one event ID
for that run. Starting another run creates a new ID. Restoring an existing run,
refreshing, or resuming does not produce a new event.

- Games with an explicit start action report after that action successfully
  creates or begins a run.
- Breakout reports when the ready board is first launched by Serve ball or
  board input. Resetting to a ready board is not itself a start; a later launch
  begins the next counted run.
- Daily Five reports on the first valid accepted guess for that day. Opening
  the puzzle, submitting invalid input, and later guesses in the same daily
  puzzle do not count.
- Snake reports on the initial Play/Space/button/board-click transition into a
  new run, but not when resuming a paused run. Mode/food-count changes prepare
  a new run but do not report until one of those start actions occurs.
- Minesweeper reports on the first actual reveal of a new board, not on flag
  mode, flags, difficulty changes, or opening the game page.
- Rhythm Plus reports after audio playback successfully begins, or after
  recording successfully begins. Pause/resume does not count as another run.
- Bandle solo reports after its server start endpoint has created the session.
- A Dark Room shows an explicit entry action after the shelf card is opened;
  the embedded game is loaded only on that action. Refreshing the hub or opening
  the card alone does not count.

### Multiplayer starts

The server records one event after an accepted room start transition, regardless
of player count. Room creation, joining, lobby configuration, failed starts,
reconnects, and actions received after the match has started do not count.
Returning to the lobby and successfully starting another match creates a new
counted session. Songless Live is counted once when its validated room creation
immediately starts its first round; later rounds within the same session do not
count again.

### OpenFront

The card's outbound launch-link click reports one launch event. The hub does
not claim to know whether the external application successfully loads or
whether a match starts there.

## Persistence and API

Add a small server-side play-count store using the existing JSON-file pattern.
The file contains validated per-card totals and processed event IDs. Reads and
writes are server-side; atomic replacement prevents partial files, and a new
store instance reads the same totals after process restart.

Expose:

- `GET /api/play-counts` — returns all known card IDs and their counts with
  `Cache-Control: private, no-store`.
- `POST /api/play-counts/:gameId/start` — accepts a bounded JSON event ID,
  validates the card ID and same-origin request, and returns the resulting
  count. Repeating the same ID for the same card returns the existing count.

Both routes remain behind the club access middleware. Multiplayer transitions
and Bandle solo start call the same server-side store directly because those
start boundaries are authoritative on the server. Client-originated solo and
OpenFront events use the API.

Missing count files initialize to zero. Malformed data or a failed write must
not be silently reset or replaced with a fabricated browser value. The API
returns an error without changing the displayed count; gameplay continues
without a browser-local fallback. The server logs failed internal count writes.
When a client retries an event, it must reuse the original event ID.

The JSON event-ID set grows with counted starts. This is acceptable for the
current private, single-backend game club and avoids expiry windows that could
allow a sufficiently late retry to double-count. A managed store is a future
option if the app needs multiple backend instances or substantially higher
volume.

## Verification plan (TDD)

Add tests before implementation and make each test fail first:

- **Store:** initial zero totals; one increment; duplicate and concurrent
  duplicate requests; independent IDs/cards; restart persistence; malformed
  file and unwritable-file behavior.
- **API/access:** authorized reads and writes; rejected unauthenticated,
  invalid-origin, unknown-card, and malformed requests; no-store headers;
  duplicate retries return the original count.
- **Multiplayer:** creating/joining/configuring/reconnecting in a lobby do not
  increment; a valid server start increments once across all players; failed
  or duplicate starts do not increment; a new start after return-to-lobby
  increments again; Songless Live creation increments once.
- **Solo start hooks:** each explicit solo start counts once; opening a card,
  entering a setup/lobby, restoring, pause/resume, and refresh do not count.
  Include Breakout's first serve, Daily Five's first valid guess, Snake's
  Play/Space/button/board-click start, and the special Minesweeper, Rhythm Plus,
  Bandle, and A Dark Room boundaries.
- **OpenFront:** the outbound click increments `launches`; opening the card,
  refreshing, or returning from the external application does not.
- **Shelf:** each card appears in one section; filters and search produce the
  expected sections; section labels and the OpenFront launch label are present.
- **Responsive/accessibility:** verify headings/labels and card layout at
  narrow, medium, and desktop widths with Chromium. Do not run Safari QA.

Client-side tests are invoked directly with `node --test` because the client
workspace has no test script. Then run the focused tests, `npm test`,
`npm run lint`, `npm run build`, and `git diff --check`. Review the full diff
and all callers for start timing, idempotency and race behavior,
authentication, storage failures, theme contrast, accessible labels, and
mobile overflow. Do not push, merge, deploy, or modify Jellyfin media.
