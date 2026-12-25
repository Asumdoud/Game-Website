# Resume checkpoint — main integration

## Local work integration — in progress — 2026-12-24

The isolated worktree is `codex/local-work-integration`, based on `origin/main` at `bdb3bb2`; merge parent `a5c0347` brings in all seven local-only commits. The original checkout remains the source of its staged, unstaged, and untracked work, and its local `main` still points to `a5c0347` (`ahead 7, behind 20`). The confirmed 3,124 OpenFront duplicates and five stray `* 2` files were removed from the original checkout at the owner’s direction. The unmatched `openfront/resources/flags/USA 1777.svg` remains preserved and untracked. Generated `server/club-play-counts.json` and `.DS_Store` are not staged. No unmerged index entries or merge markers remain.

**Verification (2026-12-24, combined worktree):** focused overlap/theme/startup/A Dark Room tests — **118/118 passed**; `npm test` after review fixes — **359 passed, 0 failed, 2 skipped (361 total)**; focused Air Hockey queue test — **11/11 passed**; `npm run lint` — exit 0; `npm run build` — passed, 2,341 modules, with existing large-chunk advisories for `index` (556.89 kB) and ENABLE2K (2,047.81 kB). `localhost:5175` was confirmed to run Vite from this worktree. Chromium captured `/` at **1176×896 CSS px / DPR 2**, White palette, with no horizontal overflow or connection alert. All 22 refreshed theme previews are **2352×1792 px** and decoded in the picker. After capture, the Vite and backend dev processes exited with SIGTERM at the harness’s 600-second timeout; no listeners remain on ports 5175 or 3001. A new narrow-viewport check/capture for this combined tree is pending: the in-app browser API has no resize control and `cua-driver status` reports that its daemon is not running. Earlier theme-stage mobile evidence is recorded below; this integration pass does not claim a new mobile check.

The read-only review found and the working-tree fix addresses three items: Air Hockey now clears only the still-pending move after a definitive room-action rejection while preserving ambiguous timeouts; tests cover definitive, uncertain, and stale acknowledgements; and the route-stage plan/spec plus CAH draft use the in-app Chromium workflow instead of Safari. The focused test first failed on the missing acknowledgement helper, and the stale-ack test first failed before its helper was added; the final focused test and full suite pass. The scoped follow-up review reported no actionable issues.

The integration merge is committed locally as **`7eff2f3`**, with parents `bdb3bb2` (`origin/main`) and `a5c0347` (the local history containing all seven source commits). After refreshing `origin`, `origin/main` remained at `bdb3bb2`; no remote `codex/local-work-integration` branch existed. The final review covered **95 intended files**, and cached/uncached diff checks passed before commit. The unmatched `openfront/resources/flags/USA 1777.svg` and generated `server/club-play-counts.json` remain untracked and excluded; `.DS_Store` files were not transferred. No push, PR merge, deployment, or Jellyfin change has occurred. Next: push `codex/local-work-integration`, open a PR, and merge after remote verification under the owner’s authorization.

## Shared Play Counters and Game Shelf — implementation setup — 2026-12-23

The owner approved the shared play-count and exclusive shelf design, clarified the Snake fresh-start actions, and chose subagent-driven execution. The implementation plan is `docs/superpowers/plans/2026-12-22-shared-play-counters-and-game-shelf.md`; the approved spec is `docs/superpowers/specs/2026-12-22-shared-play-counters-and-game-shelf-design.md`. Work is isolated at `/Users/sgranados/.local/share/opencode/worktree/6be1b8/shared-play-counters-2026-12-23` on `codex/shared-play-counters`, based on `c4a944a`.

**Current state (2026-12-24):** Tasks 1–9 are implemented on `codex/shared-play-counters`. Task 7 is `a1b1c67`; Task 8 is `dd83573` (`feat: count implicit and special game starts`); Task 9 is `d2fa91a` (`feat: group shelf and show shared play counts`) plus fix `e0c50bb` (`fix: prevent stale play-count refreshes`). Task 9’s scoped review is clean. Task 8 covers the approved implicit/special boundaries, saves Daily Five event IDs, and preserves Bandle’s original ID, mode, and filters after an ambiguous start failure. Task 9 adds grouped sections, filters, search status, accessible count labels, and API-backed count refresh on hub entry/return; the fix guards against stale refresh responses.

Task 10’s verification is partial. A browser-discovered Fermi lobby-return crash came from the generic handler calling the Cards-only wager-refund helper. The approved narrow fix now calls it only for Cards rooms; a real Socket.IO regression proves Fermi can return to lobby and count only the next accepted start. The focused Task 10 suite passed 41, failed 0, skipped 1; `npm test` passed 324, failed 0, skipped 2; lint and `git diff --check` passed; build passed with the existing large-chunk advisory (2,330 modules). Chromium checks at 1176 CSS px verified all 29 cards, three sections, visible footers, distinct Special styling, and no horizontal overflow in light and dark themes. Start boundaries were exercised for Fermi solo/multiplayer, Breakout, Air Hockey Duel, Block Blast, Word Hunt, Coin Maze, Air Hockey, Traffic Jam, Daily Five, Snake, Minesweeper, A Dark Room, and the OpenFront launch click. Bandle has no songs without `GAME_ARCHIVE_ROOT`; actual Songless and Rhythm Plus playback starts were not exercised. The 390px, 768px, and 1280px viewports and full gameplay completion remain unverified. Exact evidence is in `.superpowers/sdd/2026-12-22-shared-play-counters-and-game-shelf/task-10-report.md`.

The Bandle archive-dependent tests remain skipped without `GAME_ARCHIVE_ROOT`. PR #29 was merged into `origin/main` at `bdb3bb2`; the shared play-counter and game-shelf implementation is now the remote baseline for this integration. The remote Breakout follow-up (`695b7be`) is integrated in `fbc9ddc`, and the Fermi lobby-return fix is committed as `f3f022e`.

PR review found three count-boundary defects. Air Hockey Duel now counts only the accepted `ready → playing` Start transition; Restart no longer reports. Bandle's solo-start API now returns `playCountRecorded`, keeps the pending event ID until that is true, and exposes a retry control that reuses the same event/session. Changing audio mode is gated until the pending count is saved, so a fresh run receives a new event ID. Regression tests verify failed-write responses and same-session recovery, pending-ID retention, and the audio-mode gate. Focused boundary/count/Bandle API tests passed 24/24, Duel tests 98/98, full suite 324 passed/0 failed/2 skipped, lint/build passed, and `git diff --check` passed. The review's Breakout server-crash finding is already present on `origin/main` and is not introduced by this PR; it remains out of scope here.

**Next:** commit and push the Bandle retry/mode-change fix, obtain a scoped re-review, wait for the updated Cloudflare check, then merge PR #29 under the owner's existing approval. Preserve local `main`; no Safari QA or Jellyfin-media change. The 390px, 768px, and 1280px layouts, Songless/Rhythm Plus playback starts, Bandle browser start without archive, Songless Live room creation, and full gameplay loops remain unverified. Do not claim full gameplay from start-boundary checks.

## Shared theme palette chooser — implemented; desktop/mobile QA complete — 2026-12-24

- Added all 22 Wish Shelf palette choices plus **Use device theme**. The browser-local `afterhours-theme` choice migrates prior `light`/`dark` values; device mode resolves to White for a light system preference and Tokyo Night for dark. The five-card carousel has wraparound arrows, touch-pointer swipe handling, Enter selection, Escape close, and no visible theme button. Shared tokens apply to the club root and same-origin A Dark Room iframe; login and Pages startup HTML bootstrap the saved palette before first paint.
- Fixed a mobile cascade collision by portaling the native dialog to `document.body`. Before the fix, the header’s `.club-controls button` 44px rule also matched carousel slides at 390px; after the fix, Chromium measured the centered slide at **335.4×188.7 CSS px** (16:9), with no horizontal overflow.
- All 22 `client/public/theme-previews/<theme-id>.webp` files are actual main-app `/` screenshots, captured palette-by-palette at **1176×896 CSS px / DPR 2** and **2352×1792 image px**. Chromium decoded all 22. Device mode reuses its resolved palette’s screenshot.
- Browser checks: desktop main page at **1176×896 CSS px / DPR 2**, scrolled to top, no horizontal overflow; desktop picker centered preview **823.2×463.0 px** and portaled to `BODY`. At **390×896 CSS px / DPR 2**, the home page and picker had no horizontal overflow. `T`, editable-search exclusion, arrows, previous/next controls, Escape, synthetic touch-pointer swipe, Enter selection and persistence across reload were exercised. Tokyo Night was selected/persisted, then the original White choice was restored; no theme button was visible when closed.
- Verification: focused theme/login/startup/A Dark Room command — **45/45 passed**; `npm test` — **339 passed, 0 failed, 2 skipped (341 total)**; `npm run lint` — exit 0; `npm run build` — passed, **2,338 modules**, with the existing >500 kB chunk advisory; `git diff --check` passed before this checkpoint edit.
- Limitations: backend `localhost:3001` was unavailable, so live login/startup-page rendering could not be checked; their palette bootstraps are covered by passing tests. The transient connection alert was hidden only in the browser capture session; offline room/roster status remained. Physical touch and assistive-technology use remain untested. No Safari QA, commit, push, merge, deployment or Jellyfin change.
- **Next:** no theme-picker code or screenshot work is pending. If the backend becomes available, visually check the login/startup screens. Continue the broader unfinished game scope from `docs/requirements.md` and `IMPLEMENTATION_PROGRESS.md`, preserving unrelated work.

## Traffic Jam motion and pause behavior — 2026-12-22

Traffic Jam now interpolates legal vehicle moves over 320 ms while keeping board positions, collision checks and move authority discrete. Rapid moves wait for their ordered authoritative revisions; input remains disabled during animation, pending actions, pause or stale state. Dragged cars settle from the fractional pointer position. Reduced-motion transitions apply immediately. Solo Pause/Resume and background auto-pause are replayable and exclude paused time; race pauses affect only that player, co-op pause is shared, and a backgrounded room client pauses only its local animation and snaps to the current board on return.

Final review caught room action errors being collapsed to a definitive rejection, which could unlock a move before the authoritative state arrived. Uncertain acknowledgements and stale-board errors now stay locked until a fresh snapshot arrives (including a same-revision snapshot after reconnect); definitive rejections still unlock. The regression test first failed because the pending-snapshot helper was absent, then passed after implementation.

Verification: focused motion/background/best-time/staged-route/Traffic Jam/Air Hockey/Coin Maze suite passed 56/56; `npm test` passed 337, failed 0, skipped 2 (339 total); `npm run lint` passed without warnings; `npm run build` passed with the existing large-chunk advisories (index 540.41 kB, Enable2K 2,047.81 kB); `git diff --check` passed.

Current pause and animation UI, real browser background/resume behavior, reduced-motion runtime, physical touch, keyboard-focus navigation and hosted play remain unverified. The review finding is covered by a regression test and the full checks below; no live UI verification was done. No Safari QA, commit, push, merge, deployment or Jellyfin change. Remaining Traffic Jam fidelity gaps are in `docs/REFERENCE_FIDELITY.md`; preserve the wider project backlog and unrelated work.

## Coin Maze first-input timing and buffered movement — 2026-12-22

Play now leaves a new run dormant: invalid directions do not start elapsed time or pursuit, and the first legal slide starts both immediately. Movement is accepted on a 100 ms cadence matching the runner transition. Arrow/WASD, buttons, and swipes share a FIFO buffer; each queued move is checked against the latest board. Room inputs wait for authoritative revision updates, retry a definitively rejected stale co-op action only against fresh state, and are cleared rather than replayed after an ambiguous timeout. User reset, stage change, disconnect, and hidden-tab handling clear queued input. Version-one solo saves retain their original 250 ms movement timing and replay path.

TDD: the observable-buffer test first failed because subscriptions were absent, then passed after the buffer published state changes. Review caught a reset-state retry that could remain queued without a movement timestamp; its regression test first failed because no drain-readiness rule existed, then passed after released queued moves were scheduled independently of `lastMoveAt`. `node --test server/coin-rules.test.js` passed 17/17; `node --test server/coin.integration.test.js` passed 1/1. Final standalone `npm test` passed 337, failed 0, skipped 2 (339 total). `npm run lint` passed without warnings. `npm run build` passed (2,334 modules; existing chunk advisories for index at 540.09 kB and Enable2K at 2,047.81 kB). `git diff --check` passed after code and checkpoint edits.

Intermediate full-suite runs reported unrelated transient failures: one run flagged the Air Hockey rules and Daily Five tests, both of which passed individually; another run concurrent with lint/build hit `server/traffic.integration.test.js:115` before the second socket received a broadcast. Traffic integration passed 2/2 alone and a subsequent standalone full suite passed. No Traffic Jam code was changed.

Gameplay/UI, screen-reader, physical-device, hosted and exact visual/animation parity checks remain unverified; a passing build does not establish gameplay. No Safari QA, deployment, push, merge or Jellyfin change. No pending Coin Maze implementation decision; continue the broader project backlog below.

## Tomb of the Mask rename and buffered input — 2026-12-22

Renamed the visible sliding-maze title in the solo and room catalog/UI to **Tomb of the Mask**, including active/finished headings, lobby copy, instructions and accessible board/control names. The internal `air-solo` and `air-hockey` IDs, room action/mode IDs, route-best ID and `afterhours-air-run-v1` / `afterhours-air-best` storage keys remain unchanged; Air Hockey Duel is untouched. The Play Daily source reference remains as attribution metadata.

Quick discrete arrow/WASD presses now queue during puck movement and drain after the authoritative revision and visual transition. Each direction is rechecked against the latest shared rules; blocked moves are discarded, stale co-op moves can be retried against the new board, input while disconnected is dropped, and an authoritative reset clears queued/in-flight state. A monotonic reset counter in the authoritative run snapshot detects a reset even if a later move arrives before the next client render; version-one saves reconstruct it from their validated replay log. No room identifiers, server collision checks or room authority were weakened. Tomb of the Mask movement/animation parity is unverified; only input feel informed this work, and no reference code or art was copied. No in-game pause control was added; the existing saved run still resumes after reload/re-entry.

Verification: `npm run test:tomb-of-the-mask` — 19/19; `npm test` — 337 passed, 0 failed, 2 skipped (339 total); `npm run lint` — exit 0 with no warnings; `npm run build` — passed (2,334 modules; existing >500 kB advisories for index and Enable2K); `git diff --check` — passed. Intermediate full-suite runs reported failures in unrelated Daily Five and Coin Maze tests; each passed when rerun alone, and the final full suite passed.

No browser/gameplay, screen-reader, physical-device or hosted verification was performed. No push, merge, deployment or Jellyfin media change. No pending Tomb of the Mask decisions; broader project work remains at the prior backlog/checkpoint.

## Block Blast preview alignment — 2026-12-22

Updated the floating piece ghost to use the mapped board anchor and the measured viewport rectangle of the first board cell. The preview now follows the actual cell origin and rendered cell width/height, including borders, panel offsets, scrolling, responsive resizing, and axis-aligned CSS scaling. Portaling the ghost to `document.body` keeps its fixed viewport coordinates independent of transformed ancestors. Pointer clicks/taps now resolve their own client coordinates with the existing mapping (so a tap does not depend on a preceding pointer-move); keyboard activation keeps its selected anchor. Placement validity rules, board bounds, drag release mapping, and action payloads are unchanged. Pointer capture, release, cancellation, touch, and keyboard paths were reviewed; no live UI/device gameplay was performed.

TDD: both coordinate regressions first failed because their helpers were absent, then passed after implementation. `node --test server/tile-fit.test.js` passed 19/19. Latest `npm test` ran 332 tests: 330 passed, 0 failed, 2 skipped. `npm run lint` exited successfully with 8 warnings in `client/src/games/AirHockey.jsx` and `client/src/games/CoinMaze.jsx`; none were in Tile Fit. `npm run build` passed (2,331 modules; existing large-chunk advisories: index 531.13 kB and Enable2K 2,047.81 kB). `git diff --check` passed. An earlier full-suite run had 10 Coin Maze failures while separate Coin Maze edits were in progress; the latest rerun is green.

**Next:** no Tile Fit code action is pending. If live verification is later requested, check mouse drag/hover, touch drag/tap, resize/scroll, and keyboard placement in a non-Safari browser or on a device; do not infer gameplay from the passing build. No Safari QA, deployment, push, merge, or Jellyfin media change.

## A Dark Room no-pause and wake lock — 2026-12-22

Removed the vendored combat pause methods and their obsolete callers; the A Dark Room event engine has no manual pause API or focus/visibility pause listener. The App requests a Screen Wake Lock only while the A Dark Room route is active and the page is visible, releases it on hide/route exit/unmount, and requests again when visibility returns. Unsupported APIs, rejections, release errors, and requests that settle after cleanup are non-fatal. A Dark Room remains outside the shared focus-pause system; no such provider is currently wired in the client source. Wake Lock is best-effort only: unsupported or hidden-tab browser behavior may still throttle execution.

TDD: `node --test client/src/games/adarkroom.test.mjs` passed 9/9 after failing first for the existing pause API and missing wake-lock implementation. `npm test` passed 318, failed 0, skipped 2; `npm run lint` passed; `npm run build` passed (2,330 modules) with the existing large-chunk advisory; `git diff --check` passed. No browser gameplay, long-run combat/endgame, mobile, physical-device, or hosted verification was performed; no Safari QA was run. License and source attribution files were left unchanged.

No pending code decision for this change. Do not infer gameplay from tests/build. Continue the remaining game-list work from the existing checkpoint when requested; A Dark Room long-run and mobile behavior remain unverified.

## Daily Five word validation — 2026-12-22

