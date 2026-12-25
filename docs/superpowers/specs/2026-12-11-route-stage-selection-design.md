# Route, stage, and difficulty selection design

**Status:** Conversational design approved; pending review of this spec before implementation.
**Date:** 2026-12-11

## Goal

Let players choose a starting stage and route length before starting games with a discrete staged route, and choose a game's existing difficulty setting before play. These are separate controls with game-specific meanings; games without the corresponding concept do not get a fabricated selector.

## Current context

Air Hockey, Coin Maze, and Traffic Jam each run a seeded, three-tier route. Their shared or related rules currently create a full route from tier 1 through tier 3. Air Hockey and Traffic Jam use `shared/staged-run.mjs`; Coin Maze has its own timed route lifecycle. Multiplayer variants are hosted in room lobbies and use server-authoritative run creation. Traffic Jam already offers 6×6, 7×7, and 8×8 boards. Minesweeper already offers Easy and Medium before the first reveal.

## Scope and per-game applicability

- **Air Hockey:** choose starting tier 1–3 and route length from that tier through the last tier.
- **Coin Maze:** same starting-tier and route-length choices.
- **Traffic Jam:** same route choices, plus its independent 6×6 / 7×7 / 8×8 board-size difficulty.
- **Minesweeper:** retain its existing Easy / Medium choice before the first move; it has no route or stage-length control.
- **Other games:** do not add stage or route selectors just because a game has rounds, clue reveals, or an endless loop. In particular, Cards Against Humanity has no levels/stages, and Bandle's instrument-reveal steps are clues within a song, not levels for this feature. Do not invent a difficulty scale when the game has none.

The same rule can be applied to future implementations: provide only controls backed by real game progression or an existing, clearly defined difficulty setting.

## Player flow and behavior

### Solo staged routes

- The route setup screen appears before a new run. Defaults preserve current behavior: start at tier 1 and play all three tiers.
- **Start stage** is the tier (1, 2, or 3), not a particular puzzle. The run's seed continues to select a puzzle from that tier's existing puzzle bank.
- **Stages to play** is the number of consecutive tiers to complete, beginning at the selected tier. With zero-based `startStage`, `routeLength` must be an integer from 1 through `3 - startStage`; it never wraps. For example, starting at tier 2 (`startStage: 1`) permits lengths 1 or 2; tier 3 permits only length 1.
- Changing the start tier clamps the chosen length only if it would extend beyond tier 3. An initial setup defaults to the maximum available length.
- A run's clock and route result cover only the selected tiers. Skipped tiers are not completed or scored. UI status separates original tier from route progress, for example `Tier 2 / 3 · Route 1 / 2`.
- Route settings are frozen for a run. A saved run resumes with its saved settings. Abandoning an unfinished run explicitly opens setup, but its save remains in local storage until a replacement route is started; reloading before then restores the existing run. The existing one-saved-run-per-game behavior remains; starting the replacement overwrites that save.

### Difficulty

- Difficulty stays game-specific and separate from start stage and route length.
- Traffic Jam keeps board size as an independent setting, available before solo start and in the multiplayer lobby.
- Minesweeper keeps its current Easy / Medium selector available before the first reveal. No route fields are added to it.

### Multiplayer

- In Air Hockey, Coin Maze, and Traffic Jam lobbies, the host chooses the start tier and route length before starting. Traffic Jam's board size remains an additional independent choice.
- All participants receive the lobby's selected settings. The server validates and freezes those settings when the match starts; competitive players and cooperative teams use the same route configuration and seed.
- Live progress and standings distinguish original tier from progress through the selected route (for example, `Tier 2 / 3 · Route 1 / 2`). A match finishes when the selected final tier is complete.
- Non-hosts cannot change settings. Settings cannot be changed after the match begins.

## Run data, replay, and records