Daily Five now accepts only five-letter words found in the existing public-domain ENABLE2K data. `shared/daily-five-rules.mjs` keeps the curated answer cycle separate, filters/normalizes the candidate list, validates answers and submitted guesses, and filters saved guesses on restore. Its answer bank now has 220 entries (20 original plus 200 niche ENABLE2K words). The expanded cycle starts 2026-12-23 UTC, preserving the prior day’s answer mapping and saved progress. `client/src/App.jsx` loads these rules only when Daily Five opens; the six-guess flow and puzzle UI are retained, and invalid words show feedback without changing saved progress.

The existing pinned ENABLE2K source and full release notice remain unchanged. Updated `shared/data/README.md`, `THIRD_PARTY_NOTICES.md` and the project README to record Daily Five's use. No new source/licensing decision is pending.

Verification: `node --test server/daily-five.test.js` — 7/7; `npm test` — 333 passed, 0 failed, 2 skipped; `npm run lint` — passed with five warnings in concurrent `client/src/games/CoinMaze.jsx` changes, none in Daily Five; `npm run build` — passed, 2,333 modules. The word data stays in the separately loaded ENABLE2K chunk (473.02 KB gzip); the rules chunk is 1.45 KB gzip. Existing >500 KB build advisories remain. `git diff --check` — passed. Interactive gameplay/UI, physical-device and hosted behavior remain untested; no Safari QA was run.

No push, merge, deployment or Jellyfin media change. Next full-project work remains the existing unfinished game-list/plan work recorded below; no Daily Five input is pending.

## Snake ready-state board click — 2026-12-22

Fresh Snake runs can now start by clicking or tapping the game board. The bubbled section click is accepted only when its target is inside the board and the run is fresh (`tick === 0`, not running, not over, and not an incomplete Blender selection); the action sets running and focuses the board without queueing a direction. Selector/button clicks, paused runs, active runs, and game-over runs do not start through this path. Existing Space/Play, direction-pad, reset, and 130 ms game-loop behavior are unchanged.

TDD: the focused test first failed on the missing board-start action, then passed 6/6 after implementation. `node --test server/snake-interactions.test.js server/snake-rules.test.js` passed 124/124. Fresh `npm test` passed 337 with 0 failures and 2 skipped; `npm run lint` passed; `npm run build` passed (2,334 modules) with the existing large-chunk advisory. `git diff --check` passed after documentation changes.

No browser gameplay, physical-device touch, screen-reader, or hosted verification was performed; tests/build do not prove live click/tap behavior. No Safari QA, deployment, push, merge, or Jellyfin-media change. Broader mode gameplay and parity gaps remain open.

**Next:** continue the existing game-site backlog from the checkpoint below; no additional Snake code stage is planned here. Preserve unrelated work.

## Air Hockey Duel — merged checkpoint — 2026-12-22

Air Hockey Duel is now integrated into `main` alongside Breakout. The merge preserves both the new solo `air-hockey-duel` Canvas route/entry and the existing sliding-key Air Hockey game, plus the merged Breakout fixes. Worktree commit `f421332` carried the deterministic shared physics/controller, five difficulty profiles, opt-in frame profiler, cached premium rink rendering, goal feedback/live region, input cleanup, and controls/docs. The prior BREAKOUT history and the newer untracked plan/spec edits were preserved during conflict resolution.

Merged-tree verification: `npm run test:air-hockey-duel` passed 98/98; `npm test` passed 304 with 0 failed and 2 skipped (306 total); `npm run lint` passed with 0 warnings/errors; `npm run build` passed with 2,327 modules and the existing >500 kB index/Word Hunt chunk advisories; `git diff --cached --check` and `git diff --check` passed. No deployment or push was performed.

Still open from the Air Hockey Duel plan: real browser scoring/reset and complete first-to-seven play, goal/live-region delivery verification, screen-reader use, physical-device touch/refresh behavior, hidden-tab/first-frame recovery, and hosted verification. The prior frame-pacing comparison also showed more over-budget callbacks and catch-up caps after the measured change, so perceived smoothness remains unproved; no controller edit was made. Next unfinished project work after this integration: finish the in-site focus-pause branch/plans (or continue the remaining game list beginning with Krillion).

## Air Hockey Duel — visual polish Task 5 checkpoint — 2026-12-22

The approved visual-polish plan is implemented in this isolated worktree. Added concise goal/career announcements, a compact event cue, lost-pointer-capture/window-blur cleanup, a discoverable board control hint, a visible difficulty-lock explanation, and a cached premium rink pass with distinct mallet/puck rims. The static rink remains cache-backed; the fixed 120 Hz physics, 8-step catch-up cap, candidate ordering, 240-step forecast budget, predictor and actual-state self-goal guard are unchanged.

Verified in the OpenCode browser at `http://localhost:5173/`: the live Duel card opens the Canvas; ready/start/pause/resume/restart controls work; the difficulty slider locks during play and unlocks at restart; keyboard focus remains on the board and arrow/WASD input was exercised; a 390px CSS emulation stacked the board/control layout without horizontal overflow, with no physical-device or screen-reader validation claim. The browser check found no goal/full-match completion in this pass, so goal/live-region delivery and complete-match behavior remain unverified despite the pure formatter tests.

Checks: `npm run test:air-hockey-duel` — 98/98 passed; `npm test` — 292 passed, 0 failed, 2 skipped; `npm run lint` — 0 warnings/errors; `npm run build` — passed, 2,324 modules, existing >500 kB chunk advisories; `git diff --check` — passed. No commit, push, merge, deployment or Jellyfin media change.

**Next:** preserve this worktree, update any remaining visual/accessibility evidence, and review the complete branch before merge/commit decisions. Open: real scoring/first-to-seven browser completion, physical touch, screen-reader output, hidden-tab/first-frame recovery, and hosted verification.

## Air Hockey Duel — smoothness Task 6 validation — 2026-12-21

The catalog route worked in a fresh Ardia tab. Tasks 1–4 supplied opt-in instrumentation, baseline, cached rink and idle RAF gating. Task 5 made no controller edits: neither baseline gate qualified. Task 6 repeated the automated Unbeatable pointer scenario, not human play. Chromium 159.0.8154.112 / macOS 27.4 / 2,546 × 1,184 CSS px / DPR 1 / 478 × 638 canvas matched; 65.086 → 65.024 s, 449 → 444 clicks, 10 → 8 fast crossings, 3–4 → 2–0 in progress.

| Retained hook metric | Task 2 before | Task 6 after |
| --- | ---: | ---: |
| Samples (capacity 3,600) | 3600 | 3546 |
| RAF interval p50 / p95 (ms) | 16.69999999999709 / 18.59999999999127 | 16.69999999999709 / 18.599999999998545 |
| Callback work p50 / p95 (ms) | 0.10000002384185791 / 0.30000001192092896 | 0.10000002384185791 / 0.5999999642372131 |
| Controller work p50 / p95 (ms) | 0 / 0.20000001788139343 | 0.09999996423721313 / 0.30000001192092896 |
| Render p95 (ms) | 0.10000002384185791 | 0.10000002384185791 |
| Callbacks with work >16.7 ms | 0 | 36 |
| Mean controller fraction on over-budget callbacks | `null` | 0.38890153714382336 |
| Catch-up-capped callbacks / maximum fixed steps | 0 / 3 | 46 / 8 |