- New staged runs persist the selected starting tier and route length in addition to their seed and puzzle IDs. Internally, `startStage` and the existing `stage` field are both zero-based; `stage` is the offset within the selected route. The UI displays the one-based tier as `startStage + stage + 1`, and the one-based route position as `stage + 1`.
- Puzzle IDs in a new run represent the selected consecutive tier segment. Route creation remains deterministic for a given seed, game, tier, and (for Traffic Jam) board size.
- Shared rules validate that the start tier is within the available tiers and that route length is a positive integer that does not exceed the tiers remaining. Server actions use the same validation for multiplayer options.
- Legacy runs without route settings restore as `startStage: 0`, `routeLength: 3`; their zero-based `stage` remains a route-relative offset. Restoration preserves the original seed, all three puzzle IDs, and action replay. New run formats must not invalidate these saves.
- Per-puzzle best times remain keyed to the puzzle. A completed route's total is `finishedAt - startedAt`; route-best totals are partitioned by game, start tier, route length, and Traffic Jam board size so different challenges are not compared. Coin Maze retains its current elapsed-time semantics, including time spent resetting after a catch.
- Existing full-route records map only to the equivalent defaults: Air Hockey and Coin Maze start at tier 1 with length 3; Traffic Jam starts at tier 1 with length 3 on its default 6×6 board. Keep the existing game-record and legacy keys as the default configuration; custom stage/length combinations and Traffic Jam's 7×7/8×8 sizes use separate totals. Legacy totals are never reused for a non-default route.

## Implementation boundaries

- Add a reusable route-setup control for the shared start-tier / route-length behavior; retain each game's own labels, difficulty controls, and presentation.
- Extend the shared staged-route contract and adapt Coin Maze's route lifecycle without changing its timed chaser behavior.
- Extend the existing game-specific multiplayer lobby options and server validation rather than adding a universal setup wizard for unrelated games.
- Do not change the game catalog structure, CAH rules, Bandle clue behavior, general round counts, licensed A Dark Room source, or unrelated OpenFront work. This change does not add multiplayer to Minesweeper; its existing solo difficulty remains a pre-play choice.

## Validation plan

Use test-driven development: add focused failing tests before implementation, then make the minimal changes needed to pass them.

1. Shared route-rule tests: default full-route behavior; each start tier; valid route lengths and invalid combinations; stage advancement and finish at the selected endpoint; reset/replay behavior; deterministic puzzle selection; and restore of both new and legacy saves without changing their puzzle sequence.
2. Best-time tests: keep existing full-route bests visible only for tier 1 / length 3 (and 6×6 for Traffic Jam); isolate custom routes and other board sizes; retain per-puzzle records.
3. Game-specific rules tests: Coin Maze timed pursuit still advances and ends correctly for a selected route; Traffic Jam difficulty remains independent of route settings and validates board size.
4. Multiplayer tests: host-only options; rejection of invalid settings; selected settings copied into authoritative runs; and consistent settings in competitive and cooperative modes.
5. UI checks: setup controls appear before a new solo route and in multiplayer lobbies, expose only valid lengths, preserve active-run settings, and remain usable at a 390px CSS viewport in the in-app Chromium browser.
6. Run the repository's applicable checks: `npm test`, `npm run lint`, and `npm run build`. Passing these does not establish that gameplay works; manually verify selected-stage play and multiplayer route setup in the in-app Chromium browser.

## Acceptance criteria

- Players can start Air Hockey, Coin Maze, and Traffic Jam at any supported tier and choose a valid route length from that point; starting at tier 2 with length 2 plays tiers 2 and 3 and finishes at tier 3.
- Default settings preserve the current three-tier route behavior.
- Route completion, elapsed time, saved-run restoration, and best-time comparison use the selected route configuration correctly.
- Multiplayer host settings are server-validated and applied consistently to the match.
- Traffic Jam board size and Minesweeper difficulty remain independent, pre-play choices.
- CAH, Bandle, and games whose progression is only rounds, clues, or endless play receive no stage picker.
- Existing route saves and default route records remain usable; legacy totals are associated only with matching default route settings. Route labels clearly distinguish original tier from route position.