Static command reuse is verified; render p95 and interval percentiles did not materially improve. More slow callbacks and capped steps prevent a no-regression claim. See the [benchmark comparison](docs/air-hockey-duel-benchmark.md#task-6-post-change-browser-comparison-2026-12-21) for hot stacks and signed trace-delta limitations. Task 4 observed a natural 1–7 finish and stable idle profiler cursor; actual hidden→visible delivery/first restored frame, physical refresh/device/touch, screen reader and human play remain unverified.

Checks: `npm run test:air-hockey-duel` 93/93; `npm test` 292/294 passed, 2 Bandle skips, 0 failed; no flake or retry. `npm run lint`: 0 warnings/errors on 156 files. `npm run build`: 2,323 modules, passed, >500 kB advisory (index 523.76 kB, WordHunt 2,062.73 kB). `git diff --check`: exit 0, no output. Uncommitted.

**Next:** review and replicate the over-budget tail and newly qualifying controller-share measurement before interpreting it or tuning; verify actual hide/restore and first frame in a suitable browser environment. Keep visual polish a separate stage.

## Air Hockey Duel — approved smoothness and visual polish plan — 2026-12-21

The owner approved the spec and chose subagent-driven execution. The self-reviewed spec is [2026-12-21-air-hockey-duel-smoothness-visual-polish-design.md](docs/superpowers/specs/2026-12-21-air-hockey-duel-smoothness-visual-polish-design.md). The smoothness plan is [2026-12-21-air-hockey-duel-smoothness.md](docs/superpowers/plans/2026-12-21-air-hockey-duel-smoothness.md); its bounded opt-in frame-profiler task is underway. The visual plan is [2026-12-21-air-hockey-duel-visual-polish.md](docs/superpowers/plans/2026-12-21-air-hockey-duel-visual-polish.md) and runs after the renderer work. Three independent read-only audits covered the full Duel shared implementation/test directory, Canvas/CSS, and app integration/docs. Their render/controller findings remain hypotheses until measured in-browser.

**Next:** finish and review the smoothness plan, then the sequential visual plan. Preserve the 120 Hz fixed-step simulation, 8-step catch-up cap, candidate ordering, 240-step interception budget, analytical predictor, and actual-state own-goal guard. Verify route discoverability in a healthy local preview; the prior home-route text check showed the backend-unavailable message and no visible Duel label, but did not prove the route was inaccessible. Do not stage, commit, push, merge, or deploy.

## Air Hockey Duel — fixed-step forecast optimization — 2026-12-21

Replaced the interception controller's repeated full `stepSimulation` forecasts with one lazy `createPuckForecaster` per controller decision. It reuses the production puck integrator, fixed substeps, drag, wall, boundary, and goal logic; the candidate-specific mallet rollout and swept-contact test remain intact. Candidate order and the shared 240-step search budget are unchanged. The predictor and final actual-state own-goal guard were not changed.

Differential tests compare up to 90 forecast ticks against `stepSimulation` with clear, stationary mallets across straight travel, side-wall rebound, closed top-wall rebound, and an open-goal crossing. The dedicated Duel directory passed 90/90; `npm test` passed 292 with 0 failures and 2 skips; lint passed with 0 warnings/errors on 154 files; build passed with 2,322 modules and the existing WordHunt 2,062.73 kB chunk advisory; `git diff --check` passed.

A local Node forecast-kernel diagnostic compared five rounds of 60 paths × 30 puck steps against the prior full-physics/ghost-mallet path. Median per-step speedups were 4.74× for straight travel, 5.56× for the bank case, and 5.28× for the off-axis case. This is an isolated headless measurement, not browser frame-time evidence. The same 1,500-trial seeded difficulty matrix reproduced every prior aggregate exactly; saves remain nearly flat and nonmonotonic, so these results do not establish gameplay quality or invincibility.

**Next:** continue the separate live gameplay checks for a goal/score/reset, a complete first-to-seven match, hidden-tab resume, screen-reader behavior, and real touch-device behavior if available. Keep the approved spec verification-incomplete until those checks finish. No staging, commit, push, merge, or deployment was performed.

## Air Hockey Duel — approved five-level difficulty stage — 2026-12-20

Implemented an accessible native range slider with visible, ordered stops **Casual → Club → Competitive → Expert → Unbeatable**; Competitive is the default. It is disabled while `phase === 'playing'`, shows the selected label, and resets bot memory on selection/restart. The frozen profiles derive bot-only speed/acceleration limits from the normal mallet config; the player's movement limits remain unchanged. Profile-specific delayed puck observations provide predictable reaction differences, deterministic bounded noise falls to zero at Unbeatable, and monotonic attack-entry/exit margins vary shot aggression. `chooseBotCommand` replans every fixed tick and still runs the final own-goal detour/actuator safety check against actual current state on every tick. No cached command bypasses that guard.

TDD: the new profile/behavior tests were added first; the initial red run failed as expected because `difficulty.mjs` did not yet exist (the pre-existing80 tests passed). An intermediate baseline drill assertion then exposed that an implicit hardest profile changed legacy no-profile benchmark totals (340 vs316); the optional profile was made opt-in so existing baseline behavior stays unchanged.

Verification: `npm run test:air-hockey-duel` passed86/86; `npm test` passed292 with0 failures and2 skips (294 total); `npm run lint` passed with0 warnings/errors across154 files; `npm run build` passed (2,322 modules transformed), retaining the existing WordHunt 2,062.73kB chunk-size advisory. A seeded drill smoke used `runScriptedShotDrill({ seed: 71, trials: 3, maxTicksPerTrial: 1800, difficulty })` for all five profiles: saves were2/1/2/2/2 (Casual through Unbeatable), with0 goals and0 own-goals; all15 trials reached the finite horizon. This is repeatability/regression evidence, not gameplay-quality evidence.

Browser verification: the slider and gameplay across all five levels were **not tested in a browser**. Prior desktop Chromium pointer/keyboard/control checks and390px emulation remain historical and predate this slider. A goal/reset, complete first-to-seven match, hidden-tab resume, screen-reader use and physical touch remain unverified. Do not infer gameplay from the build. No files were staged or committed; nothing was pushed, merged or deployed.

Verification: `git diff --check` passed after the checkpoint and documentation edits.

Focused difficulty review follow-up — 2026-12-20: corrected the profile mapping so `attackEnterMargin` decreases and `attackExitMargin` increases with shot aggression, both clamped to valid half-table bounds. Added a transition regression proving Casual exits BANK_ATTACK at a puck observation where Unbeatable holds it, while both profiles still choose reachable INTERCEPT and CLEAR priorities. `node --test shared/air-hockey-duel/difficulty.test.mjs` passed 7/7; `npm run test:air-hockey-duel` passed 87/87; `npm run lint` passed with 0 warnings/errors; `npm run build` passed (2,322 modules transformed) with the existing WordHunt 2,062.73 kB chunk advisory; `git diff --check` passed. Browser and gameplay verification were not performed.

**Next:** if browser QA is later authorized/available, exercise the slider before a match, confirm it is locked during play and confirm a changed profile takes effect after restart; separately keep the full-match and device/accessibility gaps open until observed. Preserve the existing Task8 Air Hockey Duel history below.

## Air Hockey Duel — Task 8 documentation and verification-incomplete checkpoint — 2026-12-21

Task 8 documented **Air Hockey Duel** as a separate local solo first-to-seven Canvas match, preserving the existing ordered-key sliding-puck Air Hockey maze and its room modes. The approved Duel design remains owner-approved, but it is **not marked fully implemented**: desktop input/control smoke checks now pass, while goal scoring, match completion and several other live checks remain open.

Verification: `npm run test:air-hockey-duel` passed 80/80 after the input-boundary fix. `npm test` passed 292 with 0 failures and 2 skips (294 total); `npm run lint` passed with 0 warnings/errors; `npm run build` passed (2,321 modules transformed) with the existing WordHunt 2,062.73 kB chunk advisory. Earlier dependency-restore history and the initial 277/14/2 result are documented in the Task 8 report. `git diff --check` is recorded there.

Live check: after dependency restore, local server health and `http://localhost:5173/` returned HTTP 200. Ardia Chromium opened the hub and Duel in a temporary tab. Desktop smoke checks verified pointer drag and arrow-key movement of the rendered mallet, plus start, pause, resume and restart states. A 390×844 emulated viewport had no horizontal overflow and showed a 303×405 canvas; controls sit below the first viewport and require scrolling. The original solo Air Hockey maze route opened successfully but was not played. A 15-second live Duel and a separate controlled run showed no goal, so score/reset and first-to-seven completion remain unverified. Switching Ardia tabs did not make the game report `document.hidden`; hidden-tab resume is therefore unverified. No physical touch device or screen reader was used; Safari remote automation was left unchanged.

The Task 7 benchmark remains finite-horizon evidence, not a gameplay-quality result: seed 42 had 200 incoming trials, 169 saves (0.845), 100 goal-completed and 100 horizon-limited trials, 407 offensive crossing attempts, 107 goals and 15 own goals (107/407 observed accuracy = 0.262899). Results stop at a goal or the 1,800-tick horizon; throughput varies by host. See `docs/air-hockey-duel-benchmark.md`.

**Next:** continue live QA for a goal/score/reset and a complete first-to-seven match, hidden-tab resume, screen-reader behavior, and real touch-device behavior if available. Keep the spec verification-incomplete until the required gameplay checks finish. No Safari setting change is pending. The UI input adapter was fixed to map `{x, y}` browser targets to the physics engine's `{hx, hy}` contract; nothing was staged, committed, pushed, merged or deployed.

## Air Hockey Duel — Task 7 reviewed — 2026-12-21

Task 7 added deterministic scripted-shot drills and mirrored controller self-play, transparent per-crossing attempt metrics, finite-horizon completion/termination labels, and future PPO boundary notes (no training/runtime). Independent review approved attempt accounting, denominator math, mirror mapping, CLI, and horizon disclosure.

Verification: `node --test shared/air-hockey-duel/benchmark.test.mjs` passed 6/6; `npm run test:air-hockey-duel` passed 80/80; `node shared/air-hockey-duel/benchmark.mjs --seed 42 --trials 200` emitted valid JSON. Seed 42: 200 incoming; 169 saves (0.845); 100 goal-completed and 100 horizon-limited trials; 316 drill + 91 self-play attempts (407 total); 107 goals; 15 own goals; observed shot accuracy 107/407 = 0.262899. Counts are observed only through goal or the 1,800-tick horizon; throughput varies by host. See `docs/air-hockey-duel-benchmark.md`. Real browser gameplay remains unverified; no physical-device checks were made. Changes remain uncommitted in the isolated worktree.

**Next:** Task 8 — document the distinct Air Hockey Duel and controls, run full repository tests/lint/build, and verify desktop/touch-width gameplay where the available browser tools permit.

## Air Hockey Duel — Task 6 reviewed — 2026-12-20

Task 6 replaced the HOME-only bot with HOME, INTERCEPT, CLEAR, and BANK_ATTACK using validated enter/exit thresholds and hold behavior. It integrates the smoother, predictor, and actuator; prioritizes reachable incoming interceptions and slow CLEAR appropriately; aims at the opponent's bottom goal with restitution-aware banks; replans edge contacts inside mallet bounds; and checks capped next-step swept clearance with post-drag puck motion and braking margin. The own-goal guard is a hard post-selection override and reports `trajectorySafe` only when it has checked a sweep. Independent review approved the full controller and regressions.

Verification: controller tests 24/24; `npm run test:air-hockey-duel` passed 74/74; `npm run lint` passed with 0 warnings/errors; `npm run build` passed with the existing WordHunt large-chunk warning; `git diff --check` passed. Seeded 90-tick safety, bank-goal, edge-contact, moving-puck drag, and state-priority regressions passed. Real browser gameplay and empirical tuning of the initial thresholds remain unverified. Changes remain uncommitted in the isolated worktree.

**Next:** Task 7 — build reproducible headless shot drills and mirrored bot self-play, report auditable metrics, and document the future PPO wrapper boundary without implementing PPO.

## Air Hockey Duel — Task 5 reviewed — 2026-12-20

Task 5 added acceleration-aware reachability, speed/acceleration-capped waypoint commands, normalized contact targets with nonzero shot follow-through, and a two-direction tangent detour planner. The planner checks exact segment-to-inflated-puck clearance and in-bounds route vertices, returning unsafe when no route fits. Independent review approved the scoped implementation and confirmed the contact gap default is a small shared margin.

Verification: actuator tests 8/8; `npm run test:air-hockey-duel` passed 52/52; lint passed with 0 warnings/errors; build passed with the existing WordHunt large-chunk advisory; `git diff --check` passed. Detours had exact segment checks and supplementary 5,628-point sampled clearance. Controller integration and rendered gameplay remain for later tasks. Changes remain uncommitted in the isolated worktree.

**Next:** Task 6 — integrate predictor, smoother, and actuator into the four hysteretic controller states with the hard own-goal detour override and strategy regressions.

## Air Hockey Duel — Task 4 reviewed — 2026-12-20

Task 4 added pure analytical line/goal crossing prediction, drag-compensated arrival times, both side and end-wall events, normal restitution, actual score-plane/opening checks, derived bounded event capacity with overflow, and a test-only high-resolution reference covering multi-bank and near-wall cases. Independent review approved the predictor, including the revised reference tests.

Verification: predictor tests 13/13; `npm run test:air-hockey-duel` passed 44/44; `npm run lint` passed with 0 warnings/errors; `npm run build` passed with the existing WordHunt large-chunk advisory; `git diff --check` passed. No browser gameplay was involved. Changes remain uncommitted in the isolated worktree.

**Next:** Task 5 — add acceleration-aware reachability, capped velocity actuation, contact follow-through, and the puck-clearance detour planner.

## Air Hockey Duel — Task 3 reviewed — 2026-12-20

Task 3 added a pure EMA filter for puck velocity and spin, deterministic injected observation noise, wall/corner reversal detection with immediate component reset, previous-sample proximity handling for fast rebounds, and configured filter memory in the HOME controller. Config rejects bounce-epsilon values whose opposing wall neighborhoods overlap. Independent review approved the changes, including test-only updates in `controller.test.mjs` and a real-step bounce regression in `physics.test.mjs`.

Verification: smoother tests 13/13; controller tests 2/2; physics/config tests 15/15; `npm run test:air-hockey-duel` passed 31/31; `git diff --check` passed. Lint, build, browser gameplay, and physical-device checks were not run for this task. Changes remain uncommitted in the isolated worktree.

**Next:** Task 4 — build the analytical mirror-unfolded crossing predictor with drag/restitution handling, bounded event work, and analytic-versus-simulation tests.

## Air Hockey Duel — Task 2 reviewed — 2026-12-20

Task 2 added the distinct `Air Hockey Duel` solo card and lazy route, CircleDot icon mapping, responsive Canvas screen, capped fixed-step browser loop, interpolation, pointer/touch and canvas-focused keyboard input, accessible score/status, and match controls. Independent source review approved the changes and confirmed the existing Air Hockey puzzle/multiplayer routes remain separate.

Verification: catalog test 1/1; `npm run test:air-hockey-duel` passed 18/18; `npm run lint` passed with 0 warnings/errors; `npm run build` passed with the existing WordHunt chunk-size warning; `git diff --check` passed. Real browser/gameplay checks remain unverified: terminal-browser could not display graphics and the CUA daemon was not running, so touch/keyboard play, controls, goals, DPR resize, responsive layout, and screen-reader behavior were not exercised. The review approval is code-level only.

**Next:** Task 3 — implement the EMA velocity/spin smoother with immediate wall-bounce reset and tests, then run the focused suite.

## Air Hockey Duel — Task 1 reviewed — 2026-12-20

Task 1 added the deterministic 120 Hz headless physics core, match state and seeded serve/reset transitions, capped mallets, goal and contact handling, the HOME baseline controller, focused tests, and `test:air-hockey-duel`. Independent review approved the current Task 1 diff after regressions for covered goals, moving mallets, invalid bounds/state, simultaneous mallet contact, wall/mallet overlap, and correction-induced goal-mouth scoring.

Verification: `npm run test:air-hockey-duel` passed 17/17; targeted contact and goal regressions passed; `git diff --check` passed. Lint, build, website route, browser gameplay, and physical-device behavior have not yet been checked. Changes remain uncommitted and isolated from the user's original checkout.

**Next:** Task 2 — add the separate Air Hockey Duel solo catalog entry, website Canvas match screen, accessible score/status and controls, then run focused tests, lint, build, and record actual browser verification or limitations.

## Breakout implementation — 2026-12-21

Completed the approved Breakout polish within the existing solo entry point and private-room contract. Added an original animated mosaic-to-bricks entrance, explicit serve plus pause/resume/restart states, responsive mouse/touch/keyboard controls, accessible instructions and focus, and restrained impact feedback while preserving score, lives, levels, and competitive/co-op room play. No Google branding, Doodle assets, copied images, or exact reproduction.

Verification: focused Breakout tests 12/12 (4 unit + 1 in-process room integration), lint 0 warnings/errors, build passed with the existing Word Hunt chunk advisory; full `npm test` 304 passed, 0 failed, 2 skipped. Restored the already-declared `web-push@3.6.7` to local `node_modules` without changing manifests/lockfile. The server starts on 127.0.0.1:3001. Ardia solo smoke at 390×844 verified ArrowLeft paddle movement (center 360→322), Space serve/pause, Resume, Restart to 0 score/3 lives/level 1, pointer movement/serve, no horizontal overflow, and a live 10-point brick score; no browser errors at `http://localhost:5173`. The `127.0.0.1:5173` origin triggers CORS errors; localhost connects. Fixed unreachable competitive winner detection (`breakoutStep` now sets a `wallCleared` flag read by `breakoutAction`) and added a server-side two-player start guard to `startBreakout` (throws 'Invite one friend to begin.'), both covered by focused tests.

Remaining untested (by design, not by omission):
- Later-level progression — NOW VERIFIED via unit tests: clearing the wall advances level, resets bricks/ball to serve, score accumulates per level, losing all balls reaches 'lost'.
- Private-room play — verified at the server-authoritative room level via `server/breakout.integration.test.js` (two-player start guard, competitive private boards, co-op shared board, restart, leave, invalid input). Browser-signed-in private-room play requires a signed-in browser and is not testable here.
- Physical touch — code supports touch (onPointerMove/onPointerDown, touch-action: none) but cannot be exercised without a physical device.
- Room tick-rate coupling — analyzed: breakout is input-driven and is NOT in the server tick loop, so there is no actual tick coupling; competitive ball advancement depends on input frequency, a documented design characteristic, not a bug.

No deployment, push, or commit for this paragraph's claims beyond the local Breakout commit.

## Latest state — Named club sign-in and live roster — 2026-12-19

PR #27, “Add named club sign-in and live online roster,” was merged into `main` as `63ee2c6`. It requires display names at shared-password sign-in, uses session names for Afterhours rooms, broadcasts authenticated session presence, and shows the live homepage roster only after a ready snapshot. The upstream push-notification behavior was retained during integration.

**Post-merge verification:** `npm test` — 292 passed, 2 skipped; `node --test client/src/club/*.test.js` — 6 passed; `npm run lint` and `npm run build` passed (the existing large-chunk warning remains); the OpenFront private-club smoke test passed 1/1 under Node 24. The Cloudflare Pages PR check succeeded. No browser UI QA was performed, and production deployment status was not independently verified.

**Local checkout:** `main` was fast-forwarded from `f9743ef` to `63ee2c6` with `git pull --ff-only origin main`. The local `RESUME.md` notes were merged with the incoming checkpoint. Unrelated untracked OpenFront files and the CAH draft remain untouched. The previous local Fermi plan variant is preserved in `/private/var/folders/c0/6ppkflzj5sbf0c98svxykkcm0000gn/T/opencode/game-website-local-main-recovery-2026-12-19/`; the tracked plan from `origin/main` is now active.

**Next:** Continue the remaining game-website scope from `docs/requirements.md` and `IMPLEMENTATION_PROGRESS.md`, beginning with Krillion. Preserve unrelated workspace changes. Do not deploy or alter Jellyfin media.

## Latest state — Fermi integration — 2026-12-18

The owner approved including all four local base commits. Commit `d7a1c4a` merged the fetched `origin/main` history into `codex/fermi-estimation`; `b0ae9bc` stabilized the server suite by limiting test concurrency to two and disabling external Songless catalog initialization in spawned integration-test servers. The merged history was pushed directly to `origin/main`. The remote and local `HEAD` were confirmed at `b0ae9bc8227bfa056ddd31b3c40d62ab276c4f0f`; this is not a deployment.

Verification before the push: standard `npm test` passed 287, failed 0, skipped 2; Fermi/Songless client-focused tests passed 40/40; `npm run lint` passed; `npm run build` passed with the existing Word Hunt chunk-size advisory. No gameplay, hosted, or physical-device verification was performed. Do not run, request, or require Safari QA; older browser notes below are historical evidence only.

The pre-existing workspace edits were preserved in `stash@{0}` and reapplied after the push. The stash remains as a recovery copy. Its `RESUME.md` conflict was resolved by retaining the Fermi checkpoint and the existing project history. Other restored edits remain staged as they were in the stash, with the Fermi implementation plan untracked; do not commit or discard them as part of the completed integration.

**Next:** Continue the remaining game-website scope from the current requirements and implementation matrix, beginning with Krillion. Preserve restored workspace changes. Do not deploy or alter Jellyfin media.

## Fermi estimation — Task 7/8 and final review closeout — 2026-12-18

Task 7 is committed locally as `d48d952` (`feat(fermi): add synchronized room interface`); final review fixes are in `ea21854` (`fix(fermi): clarify record and reveal announcements`). Startup flakiness in the traffic integration was fixed in `a358df8` by disabling external Songless catalog initialization for that test and asserting health before client connections. The whole-range review found no Critical or Important issues and two minor findings; both are resolved.

**Verification:** all Fermi client tests passed 28/28. The final pre-integration checks passed 287 server tests, with 0 failures and 2 skipped; lint and build passed with the existing Word Hunt chunk advisory. No gameplay, hosted, or physical-device verification was performed.

**Integration status:** the four approved base commits and Fermi changes were merged with fetched `origin/main`, then `b0ae9bc` was pushed to `origin/main`. See the latest-state checkpoint above.

**Next:** Begin the next unimplemented Play Daily game, **Krillion**, from `docs/requirements.md` and `IMPLEMENTATION_PROGRESS.md`. Preserve unrelated workspace changes; do not deploy.

## Fermi estimation — Task 5 checkpoint — 2026-12-18

Task 5 is complete in local commit `db41161` (`feat(fermi): add authoritative room state machine`). `server/games/fermi.js` now owns seeded 12-question matches, competitive and cooperative scoring, hidden-until-barrier submissions, sanitized per-player views, host advancement, departures, and match completion. `server/fermi.test.js` covers privacy, boundary scoring, validation atomicity, disconnect/rejoin state, leave handling, and terminal conditions.

**Verification:** the test-first RED run failed because the planned module was absent. Then `/opt/homebrew/bin/node --test server/fermi.test.js` passed 8/8. A plain `node` invocation was unavailable in that shell because Homebrew was not on `PATH`; use `/opt/homebrew/bin/node` for Node commands. `git diff --check` passed before the commit. Lint/build and Socket.IO integration had not yet been run at this checkpoint. No gameplay, hosted, or physical-device check was performed.

**Next at that checkpoint:** Task 6's Socket.IO integration was completed in `d64398c`; Tasks 7/8 and final review are recorded above. Preserve unrelated workspace edits.

### Task 6 — private-room server integration — 2026-12-18

Task 6 is complete in local commit `d64398c` (`feat(fermi): wire private multiplayer rooms`). The multiplayer catalog and server now register Fermi, default rooms to competitive mode, allow host-only lobby mode selection, reject public-room creation/listing, expose sanitized per-player game snapshots, start server-authoritative matches, route submissions/advances, and mark permanent departures without blocking a reveal. Existing token reconnect and late-join rejection are retained.

**Verification:** `/opt/homebrew/bin/node --test server/fermi.integration.test.js` passed 1/1 against a spawned server and real Socket.IO clients. The combined state-machine and integration command passed 9/9. Coverage includes private-only listing/creation, lobby authorization, hidden guesses, validation/stale actions, reconnect, departure barrier resolution, independent race elimination and 12-question race/co-op completion. Browser gameplay was not tested. No deployment.

**Next at that checkpoint:** Task 7's room interface and Task 8 verification are complete; see the current closeout above.

## Base merge into Songless hard mode — 2026-12-16

Merged `origin/main` at `fd36987` into the Songless hard-mode branch, preserving both the hard-mode and Chrome notification checkpoints in the only conflict (`RESUME.md`). The incoming base also includes six-character room codes and disabled lobby-music autoplay. Restored dependencies with `npm ci --no-audit --no-fund`.

Merged-tree verification: `npm test` ran 268 tests: 264 passed, two skipped, and two failed. The known failures were `bandle-media.test.js` receiving 404 instead of 206 for an absent private-media fixture and `songless-archive.integration.test.js` failing to start missing `ffmpeg`. Songless multiplayer and hard-mode rules, push notifications, and service-worker checks passed within the suite. `npm run lint`, `npm run build`, `git diff --cached --check`, and `git diff --check` passed; the build retains chunk-size warnings. No browser, physical-device, hosted, or deployment verification was performed. At that time, the next action was to restore the authorized Bandle fixture and `ffmpeg` to rerun the failing tests.
## Songless hard mode — 2026-12-16

The owner requested a hard-mode toggle with more artists than the entire existing standard catalog and no artist search in either setup or answer lookup. It is implemented for solo and multiplayer: hard mode excludes artist and hits-only filters, searches song titles only, and stores a separate solo best. Normal mode retains its prior pool and search. A bundled snapshot from 24 iTunes genre-oriented searches contains 2,316 new candidate tracks from 1,825 normalized artist names outside the bundled standard corpus; the hard pool also includes the existing lowest-stream tier. In a bundled-fallback server probe, standard had 6,640 tracks / 2,589 artists and default hard mode had 4,035 tracks / 2,961 artists. Startup disables hard mode with an explicit log/UI message if the expanded catalog is unavailable or its default artist count does not exceed the entire standard catalog.

The new tracks have no stream counts; exclusion from the original artist list and the search terms are imperfect proxies for unfamiliarity, so no claim is made that every track is obscure. The owner states the existing integration may be used for this site and expansion. Apple's public Search API terms restrict preview use to promotional purposes; any separate permission has not been independently verified. No Jellyfin media was modified or copied.

Verification: `node --test server/songless.test.js server/songless.integration.test.js` passed 15/15, including hard filtering, title-only lookup, artist-count threshold, saved-run restoration and server room logic; the existing real-client integration covers standard multiplayer. A separate local Socket.IO smoke test created a hard-mode room and received 4,035 tracks with the hard-mode flag; three added previews returned nonempty audio bytes through the production renderer. `npm run lint`, `npm run build`, and `git diff --check` passed, with the existing chunk-size warning. The prior archive integration requires missing `ffmpeg`. Safari did not reach a verified page in the prior session; no browser, 390px, physical-device or hosted hard-mode gameplay or AAC decoding was verified. Next: verify setup, toggle persistence, title-only search, audio, scoring, solo and both room modes in Safari at 390px; confirm any separate music-use permission and preview availability. No deploy or push.

## Chrome web app and notifications — 2026-12-16

Added a standalone web app manifest, PNG icons, and a no-cache service worker. Chrome can offer installation on a supported HTTPS origin after sign-in; this remains a Chrome web app, not an EXE/DMG. Added opt-in web push for online connections, room creation, and chat text. Per owner clarification, subscribers receive chat from all rooms, including private/unlisted rooms; the header explains this before enabling. Sender exclusion is by shared-password session, not a person. Session expiry/logout revokes delivery; fixed room leave retaining the session handle.

Push needs a stable backend VAPID key pair, `VAPID_SUBJECT`, and a persistent `PUSH_SUBSCRIPTION_FILE` alongside persistent club sessions; setup and limitations are in README. Neither keys nor subscriptions were committed. Chrome/OS background permission and a running backend are required; events are not queued while the backend is offline.

Verification: `node --test server/push.test.js server/push.integration.test.js server/service-worker.test.js server/private-socket.test.js server/access.test.js` passed 7/7, including socket-to-push events with the push transport mocked; `npm run lint`, `npm run build`, and `git diff --check` passed. Build retains existing chunk-size warnings. A local built server served health and the manifest. Safari opened to a Start Page with an unverified/missing URL twice; its computer-use guard prevented further interaction, so no 390px Safari UI check was performed. No real Chrome installation, browser push permission/delivery, closed-app delivery, physical-device, or hosted verification was performed; tests and build do not establish those. Next: configure stable keys and persistent storage only when authorized, then check Chrome installation and end-to-end closed-app push (including chat and logout/expiry), and Safari 390px layout. Do not deploy, push, or alter Jellyfin media without authorization.

## Songless waveform and options follow-up — 2026-12-16

The waveform now uses 240 bars and clips a full-width highlight layer at the exact same linear position as the clip-length selector, including on narrow screens. Selected genre, artist and content-filter buttons use the shared club accent and ink colors, with enough CSS specificity to retain the selected state under the global button and hover styles. These changes apply to solo and multiplayer options.

Verification: `npm run lint`, `npm run build`, `node --test server/songless.test.js` (11/11), and `git diff --check` passed; the build retains its existing chunk-size warnings. The earlier Safari computer-use session stopped at an unverified Start Page URL; no 390px Safari interaction or visual check was performed for this follow-up. Next: verify slider alignment at several lengths and filter selection/hover states in Safari at 390px and on a physical device. No hosted verification, deployment or push was performed. PR #21 was merged before this follow-up.

## Songless player changes — 2026-12-16

The solo Songless shell and game now expand to the available content width. The clip-length waveform uses a linear 0–30 second scale, with a draggable/keyboard-adjustable 0.1-second selector and playback marker. Solo selection is provisional: the scoring length increases only after the selected clip successfully starts, and the player can revise an unplayed selection in either direction down to the longest played length. Solo no longer auto-plays on round transitions. Multiplayer retains its existing server-side immediate-unlock scoring and autoplay behavior.

Search submits the first result on Enter when it is eligible; an already-tried first result is not resubmitted. Catalog artwork is included for external tracks and locally matched recordings, and displayed alongside search results and revealed answers when available. Local tracks without a matching catalog cover have no artwork. Removed the multiplayer link from the solo start screen; the separate multiplayer game remains available.

Verification: `node --test server/songless.test.js server/songless.integration.test.js` passed 12/12 after correcting a new artwork test fixture that initially excluded the local song's year. The archive integration still fails because `ffmpeg` is unavailable (`spawn ffmpeg ENOENT`). `npm run lint`, `npm run build`, and `git diff --check` passed; the build retains its existing large-chunk warnings. Dependencies were restored with `npm ci --no-audit --no-fund`.

Safari opened to its Start Page, but computer-use continued to report a missing, unverified URL after re-observation; no browser action was attempted past that fail-closed boundary. Solo playback/scoring transitions, waveform pointer and keyboard interactions, artwork loading, Enter submission, wide layout, and 390px Safari gameplay remain unverified in a browser. Physical-device and hosted behavior are also unverified. Next: verify those flows in Safari at 390px and confirm full-width behavior, then run `node --test server/songless-archive.integration.test.js` when `ffmpeg` is available. Do not deploy or push without authorization; preserve Jellyfin originals.

## Block Blast desktop revision — 2026-12-14

The former Tile Fit is presented as **Block Blast** for new runs. It remains desktop-first. The Block Blast implementation commit `b14697b` was merged with fetched `origin/main` at `1dc9641` by merge commit `bb64c30775cb32ebe20d6ba26de7f93c64d618a3`, then pushed normally to `origin/main`. `git ls-remote` confirmed the remote ref and local `main` match at that hash. No deployment or publication was performed.

**Research and fidelity boundary:** Apple’s official [Block Blast App Store listing](https://apps.apple.com/us/app/block-blast/id1617391485) confirms an 8×8 board, clearing rows or columns, combos and planning ahead, but not exact scoring, refill timing or piece-generation probabilities. [Block-Blast.gg’s how-to-play guide](https://block-blast.gg/how-to-play) is independent and unaffiliated, so its detailed mechanics are secondary guidance only. This is a desktop adaptation, not an exact clone.

**Implemented:** new rules-version-2 runs use an 8×8 board with simultaneous row/column clears; v1 saved Tile Fit runs retain 9×9 box clears and their original large-piece cadence. Large pieces are connected 6–10-cell shapes and arrive every 20 placements. Mouse placement centers on the cursor; the last fit-valid target remains usable when moving to controls. Arrow navigation respects the selected shape’s bounds. Click-to-place and `1`–`3`/arrow/Enter/Space/Escape controls remain. Landing, line-clear, score/combo and tray/result motion respect reduced-motion preferences. New Block Blast best scores are separate from legacy Tile Fit records.

**Merged-tree verification:** `npm test` passed 258, failed 0, skipped 2; `npm run lint` passed with 0 warnings/errors; `npm run build` passed with the existing Word Hunt chunk warning; `git diff --cached --check` and `git diff --check` passed. The archive integration fixture now reflects the current `Hits only` default and explicitly disables it when checking incomplete non-hit archive eligibility; no production Songless code changed. Do not infer live gameplay from these checks. No Safari, CUA, mobile, physical-device or hosted gameplay testing was performed.

**Next:** Play Daily `/fermi` remains the next game implementation. Keep the site undeployed and preserve unrelated untracked work. If CloudDocs/FileProvider offloads assets again, restore coordinated access without changing contents.

# Songless UI refinements — 2026-12-14

PR #19 merged. Follow-up on this branch: stronger highlight for toggled chips/presets/artists; artist list keeps a stable order (selected artists only highlight); volume bar removed; accent colour follows stage (green, yellow, orange, red, dark red); song search limited to the run's filtered pool (solo client-side, live via server-filtered catalog) and ranked artist-first via `rankSongMatches` in `shared/songless-rules.mjs`; drag scrub sets custom clip length (touch-action/pointercancel hardened); a progress marker travels the waveform while a clip plays.

Verification: songless tests 11/11, lint and build pass. NOT verified: 390px visual and drag/playback behavior; browser automation was blocked by the active-user guard. Next: open a new PR (previous one is merged).

# Songless reference UI and roster — 2026-12-15

Songless client restyled to match Play Daily (dark card, stage bar, Worth now, waveform/scrub, presets, Play/+1s/Skip, search-to-guess, collapsible Run options with genre chips+counts, artist list, era sliders, Hits only/Explicit allowed). New `client/src/games/songless-ui.css`. Genres normalised to Pop, Hip-Hop, Alternative, Rock, Dance, R&B, Country, Other; `hitsOnly` defaults to true like the reference. A gzipped snapshot of the 6,637-track corpus (`server/games/data/songless-corpus.json.gz`) is the fallback when the live fetch fails, so a failed startup fetch no longer leaves only the 8 club songs. Restart/redeploy the server to see the full roster.

Verification: songless unit+integration tests 10/10, lint and build pass. NOT verified: visual comparison of the new UI (the browser would not navigate to the local dev server in this session), gameplay, 390px layout, hosted/device checks. Not matched: "N playing now" count, dark-mode toggle/site chrome, SEO/FAQ sections.

Next: no additional browser verification is planned for this checkpoint.

# Complete Songless lineup — 2026-12-14

The external Songless catalog now exposes the complete public lineup rather than prioritizing only Rock and Alternative. The live corpus contains 6,637 tracks across Pop, Hip-Hop/Rap, Alternative, Rock, R&B/Soul, Dance, Country and Other. Startup discovers the current `/songless/corpus.*.json` URL from the Play Daily page, with the known 6,637-track URL as a safe fallback. Local club recordings remain preferred and the catalog merge de-duplicates title/artist pairs.

The Songless default run options now include the full lineup instead of starting with Hits only. Hits only remains available as an explicit optional filter. Genre, artist, year, content and decade controls cover the complete lineup, and Run options state that all featured genre buckets are available.

Verification:
- Live corpus probe: 6,637 tracks; Pop=1,901, Hip-Hop/Rap=1,424, Alternative=967, Rock=703, R&B/Soul=460, Dance=544, Country=324, Other=314.
- Live server startup merged 6,640 tracks; Rock=706, Alternative=968, Pop=1,903, Hip-Hop/Rap=1,424, R&B/Soul=461, Dance=544, Country=324 and Other=314. The small increases over the corpus include local club tracks and genre overlap.
- Representative Country and Pop previews both returned 200 with valid Apple AAC/M4A data; Country 1,028,585 bytes and Pop 977,645 bytes.
- `node --test server/songless.test.js` — 8/8 passed, including all featured genre mappings and current-corpus URL discovery.
- `node --test server/songless.integration.test.js` — 1/1 passed with external loading disabled for the fixture.
- `npm run lint` — passed.
- `npm run build` — passed with the existing index and Word Hunt chunk advisories.
- `git diff --check` — passed.
- Hosted playback, physical 390px behavior and live AAC playback remain unverified.

Next: commit this lineup-completion stage locally. Do not deploy or push. Preserve Umbrel/Jellyfin originals and private media.

# Songless reference catalog and preview upgrade — 2026-12-14

Expanded Songless beyond the eight authorized copied recordings. The server now fetches the live public Songless 6,637-track Apple-preview corpus at startup, merges it with the club catalog, keeps local club recordings preferred, and streams external 30-second AAC/M4A previews through the signed-in server route. Rock and Alternative are now covered in the same live filter, including more than 700 Rock and 960 Alternative entries in the smoke-tested merged catalog. Public preview URLs are resolved server-side and not stored in repository code; direct Apple/iTunes URLs can expire and the server falls back to the iTunes Search API for an exact title/artist match.

The rules keep the reference 0.1–30-second unlock curve and five-song structure. Default options now begin at 1980 and use Hits only, with decade shortcuts, combined genre/artist/year/content filters, and a visible combined catalog count. External audio is capped by the existing Web Audio clip duration, so 0.1/0.5/1/3/30-second unlocks remain client-stop exact while the server proxy returns the full preview. Apple attribution is shown in Run options.

Verified:
- `node --test server/songless.test.js` — 7/7 passed.
- `node --test server/songless.integration.test.js` — passed 1/1 in 32.676 seconds with external catalog loading disabled for the fixture.
- Live server startup smoke test — merged catalog returned 6,640 tracks; Rock=706, Alternative=968. An external Arctic Monkeys/I Wanna Be Yours preview returned 200 as a valid 967,485-byte Apple AAC/M4A file.
- `npm run lint` — passed.
- `npm run build` — passed with the existing index and Word Hunt chunk advisories.
- `git diff --check` — passed.

Untested: exact 390px physical-device touch/audio, hosted HTTPS/Cloudflare playback, browser decoding of external AAC previews, Apple terms display requirements, exact reference hidden difficulty/stream ranking, and full 6,637-track gameplay breadth. A passing build/unit/integration check does not establish live external-preview reliability.

Next: if Apple preview availability or catalog freshness regresses, add a curated/hosted fallback list or owner-supplied list. Do not deploy or push. Preserve Umbrel/Jellyfin originals and private-media contents.

# Cloudflare Pages branch-preview sign-in fix — 2026-12-14

Updated the shared origin rules and Pages proxy for branch-preview logins. Cloudflare Pages/Workers project roots now accept production and sibling branch-preview HTTPS origins even if `CLIENT_ORIGIN` was configured with one branch host. The sign-in gate returns password validation or creates the normal 14-day session for approved branch origins instead of a 403. The Pages proxy rewrites absolute backend redirects back onto the active preview hostname, preserving the post-login route and room query.

Verification: focused `origin-rules/access/pages` tests passed 22/22, including valid and invalid preview logins and absolute redirect rewriting. `npm run lint` passed and `npm run build` passed. Full `npm test`: 243 passed, 2 skipped, 2 failed; the failures remain environment fixtures, with no private-media Bandle byte range at the test path and `ffmpeg` unavailable for the Songless archive renderer. Existing source changes are not deployed or pushed. Hosted branch-preview login, post-login API, Socket.IO, audio and 390px touch behavior remain unverified.

Next: deploy/push only with separate authorization, configure `CLIENT_ORIGIN` if needed for the actual Cloudflare project, then verify a real branch preview from sign-in through API/media/Socket.IO and 390px touch interactions. Do not deploy or alter Jellyfin/Umbrel originals.

# Security hardening — 2026-12-14

Reviewed the private access and multiplayer security paths and applied the applicable fixes. Established Socket.IO connections now retain their club-session handle, are disconnected on logout, and are closed by the server when the session expires. Room identifiers now use 96 bits of randomness (24 uppercase hex characters), client validation accepts the new format, unauthenticated room joins are limited to 30 attempts per session/IP per minute, and the lockfile updates Engine.IO, Socket.IO adapter and `ws` to patched versions. No deployment or push was performed.

Verification: targeted access/socket security tests passed; `npm run lint` passed; `npm run build` passed with the existing large-chunk advisory; `npm audit --omit=dev` reports 0 vulnerabilities; `git diff --check` passed. The full `npm test --workspace server` run reached 239 passed, 2 skipped and 2 unrelated environment-dependent failures: Bandle media returned 404 without the expected fixture, and Songless archive rendering could not start because `ffmpeg` is unavailable. The security-focused tests pass independently.

Next: finish post-merge validation and commit this merge. Do not deploy. Preserve the existing game/media work and do not alter Jellyfin or Umbrel originals.

## Cloudflare preview and mobile UI pass — 2026-12-14

Fixed the preview-branch login blocker in source: the server now has a shared origin rule that accepts exact configured origins plus subdomains of an approved Cloudflare Pages or Workers origin. The login gate, Socket.IO/CORS, card catalog, media/library, Songless/Bandle routes and OpenFront ticket route now use that rule consistently. An invalid password from a sample Pages preview origin now reaches the normal 401 password validation instead of the previous 403 origin rejection. Local direct probe: `POST /login` from `https://codex-mobile-cards.game-website-ez4.pages.dev` returned 401 for an intentionally wrong password. The live preview alias still points at the previously deployed backend, so an actual hosted sign-in was not established and no deployment or push was performed.

Adapted the shared game shell and Cards Against Humanity for narrow screens. The 390px CSS rules now use a two-column hand at 390–361px, a one-column hand at 360px and below, 44px controls, full-width card lobby decisions and pack controls, a sticky submit/clear action row, compact prompt cards, ordered-answer move targets, and a scroll-safe one-column card catalog dialog. The login and backend startup pages also gain explicit 600px/dynamic-viewport sizing and 48px controls.

Verified:
- Focused preview, access, Pages and Card UI tests: 25 passed.
- Additional origin/OpenFront regressions: 6 passed.
- `npm run lint` — passed.
- `npm run build` — passed with the existing Word Hunt and index chunk advisories.
- Safari was rendered at a 574px CSS-content view with the connected/connected-mobile shell and card shelf; exact 390px physical/hosted interaction remains unverified.
- Final `npm test`: 241 passed, 2 failed, 2 skipped. The two failures remain environment/media fixtures: `bandle-media.test.js:114` receives 404 instead of 206 for the absent private-media byte range; `songless-archive.integration.test.js` cannot start `ffmpeg` (`ENOENT`). OpenFront origin rejection was corrected and passed focused re-testing.

**Next:** deploy/push only with separate authorization, then verify a real branch-preview login and post-login Socket.IO/API flow. After hosted preview works, test Cards Against Humanity at 390px with a real touch device and complete lobby, hand, judge/result and card-catalog interactions. No media was copied or modified and no Jellyfin data was changed.

## Unslop pass — 2026-12-14

Polished the first-screen hero in `client/src/club/unslop.css` at the 600px mobile breakpoint. The pass keeps the existing Afterhours copy and card-art moment, but replaces the scaled 260×220 desktop-art treatment with a fixed 240×176 composition and 112×152 cards positioned on the 4px rhythm. Direction: a private, warm, competitive game night; late-night living room and printed game cards; the card pair is the visual moment and the asterisk/smile glyph pair is the consistent signature. Audit signs remaining on the old source are presentation-only and already overridden by the final Unslop stylesheet: no interface emoji, hue gradients, gradient text, glow, or extra badge treatment is used in the live hub.

Verified in the live local Safari page with the game server running: the desktop hub rendered with the room-directory state connected, and Safari resized to a 574px CSS-content view showed the mobile breakpoint and the updated card composition. This is CSS/mobile-breakpoint evidence only. A 390px physical-device or hosted check remains unperformed, and no gameplay claim is made.

Verification:
- `npm run lint` — passed.
- `npm run build` — passed; existing Word Hunt and index chunk advisories remain.
- `git diff --check` — passed.
- `npm test` — 239 passed, 2 failed, 2 skipped; `bandle-media.test.js:114` received 404 instead of 206 for private media byte-range access, and `songless-archive.integration.test.js` could not start the audio renderer because `ffmpeg` is missing (`ENOENT`). The remaining private-media fixtures and ffmpeg environment are outside this CSS change.

**Next:** If this stage should continue, use automated layout coverage for the join-bar target states; physical-device behavior remains unverified. The source change is confined to `client/src/club/unslop.css`; no deployment, media copy, or push was performed.

## Google Snake modes — implementation checkpoint — 2026-12-11

Tasks 1–9 are implemented and passed task-level review; the consolidated final-review fix wave also passed scoped re-review with all eight findings addressed and no new breakage. Implementation commit `0cdfddd` (`feat(snake): add Google Snake modes and Blender rules`) was fast-forward merged and pushed to `origin/main` from `6a29416`; final integration-checkpoint commit `83085cc` was also pushed. The remote includes both commits, and no game source changed after validation. The [approved spec](docs/superpowers/specs/2026-12-10-google-snake-modes-design.md) covers 23 entries: Classic, Wall, Portal, Cheese, Borderless, Twin, Winged, Yin Yang, Key, Sokoban, Poison, Dimension, Minesweeper, Statue, Light, Shield, Arrow, Hotdog, Magnet, Gate, Bridge, and Peaceful, plus Blender (a composition selector, not a rule). Removed Multi and mod-only Chess/Candy are excluded. The UI retains keyboard/direction-pad controls and 1/3/5 fruit choices (default 3) and per-configuration best scores.

The final-review fix wave makes Peaceful block invalid Key/Sokoban/Arrow/Hotdog moves without ending the run; models Gate as a directed half-cell boundary crossing distinct from Bridge tile entry; scopes Winged/Magnet occupancy by layer only in Dimension; keeps Portal pairs unavailable until both endpoints are exposed and unshielded; and seeds 1–3 distinct Shield placements capped by free neighbors. Key/Lock tiles now share a visible number with accessible labels. The wrapped-Wall terminal test checks body/layer alignment, score, fruit, and entities. A deterministic Poison+Winged snapshot-order test passes against existing code; no production ordering fix was needed. Project interpretations: a rejected Peaceful move leaves the entire state/timers unchanged; Gate crossing is one-way and maps to its paired exit; locked Portal pairs cannot be consumed until the partner is available. These details are not verified Google parity. The 210-pair smoke matrix remains non-exhaustive.

**Fresh final verification (2026-12-11):** `node --test server/snake-rules.test.js server/solo-rules.test.js` — 119 passed, 0 failed; `npm test` — 241 passed, 0 failed, 2 skipped; `npm run lint` — 0 warnings/errors; `npm run build` — succeeded with Vite chunk advisories (`index` 509.12 kB, `WordHunt` 2,062.73 kB minified). The earlier Songless timing failure did not recur on the fresh full-suite run, and no unrelated Songless change was made. No browser, Safari, CUA, live keyboard/pad or high-score persistence checks, physical-device/hosted gameplay, or Google parity checks were performed. A successful build does not establish live gameplay. Final-review fix RED/GREEN and focused validation: `.superpowers/sdd/2026-12-10-google-snake-modes/final-review-fix-report.md`; the logged earlier full-suite run is `.superpowers/sdd/2026-12-10-google-snake-modes/final-npm-test.log`.

**Next:** No additional Snake implementation, merge, or push is planned. The separate local `main` checkout remains at `6a29416` with two modified tracked files and 3,133 untracked files; it was left untouched. Preserve all of that work, including unrelated OpenFront files and the CAH draft. Do not deploy. Broader Blender gameplay, live gameplay/persistence, physical-device/hosted checks, and exact Google parity remain unverified; browser checks remain forbidden. Board/speed presets remain out of scope.

## Route, stage, and difficulty selection design — 2026-12-11

The owner approved the design for start-stage, route-length, and existing-difficulty selection. Reviewed spec: `docs/superpowers/specs/2026-12-11-route-stage-selection-design.md`. Implementation plan: `docs/superpowers/plans/2026-12-11-route-stage-selection.md`. A fresh GPT-6 Luna reader check found no unresolved ambiguity.

Scope: add start tier and consecutive route length to Air Hockey, Coin Maze, and Traffic Jam; keep Traffic Jam board size independent; retain Minesweeper Easy/Medium. Route length is capped by the remaining tiers and does not wrap. CAH and Bandle clue reveals are excluded. Multiplayer route settings are host-selected and server-validated. Defaults remain tier 1 / all three stages / Traffic Jam 6×6. Preserve legacy saves and default best-time records.

**Current state:** Design and plan only; no gameplay source has changed and no tests, lint, build, or Safari checks have been run for this feature. Existing working-tree changes were preserved. The implementation plan is uncommitted; no source commit, push, deploy, or publish occurred.

**Next:** choose subagent-driven or inline execution for the approved plan. Then implement task-by-task with TDD; verify `npm test`, `npm run lint`, `npm run build`, and record selected-stage solo/multiplayer gameplay as untested; browser and physical-device checks are not required. Keep `IMPLEMENTATION_PROGRESS.md` unchanged until behavior is implemented and verified. Preserve the unrelated OpenFront duplicates and other existing changes.

## Google Snake modes design — 2026-12-10

The owner approved implementing the 23 current entries listed on the Google Snake Game Wiki: Classic, Wall, Portal, Cheese, Borderless, Twin, Winged, Yin Yang, Key, Sokoban, Poison, Dimension, Minesweeper, Statue, Light, Shield, Arrow, Hotdog, Magnet, Gate, Bridge, Peaceful, and Blender. Exclude removed Multi and mod-only Chess/Candy. The composable engine, mechanics/fidelity boundary, selector/Blender UI, and validation design were approved. The approved spec is `docs/superpowers/specs/2026-12-10-google-snake-modes-design.md`; the implementation plan is `docs/superpowers/plans/2026-12-10-google-snake-modes.md`. **No Snake implementation has started.** Await the owner's choice of subagent-driven or inline execution; before implementation, isolate the feature as directed by the worktree skill. Do not run Safari checks or use CUA.

Research is based on the community-maintained [Fandom mode index](https://google-snake.fandom.com/wiki/Game_Modes) and individual pages, cross-checked against the user-provided [NeuraPulse guide](https://neuraplus-ai.github.io/blog/google-snake-game-tricks.html), which lists 17 and omits six modes in the current Fandom index. Google does not publish an authoritative public mode list. Statue degradation timing and some Blender interactions are unclear; the design calls for documented core behavior plus clearly labeled, deterministic interpretations where references are incomplete.

**Next:** owner selects subagent-driven or inline plan execution; then isolate the feature and implement/test task by task. Preserve the current 20×20 board, 130 ms tick, 1/3/5 fruit setting (default 3), keyboard controls, and direction pad. Do not run a Safari check or use CUA. Keep untracked OpenFront files and the CAH draft untouched; do not deploy, push, merge, or commit without a separate request.

## Google Snake fruit behavior — 2026-12-10

The solo Snake game now starts with **3 apples** and offers 1/3/5 fruit-count choices; changing the count starts a new game. Each eaten apple is removed, adds one point and one body segment, and is immediately replaced on a free cell, avoiding the snake and all remaining apples. Refill is capped by available cells, and filling the board still wins. Food is rendered as coordinate-keyed elements with a short pop-in animation instead of transitioning the old apple across the board. The later Tasks 1–5 add rules for 13 special modes in the shared engine; mode selection/rendering remains pending Task 8, and board-size/speed presets remain out of scope.

Research: the user-provided [Google Snake Fandom all-pages index](https://google-snake.fandom.com/wiki/Special:AllPages) was blocked by Cloudflare during direct access. Its indexed [Multi Mode summary](https://google-snake.fandom.com/wiki/Multi_Mode) reports 1/3/5 fruits and a default of 1. The user-provided [NeuraPlus guide](https://neuraplus-ai.github.io/blog/google-snake-game-tricks.html) explicitly describes its reference list as third-party and subject to change. The requested implementation uses the 1/3/5 count setting but defaults to 3 per the owner's choice.

**Verification:**
- `node --test server/solo-rules.test.js` — passed 7/7, including initial count, consumption/refill, collision, tail movement and near-full-board victory. The new multi-fruit tests first failed against the prior one-food rules, then passed after implementation.
- `npm test` — passed 129, failed 0, skipped 2 (the existing Bandle-stem render and Socket.IO room tests).
- `npm run lint` — passed with 0 warnings and 0 errors.
- `npm run build` — passed; Vite emitted the existing Word Hunt chunk-size advisory (>500 kB).
- `git diff --check` — passed after the code and checkpoint edits. Diagnostics report no warnings/errors in `SoloClassics.jsx` or `solo-rules.mjs`.

**Next concrete work:** resume the next unfinished reference, Play Daily `/fermi`, as listed under Next concrete work below. No deploy, push, merge or commit was performed for this change. The pre-existing untracked OpenFront files and CAH draft remain untouched.

## GitHub feature-branch update — 2026-12-10

The local merge commit `445ad14` was pushed to `codex/game-club-expansion`; GitHub confirmed the feature branch at `445ad14` and `main` still at `723fc89`. The merge incorporates the local 15-commit history (including CAH temporary plays) and the then-current `origin/main`. Shared-chat code from `351ed62` was already merged into `main` through PR #13, so it was not duplicated. No PR was opened, `main` was not updated, and nothing was deployed.

The resolved documentation keeps both branches’ game updates and dated verification history. The card UI keeps the local temporary-play flow and the upstream `ClubIcon` treatment. Both temporary-play and public-lobby/mobile-chat CSS are retained. `server/staged-run.test.js` was adjusted because `createTrafficRun` now takes board size as its third argument; its legacy-v1 fixture explicitly builds a 6×6 route. No production traffic behavior was changed for this test correction.

**Media scope:** GitHub reports this repository is **public**. The eight curated `private-media` recordings and their charts already exist in `origin/main` at `723fc89`; they were inherited by the pushed branch, not added in the merge delta. The separate seven-track Bandle starter archive and additional stems from the shared chat were not pushed and are not live on the site. Do not add them to this public repository without resolving licensing and privacy; use private persistent storage or make a deliberate repository-visibility decision first. No credentials were staged.

The pre-existing untracked local CAH draft and OpenFront files whose names end in ` 2` remain untracked and untouched. Do not clean or reset the tree.

**Verification before the push:**

- `npm ci --include=dev --cache /private/tmp/game-website-npm-cache` — installed 133 packages. npm reported 5 high-severity audit findings; no audit fix was run.
- `npm test` — passed 124, failed 0, skipped 2. The skipped tests cover real Bandle-stem rendering and Bandle Socket.IO room integration.
- `node --test client/src/games/CardGame.test.js` — passed 5/5.
- `npm run lint` — passed with 0 warnings and 0 errors.
- `npm run build` — passed; Vite reports the existing Word Hunt chunk-size advisory (>500 kB).
- `git diff --cached --check` — passed; no unmerged paths remained.
- `git ls-remote origin` verified the feature-branch push at `445ad14` and `main` at `723fc89`.

No new Safari gameplay, physical-device, hosted, or deployment verification was performed as part of the merge. This checkpoint is a documentation-only follow-up to the pushed merge commit.

**Next:** if these local changes should land on default `main`, create/review a PR from `codex/game-club-expansion`; do not push directly to `main`. Resolve private hosting or repository visibility before adding the separate Bandle audio archive. Do not deploy without authorization.

## Project-wide browser QA decision — 2026-12-17

The owner removed Safari gameplay/UI checks from active instructions project-wide. Do not run, request, or require them, or add Safari-specific verification gates. Preserve historical browser evidence as history only. Record untested gameplay; automated tests/builds do not prove live gameplay. Physical-device or hosted verification is separate.

## Final CAH verification update — 2026-12-10 (after Task 5 fix round 2)

This update is later than the earlier `npm test` result of 110/110 recorded below; that remains a valid earlier run, but the standard default-parallel suite is not consistently green on this final HEAD (`98aae250`). After the one-line RESUME correction, two fresh `npm test` runs each ended 109/110:

- First run failed at `server/songless.integration.test.js:108`: `c.state.game.eligible` was false after waiting for the replacement client to enter round 2. `node --test server/songless.integration.test.js` then passed 1/1.
- The next full run failed at `server/cards.integration.test.js:77`: it attempted to read `hand` from `undefined` after waiting only for the third client's `submit` state.

These are two separate observed test failures. Cross-client state timing is a possible cause, not a proven cause. No source or test files were changed in this verification follow-up.

Other verification on this final HEAD:

- `npm run test --workspace server -- cards-rules.test.js card-catalog.test.js cards.integration.test.js game.test.js` — passed 27/27.
- `npm run test --workspace server -- --test-concurrency=1` — passed 110/110. Serial execution is green; the default-parallel `npm test` outcome remains inconsistent.
- `node --test client/src/games/CardGame.test.js` — passed 5/5.
- `npm run lint` — passed with 0 warnings and 0 errors.
- `npm run build` — passed with the existing Word Hunt >500 kB chunk advisory.
- `git diff --check 0b8e332 HEAD` and working-tree `git diff --check` — passed. `git --no-optional-locks status --short` was empty after that verification.

The owner waived browser gameplay/UI verification for this feature. The 390px interaction and gameplay paths remain unverified, not passed, and are not completion gates. No deployment, hosted, or physical-mobile gameplay claim is made.

## CAH temporary wagered plays — 2026-12-10

Tasks 1–3 implementation and the Task 4 UI changes are committed through `0b8e332`; browser interaction/layout behavior remains unverified and is waived as a completion gate. The Task 5 project-record changes are in `README.md`, `docs/requirements.md`, `IMPLEMENTATION_PROGRESS.md`, and this checkpoint. The existing intentional amendment to `docs/superpowers/plans/2026-12-09-cah-temporary-plays.md` was included with these four project records in commit `2ad4a717`; the later `c7ef907` commit only made the README/RESUME wording fixes.

The host makes one fixed match-wide choice in a Classic match before submissions are accepted; a new match resets the choice. Practice remains unchanged. A temporary play replaces the submitter’s normal primary hand play and contains exactly the prompt’s Pick count of trimmed, non-empty answers (maximum 500 characters each). Its stake is `max(1, ceil(roundsPlayed / 3 - 1))`, based only on rounds already resolved with a winner. The stake is deducted on acceptance; a winning play receives the stake back plus the normal round point, a losing stake is forfeited separately from the ordinary wager pot, and unresolved stakes refund if the submitter leaves or the round or match is canceled before judging, including when the host returns the match to the lobby. Temporary answer text is limited to current match memory, remains visible through the result view, and is discarded when the next round begins; it is not dealt, placed in draw/discard piles, saved, or added to a reusable pack.

**Implementation status:** server behavior and UI SSR coverage are present. The untested browser interaction/layout paths are waived as completion gates; this does not claim they passed.

**Commands run from this worktree root and outcomes:**

- `npm run test --workspace server -- cards-rules.test.js card-catalog.test.js cards.integration.test.js game.test.js` — passed, 27 tests, 0 failures.
- `npm test` — passed, 110 tests, 0 failures. Test fixtures printed wake-coordinator diagnostic messages; the command exited successfully.
- `node --test client/src/games/CardGame.test.js` — passed, 5 SSR regression tests, 0 failures.
- `npm run lint` — passed, 0 warnings and 0 errors.
- `npm run build` — passed; Vite emitted its existing large-chunk advisory for the Word Hunt bundle (>500 kB).
- `git diff --check` — passed after the checkpoint edit (exit 0; no output).
- `git --no-optional-locks status --short` — before staging, listed exactly these five modified files:

  ```text
   M IMPLEMENTATION_PROGRESS.md
   M README.md
   M RESUME.md
   M docs/requirements.md
   M docs/superpowers/plans/2026-12-09-cah-temporary-plays.md
  ```

**Untested behavior:** the fixed host decision, temporary submission form, payout/refund interactions, and responsive layout interactions were not manually exercised. Automated SSR/server tests do not establish browser gameplay. No hosted, physical-mobile, or live gameplay behavior is claimed.

**Next action:** no browser-specific gameplay verification is planned. Continue with other authorized project work and keep untested behavior clearly labeled.

## Cross-chat game updates — 2026-12-09

- Traffic Jam now offers 6×6, 7×7 and 8×8 solo/multiplayer boards, drag, directional-button, arrow-key and WASD input, a redesigned parking-lot board, server-propagated room size and solver-backed route coverage. The classic 6×6 best-time key remains readable.
- Air Hockey, Coin Maze and Traffic Jam store device-local bests for cleared stages and completed routes; Traffic Jam keeps separate route records by board size. Minesweeper keeps separate 9×9 and 16×16 bests. All show `N/A` until a win or route finish.
- Songless and Bandle setup now support multiple artist and genre chips in solo and room flows. Values within a group are alternatives; selected artist and genre groups combine. All and removing the last chip clear that group. Server-side validation applies Bandle filters to solo sessions and room rounds.
- Added or restored [docs/game-controls.md](docs/game-controls.md), [docs/REFERENCE_FIDELITY.md](docs/REFERENCE_FIDELITY.md), and [docs/STAGE_TRAFFIC.md](docs/STAGE_TRAFFIC.md). The supplied audio archive remains outside Git and public assets.
- Verification: Traffic Jam rules/solver tests 18/18, focused real-client race/co-op integration 1/1, Songless rules 6/6, Bandle filter/media tests 5/5 and best-time helper tests 2/2 pass. Lint and build pass. The build retains the Word Hunt chunk-size warning. The archive-backed Bandle room integration needs `GAME_ARCHIVE_ROOT`; physical iPhone/iPad Safari touch, keyboard and audio behavior remain unverified.

## Bandle and supplied-stems integration — 2026-12-08

Implemented Bandle solo and multiplayer with layered shared-clock stems and one-instrument-at-a-time playback with Previous. Competitive rooms keep individual progress and scores; cooperative rooms share progress and score. Added private answer state, round timers, host controls, public-room support and protected clip grants. Songless and the radio now use the merged private catalog; unknown archive metadata remains unknown and unverified clean/hit labels remain off.

Audited the supplied archive in private staging, outside Git, public assets and build output. Of 1,033 folders, 945 are Bandle-ready and 88 were retained intact under `Missing parts/`. All 7,179 audio files decoded. 990 supported full originals became 981 unique originals after deduplication; 43 AAC `.m4a` originals were excluded by the requested format policy. The six eligible stem roles have zero measured start-time and duration spread at 44.1 kHz stereo. The archive and manifests were not uploaded.

Verification: archive audit unit tests 12/12; focused Bandle/Songless tests 9 passed and 1 archive-backed test skipped without `GAME_ARCHIVE_ROOT`; archive-backed real-stem rendering, Songless/radio catalog and two-client Socket.IO room checks passed. `npm run lint`, `npm run build` and `git diff --check` pass. The full sparse-checkout suite reported 86 passed, 4 failed and 2 skipped: four failures reference absent files `private-media/audio/abba-dancing-queen.mp3`, `openfront/scripts/club-gateway.mjs`, `functions/_middleware.js` and `wake-worker/index.js`.

Safari desktop and correctly configured Responsive Design Mode at 392 CSS pixels verified Bandle setup and play controls; joining Bass during a layered round kept the shared playback clock moving. Desktop single-instrument Previous/Next controls were checked. On public Bandle.app, I reviewed the menu and Past 7 Days, saw the daily result, completed one free past-day round via reveal (`Killing In The Name`) and progressed through another round. This is browser emulation, not a physical iPhone/iPad check. Still needed: real iOS audio/touch, keyboard and background behavior, and a private persistent hosted media volume. No deployment was performed; the supplied archive and manifests remain outside Git.

See [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) and [docs/BANDLE_MEDIA_AUDIT.md](docs/BANDLE_MEDIA_AUDIT.md) for the verification record and exact local run command.

## Mobile lobby/chat touch review — 2026-12-08

Reviewed merged PR #12 at `36365cb116af8b280da924e61cc0cb2822c631df` on local branch `codex/mobile-lobby-touch-fixes`, applying the installed Unslop audit sequence as a focused mobile polish pass. Moved the Public lobby switch out of `.aside-note`, which is hidden below 800px; only mount its wrapper when the room supports visibility; added 44px targets for the lobby switch, directory join action and chat send button; set the chat input to 16px for touch Safari; allowed long host names to wrap; raised tiny mobile metadata; and enabled momentum scrolling in the chat transcript.

Safari desktop preview toggled the room public and delivered a room-chat message. The only-player room closed when leaving, before its directory card could be reviewed; the production preview is password-gated. The first Responsive Design Mode attempt mapped 393px/3x to 131 CSS pixels. A later Bandle-only check used 1179×2556 at 3x (392 CSS pixels); it did not retest the lobby directory or room chat. `npm run lint`, `npm run build` and `git diff --check` passed; the build retains Vite's large-chunk warning. Physical-device behavior for the public directory, Join target, long host names, switch/send targets, keyboard focus and nested chat scrolling remains unverified.


## Room-only lobby chat — 2026-12-04

Every multiplayer room now has a Discord-style `#room-chat` directly beneath the player list. The shared transcript is server-authoritative, limited to the latest80 messages, and broadcast only to players in that room; another room receives an independent empty transcript. It has avatars, an online count, sender names, timestamps, autoscroll and a compact composer. The disliked Songless chat/reaction UI was removed; Songless now uses the same room chat without exposing song titles during active rounds.

Implementation is local on `asumdoud-public-game-lobbies`; no push, merge or deployment. Verification: final `npm test` passes all98 tests, including a real-socket cross-room isolation assertion; `npm run lint`, `npm run build` and `git diff --check` pass. Safari desktop created a room, showed the chat directly below the crew, and delivered “Hello from Safari QA” with its sender and time. Safari's responsive design shortcut did not engage and screenshot capture was blank despite the live accessibility tree, so390px/mobile visual behavior and physical touch remain unverified. No further browser verification is planned.

## Public lobby discovery — 2026-12-04

All multiplayer waiting rooms now start private and expose a host-only Public lobby switch. Turning it on lists the room on the signed-in home page with game, host, mode, reserved seats and a direct join action; active non-Songless games disappear from the directory until the host returns them to the lobby. Songless retains its continuous-room listing and late-join behavior, while solo card practice remains unlistable. A non-host cannot change visibility, and the server directory exposes only public joinable summaries, not room/game state.

Implementation is local on `asumdoud-public-game-lobbies`; no push, merge or deployment. Verification: `npm run lint`, `npm run build` and `git diff --check` pass, and the final full `npm test` passes all98 tests. One earlier parallel full run flaked in the existing card integration test while reading a newly-started state; it passed immediately with the lobby test and on the final full rerun. The production build retains the existing Word Hunt chunk-size warning. Safari desktop rendered the new home-page directory, but the local focus-restoration guard blocked navigation controls before a live UI discovery/join could be completed; 390px and physical touch behavior remain unverified. No further browser verification is planned.

## Render wake rate limit — 2026-11-29

The owner reported the startup error. Render MCP shows the Game-Website service not suspended and its `main` deployment `f3e4413` live; no recent service failure or wake workflow run was found. The owner observed `/api/access` returning HTTP 429 with `x-render-routing: hibernate-rate-limited`, while Pages returned 502 from `/__club/wake`. The earlier Pages code treated this upstream response as an error before dispatching. The reason or duration of Render's rate limit has not been established.

The local Pages change reports 429 separately, pauses wake and readiness checks for `Retry-After` or 60 seconds when absent, and resumes after the limit clears, within the existing two-minute deadline. It does not dispatch while rate-limited. This improves recovery but cannot remove a persistent Render limit. `npm test` passed 97 tests before the final additional regression case; 19 focused Pages/wake tests, `npm run lint`, `npm run build`, and `git diff --check` passed afterward. Build retains the Word Hunt chunk warning. The initial lint failed because dependencies were missing; `npm ci --include=dev --no-audit --no-fund` restored them. Hosted Pages/Render DNS and connections were unavailable from this environment; browser UI and a real cold-start after this change were not verified.

No deployment, push, or cloud configuration change was made. Next, investigate the rate-limit duration and cause with Render if it persists; deploy only with authorization, then verify a real cold wake, sign-in, and mobile/desktop behavior. A backend or plan change may be necessary if Render continues to throttle wake requests.

## Private OpenFront gateway — 2026-11-16

The local worktree now has an experimental private-mode gateway, browser ticket handoff, hub session bridge, Ed25519 JWT signing and verification, and Docker supervisor configuration. It is not the complete OpenFront API: account, store, progression, ranked matchmaking and other upstream features remain unavailable and may appear in the UI. The bridge and active games are in memory. Guest lobby re-entry works while the host stays; upstream closes a private lobby when its host leaves. Secrets are not committed. See README for the intended Render and Pages settings and rollout steps. Nothing has been pushed, deployed or changed in cloud configuration.

Verification: the real master and worker were started with the gateway and a temporary hub; automated local checks created a lobby, rendered an invitation page, joined two separate club sessions, rejoined a guest, started a two-player match, reconnected that guest in-game, and closed its socket after logout. Fake-upstream tests cover ticket single use, origin rejection, signing-key stability, bridge misconfiguration and logout; Pages forwarding and launch tests pass. Hub suite 94/94, lint and build passed; OpenFront Node 24/npm 12 build and typecheck passed with upstream CSS and chunk warnings. A computer-use attempt reported a Start Page with an unverified/missing URL and explicitly instructed stopping; no desktop/mobile gameplay was checked. Docker and Podman are unavailable, so the real image build and container startup remain unverified. Hosted operation, Render security boundary, actual browser handoff, complete gameplay and optional features remain unverified. OpenFront's dependency install reported 17 audit findings; none were automatically fixed.

Next: verify the current changed tree and rerun `npx --yes --package=node@24.15.0 --package=npm@12.1.0 -c 'cd openfront && ./node_modules/.bin/tsx --test tests/private-club-smoke.mjs'`, OpenFront build/typecheck, hub `npm test`, `npm run lint`, `npm run build`, and `git diff --check` after any changes. Verify a real Docker image and hosted behavior only after explicit rollout authorization. Do not claim a complete replacement API or production readiness. Preserve all other unfinished games below.

## Private OpenFront direction — 2026-11-16

The owner wants a small custom setup for roughly ten club members and explicitly chose the existing website login for OpenFront access. A compatible production OpenFront API has not been identified; the replay stub is not one.

Started the hub side of a session handoff: with an explicitly configured bridge secret and enabled club password gate, an authenticated same-origin browser can obtain a 30-second single-use ticket. A secret-authenticated game service can redeem it for a separate session and check that session against the still-active club login. Logout and expiry invalidate tickets and bridge sessions; in-memory state is lost on backend restart. The feature is disabled by default. This is only a foundation: there is no game-side consumer, browser handoff or HTTP/WebSocket enforcement yet; do not set the secret or claim private play works.

The Pages login cookie is host-scoped to the hub; the separate Render OpenFront hostname cannot directly read it. Merely linking to that public hostname, setting CORS, or enabling OpenFront's `GAME_ENV=dev` would not enforce club access. The fork uses separate absolute paths for its assets, game HTTP routes and WebSockets, and expects API-backed discovery and authentication. The game-side trust boundary must prevent direct-origin bypass, fail closed when the hub is unavailable, preserve revocation, invitations and reconnects, and handle already-open sockets after logout. Full OpenFront features remain unfinished and must not be represented as complete.

Verification: all 92 tests passed via `npm test`; `npm run lint`, `npm run build` and `git diff --check` passed. The build retains the existing chunk warning. Next: implement the browser and game-side handoff, protect every HTTP and WebSocket path, and implement the API-free game path; then verify logout, origin denial, private lobbies and WebSocket reconnects through automated checks. Current local Node is 26.13.1/npm 11.20.0, incompatible with OpenFront's Node 24/npm 12 requirements; Docker was not available. No deployment, external configuration or gameplay verification was performed.

## OpenFront Render deployment investigation — 2026-11-16

Render's Openfront service deploys `main` from `openfront/` with Docker. Its only deployment (commit `33b6b60`) failed during `build-source`: the build stage omitted archive inputs including `.dockerignore`, `Dockerfile`, server configuration and license files. The local Dockerfile now copies those files, and `.dockerignore` no longer excludes them or tracked replay/split-package scripts from the source archive. A simulated build-stage source archive succeeded and included the previously missing files; Docker is unavailable locally, so the complete image build, runtime, hosted gameplay and source download are unverified. Hub lint, build and 90 tests passed; the build retains the existing chunk warning.

Cloudflare Pages `game-website` production deployed commit `e58bd8c` successfully, proxies to the separate Game-Website Render backend, and has no `VITE_OPENFRONT_URL` configured. OpenFront still requires a compatible external API, issued server key and registry configuration; this repository does not include that API. Its Render URL is publicly accessible independently of the hub login. Render environment variables were not readable through the available MCP tools. No cloud configuration, deployment, push or merge was performed. Next: review and publish the local fix only with authorization, verify a real Docker build and hosted startup, arrange the API and appropriate private access controls, then configure the hub link and verify end-to-end play. Other unfinished games remain tracked below.

## GitHub Actions wake pathway — local development, 2026-11-15

The owner requested development of the on-demand pathway and chose a shared maximum of one dispatch per two minutes and 48 per rolling 24 hours. `.github/workflows/wake-backend.yml` runs a bounded Render health check on a GitHub runner. `wake-worker/` supplies a non-public Worker and SQLite Durable Object that reserves the global budget before dispatching fixed workflow/ref; its GitHub token remains in the Worker secret. Pages uses the coordinator when its `WAKE_COORDINATOR` binding exists, checks readiness before dispatch, validates same-origin POSTs, and reports dispatch/limit errors; with no binding it preserves the previous browser wake. README documents setup, security and limitations. Anonymous callers can exhaust the global budget: it limits usage but does not authenticate visitors.

Local verification: 89/89 tests, lint, client build and Wrangler 4.161.0 dry-run compilation of both Workers passed; build retains the existing Word Hunt chunk-size warning. A real local Pages/Worker binding with an intentionally invalid test token reached GitHub, received 401, returned the sanitized 503 and suppressed a second dispatch during cooldown. Local helpers were stopped and their generated state removed. Successful workflow dispatch, actual GitHub runner timing, a real Render cold start through the new path, and desktop/mobile UI were **not** verified. A computer-use attempt previously stopped on an unverified Start Page URL; no UI workaround was used. No real credential, binding, Worker, workflow deployment, push, merge, or production configuration change was made.

Next: reconcile this branch with latest `origin/main` (which includes login-session changes) without losing either history; the tests above ran on this older branch, not the combined tree. GitHub requires the workflow on the default branch before a `workflow_dispatch` can succeed, so branch preview alone cannot fully verify it. Arrange a safe authorized test strategy and scoped Actions-write credential, then separately authorize Worker deployment, secret/binding configuration and production changes. Do not send credentials in chat or claim a simulated test proves production wake reliability.

## Render wake investigation — 2026-11-15

The owner reports that the merged retry change still fails for visitors. PR #5 is merged; Render's live deployment is main commit `92147865` and production Pages serves the retry script. A production navigation without executing JavaScript returned the startup screen at 21:26 UTC. Render had no logs after November 14 until a direct `/health` request at about 21:27 UTC: a new instance started and returned 200, after which Pages readiness returned `ready` and `/` redirected to login. This direct request woke the shared production backend, so a fresh cold test needs another idle period; it does not establish why a visitor's browser requests fail. One earlier Safari preview cold start succeeded, but the owner reports repeated failures in practice. No fix is proven and no source changes or deployment were made. Safari computer-use reported an unverified Start Page URL and instructed stopping that attempt; no UI workaround was used. Next identify the affected browser, device and exact site URL, reproduce a cold start through the affected browser without separate direct requests, and inspect browser network/CSP and Render evidence before choosing a fix. Preview shares the production backend.

The owner confirmed Chrome on Mac and Windows visiting `game-website-ez4.pages.dev`. On a fresh cold attempt Chrome's console reported `net::ERR_BLOCKED_BY_CLIENT` for the direct Render `/health` request, while Pages readiness returned `{"state":"waiting"}` / 503 and Render recorded no startup. This establishes that at least this browser's client-side blocker prevented the wake request; the specific extension or setting is unknown and disabling it has not yet been verified. Repeated no-CORS requests cannot overcome this. The owner was advised to sign out to revoke a session cookie inadvertently included in diagnostic headers; never record or reproduce it. Next confirm the blocker by temporarily allowing the Render host, and investigate a reliable server-side wake path rather than claiming the retry loop fixes blocked clients. Prior Pages-to-Render checks did not reliably wake the service; alternatives requiring external infrastructure, account configuration, costs or a paid plan need owner approval. Do not silently bypass browser protections.

The owner cannot identify the blocker and selected server-side investigation. At 22:00 UTC the existing Pages `/health` proxy returned Render 502 `x-render-routing: no-deploy` immediately while cold, with no Render startup logs; this is direct evidence that simply moving the same wake fetch to Pages is not sufficient. Render's free-plan documentation says 750 instance hours/month are shared across free services; a continuous keep-alive would consume nearly all of them and could cause suspension. A separate on-demand runner and credentials or a paid always-on service would require a decision and verification; no reliable server-side solution is implemented yet.

The owner selected investigation of on-demand GitHub Actions. Actions is enabled in the private repository; no project-owned workflow currently exists. GitHub's documented workflow-dispatch API can start a runner, but requires an Actions-write credential and a `workflow_dispatch` workflow present on the default branch. Dispatch is asynchronous and untested here; a publicly accessible Pages wake route must be protected against unlimited dispatches, including distributed concurrent requests, and must not expose credentials. GitHub-hosted private-repository runner usage and GitHub API limits apply. A secure implementation would need a narrowly scoped credential, shared abuse/rate limiting, explicit failure reporting, and a real deployed cold-start test. No credential, workflow, secret, cloud configuration, production deployment, or GitHub run was created. The user chose investigation, not production rollout.

## Render wake retry investigation — 2026-11-13

**Cold-start test:** On the owner's indication that Render was cold, Safari opened the deployed preview `cc3287b1` with an invitation query and displayed the wake screen. Without a separate direct request, Render logs show a new instance starting at 18:08:52 UTC and listening at 18:08:59; within 35 seconds Safari reached the login page with the original invitation in `next`. This is one successful real cold-start test of preview commit `53184ff`, not proof of reliability in other browsers or conditions. Preview login POSTs remain blocked by its unapproved backend origin; actual sign-in and mobile were not tested. No production deployment was performed.

PR #4 reached production, but the owner reports the wake screen times out. Live Pages returned Render `502` / `x-render-routing: no-deploy`; a direct request to Render `/health` completed in 22 seconds and Pages subsequently returned the login page. This demonstrates direct wake can work, but does not establish why the browser's request failed. The existing wake code sent only one direct request; opaque no-CORS responses cannot reveal a 502, so the follow-up retries direct health requests sequentially, with bounded timeouts, until readiness or the overall deadline. It remains a hypothesis, not a proven production fix.

The owner approved setting the Cloudflare Pages preview `BACKEND_ORIGIN` to the existing production Render service for preview tests. Preview commit `fa16070` built successfully; when the backend was warm its readiness endpoint returned 200 and `/` redirected to login. A credential-free login POST from the preview origin returned 403 because the backend does not allow that origin; preview is not a full login/game test and is not isolated production data. All 81 tests passed before a follow-up cancellation test; all eight focused Pages tests, lint, build and Wrangler compilation passed after it. Safari desktop cold-start verification is recorded above; mobile and other browsers remain unverified. Do not merge or deploy to production without the owner's direction.

## Render wake-up follow-up — 2026-11-13

PR #3 was merged and deployed; the owner reported repeated startup loops. Pages returned Render 502 `x-render-routing: no-deploy` and readiness returned 503. A direct request to Render returned 401 after the service started, after which Pages redirected to login. This is evidence that the direct request recovered the service, not proof why the Pages requests failed to wake it.

The local follow-up makes the browser issue a credential-free, no-CORS request directly to the configured backend `/health`, concurrently with the existing Pages readiness checks. It reports direct connection failure and retains the timeout/retry and private access gate. The change is **not deployed**; a genuine hosted cold-start and browser UI behavior remain unverified. Computer-use reported the desktop locked or secure; no shortcut or UI workaround was used. Six Pages tests passed, including a simulated backend that wakes only from the browser request; lint, build and Wrangler compilation passed. The full suite had 79 passes and one timed-out Coin Maze integration test; that test passed when rerun alone. Next: verify a real cold start after separately authorized deployment. Do not push or deploy without the owner's request.

## Backend startup screen — 2026-11-12

The owner reported Cloudflare Pages displaying “The club sign-in service is unavailable.” Cloudflare production `BACKEND_ORIGIN` points to the Render Game-Website service. Render returned 502 `x-render-routing: no-deploy` before a new instance started; once running, `/api/access` returned 401, `/health` 200 and Pages redirected to `/login`. The service uses Render's free plan, which can spin down after idle. An earlier deployment also failed because `CLUB_PASSWORD` was missing or too short; the current deployment is live.

This worktree adds a Pages startup screen for failed document/login GET requests, with bounded readiness polling, original-URL reload, an explicit error/timeout and manual retry. It does not retry POSTs, assets, APIs, audio or sockets and does not bypass the access gate. These changes are local and **not deployed**. Full suite passed 78 tests before the final startup UI behavior test was added; all 5 Pages tests, lint and build passed. Build reported an existing large-chunk warning. Dependencies restored using `PATH="$HOME/.nvm/versions/node/v26.10.0/bin:$PATH" npm ci --include=dev --no-audit --no-fund`. Wrangler 4.161.0 compiled the Pages Functions locally.

Verification on 2026-11-12: Safari desktop displayed the startup screen using a local Node adapter against the live Render backend. The backend requests timed out at 8 seconds three times, then returned 401 after another direct health check, and the screen redirected to `/login?next=%2F%3Froom%3Dinvitation`. The first login response could not be decoded because the temporary Node adapter passed through compression headers after Node decompressed it; correcting the adapter and reloading showed the real login page in Safari. A separate local-adapter request confirmed the invitation redirect and live login response. This does not verify a deployed Cloudflare Worker or prove which request woke Render. Error/retry, real two-minute timeout, and 390px mobile behavior remain unverified; computer-use reported the desktop locked or secure and stopped the attempt. The temporary server was stopped. No further browser verification is planned; deploy only if separately authorized. Normal game continuation remains Play Daily /fermi below.

On the next attempt, the owner reported the desktop unlocked, but computer-use again blocked typing with “desktop is locked or secure.” No alternative UI route was used; the temporary fixture was stopped. Desktop error/retry/timeout and mobile behavior remain unverified.

The owner clarified Command-L is their custom lock shortcut: an earlier address-bar shortcut caused the locks. Do not send Command-L. A subsequent attempt using the address bar directly was blocked by the desktop focus-restoration guard; the owner was working in another browser, so the attempt stopped rather than interfere. Error/retry/timeout and mobile behavior remain unverified.

**Current checkpoint: signed merge de4c6ce9eb3e15def9bd74334b0de0f944b7f975 was pushed to origin/main on2026-11-12 and independently verified with git ls-remote. It combines friend’s main96abf0b/OpenFront PR #2 and all stage1–10 work through64321f8 (Tile Fit source18d77a3). Current branch main tracks origin/main; both histories and original feature branch are preserved. No deployment. Historical per-stage “local/unpushed” statements below are superseded by this main integration. Next: Play Daily /fermi.**

When the owner says **continue**, read this file, IMPLEMENTATION_PROGRESS.md, docs/requirements.md and docs/AGENT_HANDOFF.md, then current source/Git state. Do the next concrete stage; do not repeat resolved questions. Update this file as work changes. The owner explicitly expects credit-limited sessions.

## Live checkout / Git
`/Users/sgranados/Documents/ChatGPT/Vibe Coding in a Google Doc/Game-Website-main`
Remote `git@github.com:Asumdoud/Game-Website.git`; SSH works. GitHub connector cannot access this private repo; Safari confirmed the Private badge and zero open PRs immediately before this integration. Initial main59c2286 advanced to96abf0b with PR #2/commit2cf6d8c. Current local branch `main` tracks origin/main; feature branch `codex/game-club-expansion` remains intact at64321f8. Inspect Git for the exact signed merge/follow-up checkpoint. This request authorizes the main merge and normal push, not force pushes, deployments or future unsolicited pushes.

Parent folder has the original ZIP and baseline backup, not current source. Parent AGENTS.md points to this checkout.

## Next concrete work

0. **Stage10 Tile Fit is implemented/verified and signed as18d77a3; read docs/STAGE_10.md.** Full76tests passed, focused9rule/integration checks and lint/build clean. Safari natural solo900/18pieces and co-op1670/20pieces,11-block oversized placement/multi-clear/combo/host/recovery/390px/drag/keyboard verified. Race private boards/reload/Alice3720/33natural finish and winner verified; Bob background seat was left/retired, not a second natural browser finish. Automated real-client integration finishes both naturally. Exact seed/oversized sampling/animation identity not claimed; physical touch/hosted play untested. Now integrated in main; no deployment.
1. Next unfinished game: **Play Daily /fermi numeric estimation**, https://playdaily.org/fermi. Establish numeric/arithmetic/suffix/unit input, factor-of-ten survival/streak/progression, explanation/source/calculator/scratchpad/results/save behavior from available reference materials. Then implement a faithful full solo loop and private competitive/cooperative modes using original verified question data and safe arithmetic parsing (no arbitrary code evaluation). Preserve all existing stages.
2. Existing fidelity work remains in docs/REFERENCE_FIDELITY.md: CAH settings/house rules/visuals/co-op and current outlined-glyph official PDF validation; Coin/Air/Traffic procedural/stage/clock/results. Keep full reference copying/close visual style as the quality bar for each new listed game, not renamed thin prototypes.
3. Full matrix still includes completing OpenFront integration/validation (its separate fork is now preserved under openfront/; Frontier is not it), ev.io,2018blue-G console adventure, other Play Daily games, all interactive Doodles/Search games and missing solo/bot/practice/competitive/co-op modes. The finite complete Doodle/Search manifest is still required. See IMPLEMENTATION_PROGRESS.md/docs/requirements.md; resolved requirements must not be re-asked.
4. Final design remains animated2D/no3D, shared theme/radio/audio isolation. Cloudflare Pages frontend chosen, backend undecided, hosted HTTPS/WebSockets unverified. No deployment, external account changes, unsolicited push/merge or friend-agent contact.

## Current stage3 evidence and tooling
-25 tests pass: existing16 plus5Songless rule cases,1co-op rule case,1real-client integration and2Pages middleware cases. Real clients cover shared deadlines, bounded opaque audio, private answers/unlocks, scoring, warmup late joins, token reconnection, host transfer, auto reveal/advance, restart, private discovery and co-op. An early integration test timed out because its test client was deliberately disconnected before reuse; corrected the fixture to create a new client. Final suite passes.
- Follow-up3access/Pages tests passed after strict authenticated-status validation and login changes; lint clean, production client build passed. Wrangler4.160.0 `pages functions build functions --outdir /private/tmp/gameclub-pages-build --compatibility-date 2026-11-10` compiled successfully; no deployment.
- Safari: complete5-song solo run (Bohemian1s→6,417points; wrong guess and3s unlock persisted across reload; skips/results/best6,417). Actual WebAudio clip playback. Two Safari tabs completed cooperative ABBA round: shared1s unlock, Bob correct→team7,187 visible in Alice tab, next rounds automatically reset0.1s and preserve score. Alice left→Bob became host. Both test seats left, extra tab closed.
- Dark/light animated hub/co-op views inspected; OS-quarter-size window checked (1800physical px screenshot, not a390px mobile viewport). Edge drags did not establish a smaller viewport. Later Vite QA iframe successfully checked actual390px CSS layout for Songless and cards in Safari. Physical touch, reduced-motion runtime, long-song maps and hosted HTTPS Pages WebSocket flow still unverified.
- Historical browser-preference note: the 2026-11-10 Safari preference was superseded on 2026-12-17; no browser-specific QA is planned.
- Dev processes last used: backend tool session60694, Vite4010/port5173. Do not assume current process has latest server edits: detect/restart backend as needed. No extra3D dependency or deployed hosting was created.

## What stage1 actually contains
- Original games preserved: Wild Cards, Frontier, Daily Five.
- New Sketch & Guess/Picture Telephone normal modes with server authority, secret views, settings, clocks, scores where appropriate, disconnect/reconnect/host/leave handling.
- Snake/Minesweeper rules and UI; full local A Dark Room source, licenses/attribution/theme bridge.
- Shared light/dark styling, shelf search/filter/invites/recovery feedback.
- Persistent radio with local file queue and full controls; optional server-only Jellyfin proxy; audio focus hides/pauses for Songless/Bandle/Layered/Rhythm Plus and metadata-marked future audio games. Queue/position returns paused. Those music games are not implemented merely by this policy.
- Build can be served with Node via npm start; no deployment. README and docs/game-controls.md contain commands, hosting routes and honest limitations.

## Stage2 verification (historical)
Final checkpoint2 verification:16 Node tests pass: original9 plus private HTTP app/media/session/logout, production private Socket.IO handshake, all8media hashes/sizes/ranges/charts, rhythm taps/holds/misses/ghosts/validation. Source lint, production build and git diff --check pass after the source-selection fix. Backend serves built client.
Browser: before Safari preference, IAB completed2-client sketch (synced stroke/private word/correct guess) and3-client telephone; Mines safe opening/save/Flag. Safari JS verified themes, local WAV continuity, Snake score/collision, A Dark Room fire→forest/save/theme. Fixture verified radio pause/hide/position preservation for music IDs.
Stage2 Safari: eight copied Club library tracks loaded; Dancing Queen actual audio playback; original rhythm practice playback; record D hold0.54s and F tap, stop/replay →3Perfect/3,000score/100%accuracy/9ms mean offset. Queen Don’t Stop Me Now loaded361-note chart and3:29 audio, played/paused at4s with ghost/miss scoring. Return to hub restored Dancing Queen queue1 paused at6.5s. Native accessibility tree sometimes omits panel after popup change; screenshot confirmed correctly rendered view, not app crash. Source selection now resets stale chart/duration and clears dropdown on practice selection.
No authenticated live Jellyfin streaming/stems, physical mobile/390px behavior, full upstream endgame, multiplayer, chart import/export browser flow, or hosted HTTPS login tested. Temporary HMR split error fixed earlier, not outstanding.

## Owner decisions (do not re-ask)
- Console game =2018 Google Search blue-G letter hunt.
- “All Google Sketches” = every interactive Doodle **plus** Search games, including Champion Island and multiple Halloween games. Not just three examples.
- Universal theme and radio required. Radio must disappear AND pause in audio-dependent games.
- Rhythm Plus additionally required.
- Friend has own more available/higher-usage agent, useful for external work. No identity/branch/channel given; don't contact/assign without owner instruction. See handoff.
- Browser QA: the owner removed Safari checks from active instructions on 2026-12-17. Do not run, request, or require Safari gameplay/UI QA or add Safari-specific verification gates. The earlier browser preference note is superseded.
- No site publication/deployment without request.

## Media: latest resolved instructions and copied set
Owner confirmed the whole library was cleared, then clarified we need **only some songs** to make the games fun. The entire site is for friends only. Copying/uploading this small set to the private GitHub repo is explicitly authorized. Original files must remain unchanged. Do not re-ask the whole-library question.

Eight selected recordings have been copied via MCP to /Home/Downloads/Game-Website-media-2026-11-10 and read through the existing SMB mount /Volumes/Vulkan3's Umbrel/Downloads/Game-Website-media-2026-11-10. No SSH connection to Umbrel was used. Original media wasn't edited/deleted. Copies were transcoded to160kbps MP3 (total41.9MiB) in private-media/audio; manifest records sizes, SHA256 and duration. Artists/titles: ABBA Dancing Queen; Eminem Lose Yourself; Queen Bohemian Rhapsody and Don't Stop Me Now; Nirvana Smells Like Teen Spirit; Linkin Park In the End; Michael Jackson Billie Jean; Coldplay Yellow. Source metadata/user confirmation recorded, no public-domain/license claims invented.

scripts/import-starter-audio.py accepts --source-dir for a directory of verified copies. scripts/build-starter-charts.py creates editable onset-detected beginner drafts; eight generated charts validate but are not expert-reviewed. Mixed recordings are not Bandle stems; none isolated yet.

Server/library.js serves metadata/charts and byte-range audio through /api/library routes. The universal radio now uses Club library (copies), not live Jellyfin. Audio remains outside client/public. createAccessGate protects production HTTP app/media and Socket.IO; npm start sets production mode and requires CLUB_PASSWORD>=12 chars. Cookie sessions are HttpOnly/SameSite and Secure in production. No password generated/committed; configure privately when hosting. Still no deployment. Stage2 changes/copies are in signed commit **8e7f4d2**, pushed successfully to **origin/codex/game-club-expansion**. Git remote SHA was independently checked and matched. No main merge/deployment.

Optional prior Jellyfin proxy remains available in server/media.js, not the default player source. No live API key acquired or committed. Original live location: /External/WDPASSPORT/Media/Music under Jellyfin Downloads mount /downloads/Music. App ready12.4 http://umbrel.local:8096. No separate stems found.

GitHub regular files have100MiB limit; chosen files max6.8MiB. Copies will ship with the private app from GitHub, not publicly accessible raw/Pages URLs. Verify repo stays private before pushing. Source GitHub MCP404 but SSH works. Do not deploy the site.

## Commands / tooling
Node26.11.1/npm11.20.0. Default ~/.npm cache blocked by sandbox; use npm ci --cache /private/tmp/game-website-npm-cache.
```
npm test
npm run lint
npm run build
npm run dev:server   # no watcher; restart for backend edits
npm run dev:client   # Vite polling
# production build + same server:
npm run build
npm start
```
Default dev frontend5173, server3001. VITE_SERVER_URL override for split host; production defaults own origin. CLIENT_ORIGIN exact origin(s), default localhost5173 and localhost3001. Do not rely on processes surviving interruption. Current dev processes are tool sessions; check ports before restarting. Tests spawn their own ports. For any explicitly authorized browser interaction, use the current available tools and read their returned docs after a context summary.

## Third-party source
A Dark Room source commit1fada4620b6c66bd07bf15a3f1eb8223df8bc1d7 (MPL2.0) fully vendored under client/public/games/adarkroom. Bundled jQuery, analytics removed, afterhours CSS/JS bridge. THIRD_PARTY_NOTICES.md records modifications and sources. Full source shipped unminified.
OpenFront fork from main PR #2 is preserved unchanged in openfront/, separate from the hub build. AGPL3.0, resources CC BY-SA4.0, separate proprietary terms. Root commands dev:openfront/build:openfront/start:openfront retained; see README. Hub shelf preserves original Frontier and adds an explicit separate OpenFront launcher; VITE_OPENFRONT_URL points to a configured fork, otherwise opens the official site (not counted as local implementation). Its package requires Node>=24.15<25/npm>=12.1<13; this machine currently has Node26/npm11, so full fork build/gameplay remains unverified. Source archive generation passed (7,186 entries, hub media excluded); shared private hosting/theme/media/rooms/mode validation remains open. Research ZIP /private/tmp/openfront.zip and partial extraction /private/tmp/OpenFrontIO-inspection-partial; stock unzip failed on Unicode filename, not disk space. Re-extract with Python if continuing full integration and preserve source-offer/attribution terms. Do not use proprietary assets in unrelated games.

2026-11-11: Owner canceled Subframe; it made no changes. Safari verified the real app embedded at390px: responsive hub,1s clip playback, title search, correct answer/reveal6,417points. This is actual390px CSS layout, not a physical touch-device test. Temporary QA tab closed. README/controls now describe Songless modes and Pages-first private routing. Full25-test suite passed again; no deployment.

## Stage4 verified —2026-11-11
- Isolated server/games/cards-game.js and CardGame.jsx/CardLobby: ten-card hands, ordered Pick2/3, Draw2, rotating Czar, physical draw/discard/reshuffle, anonymous shuffled plays, Awesome Points, no fixed goal or optional1–30 target, point-wager extra play/pot/refunds, Packing Heat, Meritocracy, leave/reconnect/host/match/restart. Tiny packs explicitly use extra copies; missing one card color gives a useful error.
- Original official historic printable500white/80black under embedded CC BY-NC-SA2.0, plus **all42 active Xyzzy published packs** (541unique black/2,039unique white) under its explicit CC BY-NC-SA3.0 card-data notice. SQL source pinned10525012c69c76d902148828ff946545563faf80, SHA a4719cb1c11fd8f445fb3a2975f05812e028bcb4865eec9d046ae93e87a3e37a. Original wording/Pick/Draw/membership retained; markup plain text. Shared Xyzzy card identities deduplicated across packs. Import scripts, source/license attribution and protected downloadable data included. US base default, old Core/Arcade optional. Shelf uses Cards Against Humanity, no affiliation/logo claimed.
- Solo Rando random computer seats, including random judging; not humor AI. Practice prompt selector/ordered preview/redeal/40local favorites; extra players refused. Last human leaving deletes bots/room. Practice hides invitation and mobile game panel precedes crew.
- **34tests passed**, source lint/build and git diff --check passed. New8rule cases plus real-card integration; original integration updated. Covers3human private plays, ownership/stale rounds/deck conservation, bots, wagers/refunds, target finish, token rejoin, practice isolation and bot-only cleanup. All42catalog counts/shared identities validated; importer reproduced JSON from SHA-pinned SQL.
- Safari: bot match to target1 completed with winner point. Practice Pick3 Makeahaiku drew2→12cardhand; order changes/preview/favorite/reload recovered. Xyzzy US+RedBox search/select/play verified after source update. Actual390px embedded Safari viewport checked cards/order/preview/controls, not a physical touch device. Snapshot /private/tmp/gameclub-cah-mobile.png. Test rooms left and main dark hub restored. No extra browser tabs left.
- Current dev backend last started in tool session67849, localhost3001; Vite5173 still running. Recheck on resume. No stage4 push/site deployment.
- README/controls/requirements/matrices/attribution updated. Full collection not complete. Current card limitations: historic snapshot rather than latest retail/every Cardcast, not every optional house variant, host first Czar rather than physical personal-history convention, cooperative card extension remains open.

## Stage5 verified —2026-11-11
- Traffic Jam is playable:12original solver-verified puzzles,3tiers,64three-stage route combinations,6×6 grid cars/trucks/fixed blockers/right exit. Drag, selection+buttons/keyboard, automatic nextstage, reset without clock reset, splits/results/moves.
- Solo is offline, saves/restores validated event history and device best, includes time away/reloads. Race2–10 uses same route/start time, independent private boards and server finish times/ties. Co-op2–10 starts one shared board, revision-tagged atomic moves, contribution scores/persistent crew moves. Reconnect/host/leave/restart work. New seats join lobby only.6000event per-run cap; no daily limit. Card pack metadata restricted to card snapshots.
- Full **40tests passed**, lint/build/diff clean. After final snapshot optimization, card+traffic real integrations passed. Initial integration failure was leave-ack test helper signature, fixed. No outstanding known test failure.
- Safari full solo route completed2:25.59/41button-drag moves; stage2recoveredafterreload, directFdrag at390px and stage3completion. TwoSafari tabs co-op G/H sharedmoves→stage2;Aliceleft→Bobhost and sameprogress. Browser revealed crew total dropped withdepartedplayer; text nowusespersistent run.moves. Physicaltouch/keyboardfocus/reducedmotionruntime notseparatelychecked. Screenshots /private/tmp/gameclub-traffic-solo-mobile.png and /private/tmp/gameclub-traffic-coop.png.
- Reference inspectedinitial6×6/blockers/axis-snap/target exit/Playtimer/Resetcontinuesclock; fullreference3-stagecompletion/results notmanuallyreached. Originalpuzzles/art/code,no exactdifficulty/resultsparityclaim. Entirefullcollectionnotcomplete.
- Backend session74270 localhost3001,Vite84662port5173; restart backend for final snapshot optimization if continuingdev. Testroomsleft, extraSafari tabclosed, darkhubrestored. No newpush/deploy.

## Stage6 verified —2026-11-11
- Air Hockey sliding-key puzzle implemented (not paddle hockey):13×13 maze, full-axis slides/walls,3orderedkeys then unlockedexit,3timedstages.12original BFS-verified layouts/64routecombinations. Keyboard/WASD/buttons/swipe, activekeys/status, animatedpuck/sharedtheme/radio available/reducedmotionCSS.
- Offline solo local replay-validated save/best/splits/reset; timeawaycontinues.2–10player private race boards/serverclock or sharedpuck/keyco-op. Atomicrevision/match protection,once-onlyfinish,ties,contribution/persistentcrewtotals,leave/reconnect/host/restart. Newseatslobbyonly.6000events/run cap.
- Shared lifecycle extracted to shared/staged-run.mjs, server/games/staged-room.js and client TimedRoute.jsx; Traffic API/savecompatibility preserved.5newAirrulecases andrealAirintegration; **46tests passed**, lint/build/diffclean. BothTraffic/Air complete races/co-op realclients andlifecyclechecked. No outstanding testfailure.
- Safari reference stage1→stage2, totalclockcontinued,Resetpreservedtime. App solo52slides/1:45.04complete,keyboard/stage2resume/390pxswipeandstages2–3;twoSafari co-op clients sharedmoves/keyprogress→stage2,hostleft→Bobhostprogressand13slidetotalretained. Trafficoldresult2:25.59/41movesreopenedafterrefactor. Physicaltouch/reducedmotionruntime/hostedPagesflow/exactreferencefinalpresentationnotverified.
- Screenshot /private/tmp/gameclub-air-mobile.png. Testroomsleft,extratabclosed,darkhubrestored. Devbackend session4807 on3001,Vite5173existing;restartifneeded. No newpush/deploy. Allremaininggames/modes/manifestarestillinIMPLEMENTATION_PROGRESS.md.


## Stage7 verified —2026-11-11
- Coin Maze17×17 full-axis slides/all coins/real-time shortest-path chaser;250ms slides,3/2.5/2s spawn and500/450/400ms chase; caught/reset preserves total clock, last-coin win priority.12 original safe mazes/64 routes, three stages, solo validated save/best/splits, private races and shared co-op. Server pursuit survives hidden/disconnected clients; solo pursuit freezes away while elapsed time continues.
- Latest owner priority: **complete and total copying of listed games, visually as close as possible**. No extra visual invention or more thin prototypes as a substitute. Revisited actual Coin reference and rebuilt centered stage/time/title, blue brick maze/dark corridors, round gold coins, original blue runner face and pill Reset. Universal hub/theme/radio remain. Full parity still needs procedural variety and exact intros/clock/transition/result behavior. Read docs/REFERENCE_FIDELITY.md first on the next continue; close those concrete gaps, then existing Air/Traffic/party/music fidelity. Full other-game/mode/Google manifest scope is retained.
- **54 tests passed**, lint/build/diff clean. Six pure Coin cases, real-client full race/co-op/catch/lifecycle integration, and all64route/legacy-save regression. Fixed old Traffic/Air correlated hash (previously only4actual combinations) for version2 new runs, preserving version1 replay/layouts.
- Safari full revised solo50slides/0:59.57/local best; prior solo recovery/390px swipe; two clients8+3slides→stage2, Bob left→Alice host/board/11crew slides preserved; idle catch reset50coins/kept total clock and12crew slides. Final390px blue-board light/dark checked. Old Air1:45.04/52moves and Traffic2:25.59/41moves reopened unchanged. Physical touch/reduced-motion runtime/hosted Pages/reference final screen remain unverified.
- Test rooms left, extra tabs closed, main dark hub restored. Screenshot /private/tmp/gameclub-coin-mobile.png. Dev backend session96704/port3001 and Vite65095/port5173 last started this turn; process sessions can disappear between user turns. Tests log /private/tmp/gameclub-stage7-tests.log. Stage7 source is saved as signed local commit2dde8cb; verify git status/log for the latest documentation checkpoint. No push/merge/deployment.


## Stage8 current verified checkpoint —2026-11-11

Read docs/STAGE_8.md for full evidence. New source files: server/data/pyx-live-packs.json, server/data/sources/pyx-live-2026-11-11.json, server/data/cah-family.json; scripts/import-pyx-live.py and import-cah-family.py. Card catalog API/server rules and CardCatalog.jsx UI are implemented. Original archive data and pack IDs preserved. Current live52 runtime content618black/2,545white; all96licensed packs734black/3,080white after wording dedup with distinct Pick/Draw retained. Family PDF importer uses /private/tmp/gameclub-pdf-tools/bin/python and /private/tmp/gameclub-cah-family.pdf; raw source URLs/hashes documented.

Verification:59/59full tests,6/6focused catalog/integration after allowed-origin fix, lint/build/diff checks; both importers reproduce. Safari two local rounds with2Randos, Czar rotation/scoring, catalog/type/search/pagination and390px modal all verified. Reference all52/View Cards inspected and public tab remains open; reference game left/logged out. Local test room left and dark hub restored. Proof /private/tmp/gameclub-cah-catalog-mobile.png; test logs /private/tmp/gameclub-stage8-{tests,cards-tests}.log. Current backend tool session8614, Vite previously PID31097/port5173; check current ports before relying on either. No credentials/room passwords committed. No push/merge/deployment.

Next continue from step0, preserve all full-scope requirements. Current official base PDFs in /private/tmp are outlined glyphs; not imported or asserted complete. Avoid mistaking old42-pack history below for current52-pack coverage, or local self-play for completed reference play.


## Stage9 current verified checkpoint —2026-11-11

Word Hunt uses shared/word-hunt-rules.mjs, server/games/word-hunt.js and lazy client/src/games/WordHunt.jsx.120s rounds,4×4adjacent/no-reuse/diagonal word paths,100/400/800/2000scores,3same-letter shuffles, per-round duplicate suppression. Public-domain ENABLE2K171,108playable entries in shared/data; full original release notice, pinned hashes and scripts/import-word-hunt-lexicon.py retained. No copied reference source/art/dictionary bundle. Exact word acceptance/generator identity differs/not claimed.

Solo replay-validated save/best, clock continues while away, full results/replay/look-at-board; private same-start races and shared word/board/shuffle co-op with authoritative time/path/dictionary/scoring/match/layout, duplicate-once concurrent claims, retained departed contributions, reconnect/host/restart/cleanup.1s server clock samples fix background-tab display drift; no deadline extension.

67/67full tests passed after clock fix (8new tests), lint/build pass; lexicon importer reproduced. Build emits expected >500KB warning for the lazy dictionary module:2.06MBminified/~479KBgzip, separate from427KBhub JS. This is not a failing build. Safari actual solo500best/reload/allshuffles/390px light/dark; full race Alice100/Bob400 winner/final private-word reveal; full co-op NET100+WEST400→500, shared shuffle/Aliceleave/Bobhost/retained contribution/final result; explicit focus fixed actual arrow+Space keyboard path; post-fix background-clock return verified. Logs /private/tmp/gameclub-stage9-tests.log and gameclub-stage9-build.log. Proof /private/tmp/gameclub-word-hunt-mobile.png, gameclub-word-hunt-coop.png and gameclub-word-hunt-coop-result.txt. Test rooms/temporary peer left; extra Bob tab closed; main dark hub/nicknameSafariAlice restored; public Xyzzy viewer remains open from prior request. Backend current tool session4552/port3001, VitePID31097/port5173; recheck processes on resume. No new push/merge/deployment.

Next continue from step1 (Tile Fit reference inspection and full solo/race/co-op implementation); preserve full scope and existing tested games. Stage8 old “latest CAH” wording below is historical and superseded by the owner's broader continuation steering.


## Stage10 current verified checkpoint

Files: shared/tile-fit-rules.mjs; server/games/tile-fit.js; lazy client/src/games/TileFit.jsx/tile-fit.css; integrated shared catalog/App/server.9×9 placement,3continuous tray pieces,25normal fixed orientations in12/48/40%pools,10points/block,simultaneous rows/cols/boxes/group-squared combo/1,000perfect clear,combo reset on3non-clears. Previewed10–16-cell connected4×4oversized piece appended after every10placements. Original seeded connected-growth sampling differs from reference. Saved solo/best/replay/look-at-board, no time limit/daily lock; clock includes away time. Races private with same sequence/highest non-retired score/ties; co-opsharedboard/tray/revision checks/full point contributions retained after leave. Server clocks/scoring/game-over/host/recovery/restart authoritative. No reference source/assets copied.

76/76full tests;9/9focused rule/integration after final lint cleanup; lint/build/diff checks pass. Full log /private/tmp/gameclub-stage10-tests.log, focused gameclub-stage10-tile-tests.log, build gameclub-stage10-build.log. Word Hunt's prior lazy-dictionary size advisory persists; no new dependency/size-limit workaround. Safari reference placement50+boxclear190→240; full reference game-over not manually reached. Actual solo900/18pieces/3:46.05, recovered310/8 at390px, oversized arrival, clear/reset, best and light/dark review. Actual co-op1670/20pieces (Alice280/4,Bob1390/16),11blockbigpiece,combo2doubleclear+600,Aliceleave/Bobhost/contributionpreservation/natural end. Race Bob320/5private vsAlice0, reload400/7, Alice3720/33natural finish/winner; background Bob left/retired by end, consistent with normal60sseatgrace. Do not claim two natural browser finishes; automated integration does finish both naturally. Mobile spacing/messages polished.

Evidence /private/tmp/gameclub-tile-fit-reference.{txt,png}, gameclub-tile-fit-mobile.png, gameclub-tile-fit-solo-audit.json, gameclub-tile-fit-coop{.png,-result.txt}, gameclub-tile-fit-race-result.txt, gameclub-tile-fit-ui-audit.json. UI automation helper initially missed long AX labels/value-order and a trailing comma; helpers were corrected/manually verified. Those were observation-parser issues, not app-rule failures. An attempted dynamic helper rewrite was rejected by the UI runtime; no dynamic code generation or browser injection entered production code. Main dark hub/SafariAlice restored, extra Bob tab closed, test room left. Public Xyzzy viewer retained. Backend tool session41457/3001 and VitePID31097/5173; check on resume.

Next continue from step1 (/fermi reference inspection and full solo/race/co-op). Full original game list, modes, fidelity records and no-deployment/no-unsolicited-push rules remain. Stage9's historical “next Tile Fit” below is superseded.


## Main integration verification — 2026-11-12
- User explicitly requested merging with the main repository. Both histories are preserved; no reset, rebase, force push, branch deletion or friend-agent messages.
- Conflict resolution preserves the feature branch's authoritative server and original Frontier rules/tests; adds the friend's separate OpenFront source/commands/launch to the expanded themed shelf. OpenFront source files remain identical to origin/main96abf0b. Private media/access gates and all stage1–10 games remain intact.
- Fresh merged hub:76/76 tests, lint and production build passed. Only the existing lazy Word Hunt dictionary chunk-size advisory. Diff checks compare authored integration changes against the feature parent; the vendored A Dark Room source has preexisting whitespace warnings and was not reformatted.
- Safari verified Private badge,0open PRs, both Frontier/OpenFront shelf entries, OpenFront search and light/dark display, actual390px embedded shelf. This is layout QA, not full OpenFront gameplay or a physical touch test. The default link explicitly says Open official OpenFront; it is not represented as a completed local clone.
- Logs: /private/tmp/gameclub-main-merge-tests.log, gameclub-main-merge-lint.log, gameclub-main-merge-build.log. Current Vite session88723/5173; backend last66835/3001. Verify processes on resume. Old Vite held the pre-merge page after branch switch; restarting the preview fixed it.
- Read docs/MAIN_INTEGRATION.md for the integration record and next work. No deployment.

### Google Snake modes — Task 1 checkpoint (2026-12-10)

Classic Snake rules were extracted to `shared/snake-rules.mjs`; the existing UI consumes typed apple records and Minesweeper remains in `shared/solo-rules.mjs`. Focused Snake/Minesweeper tests pass (7/7); `npm test` passes (129 passed, 2 skipped); lint and build pass (build reports a large-chunk warning). Browser and physical-device gameplay were not tested per owner instruction; a successful build does not establish gameplay. No special modes or selection validation have been implemented. Next: approved plan Task 2, mode registry and selection validation, using TDD. No deployment, push, merge, or commit. Details and RED/GREEN output are in `.superpowers/sdd/2026-12-10-google-snake-modes/task-1-report.md`.

### Google Snake modes — Task 6 checkpoint (2026-12-11)

Task 6 implements Key, Sokoban, Shield, and Arrow rules. The independent task review found that Arrow turns were not recorded on traversable Sokoban targets in Blender. Fix round 1 records/replays those turns, permits a crate to solve the marked target, and verifies released fruit clears the arrow; scoped re-review marked the finding ADDRESSED with no new breakage. The candidate staged tree is `afc2d7f1dcea9386c6e714809b23161f5ac9b858`; branch HEAD remains `6a29416f` and no commit was created.

**Verification:** `node --test server/snake-rules.test.js` passed 74/74 after the fix. `npm run lint` passed with 0 warnings and 0 errors. `npm run build` passed with the existing WordHunt chunk-size advisory (~2,063 kB minified). The last full `npm test` is still the pre-Tasks 4–6 run (151 passed, 2 skipped); full validation remains pending. Placement and blend coverage are selected rather than exhaustive; Sokoban placement does not search for global solvability. No browser, Safari, CUA, hosted, physical-device, or gameplay parity checks were run.

**Next:** Task 7 (Dimension, Minesweeper, Statue), then Task 8 (Light, mode controls/rendering; verify Twin input via keyboard and direction pad), then Task 9 (Blender composition and project notes). No commit, push, merge, deployment, or CUA.

### Google Snake modes — Task 7 checkpoint (2026-12-11)

Task 7 implements Dimension, the Snake Minesweeper mode, and Statue. Independent review found that inactive-layer occupancy could block active-layer fruit refill and coordinate-union completion could end a run while a layer still had open cells. Fix round 1 makes spawn occupancy active-layer-specific and requires every coordinate to be occupied independently on both layers before a Dimension win. That completion rule is a documented project interpretation, not verified Google parity. The fix passed scoped re-review with no new breakage.

**Verification:** `node --test server/snake-rules.test.js` passed 86/86; `node --test server/snake-rules.test.js server/solo-rules.test.js` passed 87/87; `npm run lint` passed with 0 warnings and 0 errors; `npm run build` passed with Vite's chunk-size warnings (`index` 502.12 kB and `WordHunt` 2,062.73 kB minified). The candidate staged tree is `e93bccb318f4785ad3f35eefadb87638a79ef486`; branch HEAD remains `6a29416f`, no commit was created. The full test suite is still pending final validation. Statue's cracked state is not yet rendered; Task 8 must show it. No browser, Safari, CUA, hosted, physical-device, or gameplay parity checks were performed.

**Next:** Task 9 (Blender composition checks and project notes); Task 8 is complete and independently reviewed after its Light + Poison fix.
