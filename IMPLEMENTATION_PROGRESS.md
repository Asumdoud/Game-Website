# Game Website progress — 2026-11-11

## Completed checkpoint 1
- SSH-connected local feature branch `codex/game-club-expansion`, base main59c2286; repository/branches/PR1/issues reviewed. Source references and all owner clarifications recorded in docs/requirements.md.
- Preserved original Wild Cards, Frontier, Daily Five.
- Implemented server-authoritative drawing/guessing normal mode and telephone chains, private player views, timed phases, server scoring, strokes/undo/clear, settings, reconnect/host/leave handling.
- Implemented standard Snake and Minesweeper; integrated full locally hosted A Dark Room source (MPL2.0), with original attribution and shared theme bridge.
- Searchable/filterable shelf, invite links, connection/error feedback, shared light/dark theme.
- Persistent universal radio: local files, queue, controls/seek/volume/shuffle/repeat, Jellyfin metadata/stream proxy. Exclusive music-game policy hides/pauses radio and restores queue/position paused.
- Same-server production serving, docs/setup/controls/licenses and friend-agent handoff.
- “Continue” entry point through workspace and repository AGENTS.md → RESUME.md → this matrix → docs/requirements.md. No reconstruction from chat required.

## Completed checkpoint 2 — signed8e7f4d2, uploaded to private feature branch
- Rhythm Plus core now playable:4 lanes, D/F/J/K/touch, taps/holds/releases, calibration, score/combo/accuracy/results/bests, recording/editor/import/export and local saved charts. Full V2 parity remains open.
- Eight selected authorized recordings copied and transcoded to160kbps MP3 (41.9MiB), with SHA256 manifest and editable automatic draft charts. Umbrel originals unchanged; no Umbrel SSH used.
- Radio now loads copied Club library through backend routes. Actual Safari music playback and return from Rhythm Plus restored Dancing Queen at6.5s, same queue, paused.
- Production refuses startup without a12-character CLUB_PASSWORD. HTTP app/media/API and Socket.IO handshakes require the club session; Secure/HttpOnly cookies and sign-out. No hosting/deployment.

## Stage3 — verified local implementation
- Songless solo5-song run:0.1–30s unlock, search/select guesses, penalties, skips, reveals/results/best, validated local resume and options. Eight approved copied recordings, Apple Music-matched year/genre metadata; local clean edits unverified and excluded by Clean only. Curated difficulty/hits set, no invented stream counts.
- Songless Live:1–50player continuous20s guessing/6s reveal, independent unlocks/private answers, server scores/speed, late-join10s cutoff, auto rounds, reconnect/host/restart, private/listed rooms, chat/reactions/name changes. Co-op adds shared unlocks/attempts/team score and individual contribution scores.
- Pages frontend adapter in functions/_middleware.js: protected static frontend via /api/access, same-origin proxy for login/API/media/Socket.IO, secure backend cookie forwarding, fail-closed missing backend. Backend host undecided. Compiles with Wrangler; real hosted upgrade flow unverified. No deployment.
- Animated2D style across shared UI: page/shelf entrances, hover/press/focus/theme/radio/notifications/record deck, score interpolation, Mines/Snake/reveals and A Dark Room controls. Reduced-motion rules included. No3D dependency.
-25tests pass; lint/build pass;3affected access/Pages tests passed after final follow-up. Safari solo fullrun and2-client co-op verified (team7,187), auto next rounds and host transfer. Desktop and actual390px CSS layout checked in Safari; physical touch still open. Stage3 signed b176cc6 locally; no deployment.

## Full requirements matrix
“Implemented” below describes the stated mode, not every reference variant. Keep the remaining column open until verified.

| Reference | Current implementation | Remaining / evidence limits |
| --- | --- | --- |
| Cards Against Humanity | Original rules engine: ten-card hands, ordered Pick 2/3/Draw 2, private plays, rotating Czar/Awesome Points, optional target/wagers/Packing Heat/Meritocracy. All 52 live Xyzzy packs, 42 preserved archived packs, and official classic/600-card Family printables; searchable View cards; original club packs optional. Rando bots and solo workshop. | Full latest retail/custom Cardcast catalog, every house variant and cooperative extension remain open; first Czar is host. No claim of official affiliation. |
| OpenFront | Original independent20-tile Frontier preserved | Full OpenFront absent: terrain/economy/structures/navy/diplomacy/nukes/etc. Upstream license research recorded; do not call Frontier a clone |
| A Dark Room | Full upstream source integrated locally; shared theme; fire, unlocked forest, save/reload verified in Safari | Full long-run exploration/combat/endgame and mobile playthrough not verified |
| 2018 Google console adventure | Reference identity confirmed | Not implemented; blue G finds other letters |
| Gartic Phone | Picture Telephone normal chains, timers, missing-entry blanks, full reveal,3-client browser completion verified | Additional game modes, animation/presentation, higher reference player caps not implemented |
| ev.io | None | Full FPS/reference inspection and implementation open |
| skribbl.io | Sketch & Guess normal mode, word choice, live drawing/secret guesses, hints, server timing/scoring, multi-client browser play verified | Larger/custom word banks, extra word modes, moderation, reference caps/settings open |
| Google Snake | Standard grid Snake, keyboard/direction pad, growth/collision/best score; Safari round verified | Exact Google presets/options and all variants open |
| Google Minesweeper |9×9/10 and16×16/40, first-neighborhood safety, flood/chord/flags, easy-save | Exact Google size presets/options open; physical mobile full gameplay unverified |
| All interactive Google Doodles + all Search games | Only above standard classics so far | Owner explicitly means entire collection including Champion Island and every Halloween edition. Need finite dated official manifest then implementations. No reduction to examples |
| Play Daily Krillion | None |7 timed rare-answer prompts, endless/rooms/duel; answer validation/rank bank |
| Play Daily Krillocity | None | Unique-answer races, daily and live multi-client, late joins/settings |
| Play Daily Noillirk | None | Common-answer survey scoring, daily/classic/endless/rooms |
| Play Daily Find Otto | None | Seeded original crowd art, pan/zoom, hints/penalties, elapsed save/daily UTC |
| Play Daily On Brand | None | HSB recolor, licensed/original brand graphics, CIEDE2000, decks |
| Play Daily Scale of Things | None | Original silhouettes, resizing/zoom,5 weighted rounds |
| Play Daily What's Your Guess? | None | Factor-of10 streak, safe arithmetic parser, sourced number bank |
| Play Daily Guess the Song | Playable5-song solo, local save/results, search/clip unlock/penalty/skip/options; full Safari run | Eight-track starter pool; curated familiarity not reference stream ranking; clean edits unverified; intermediate scoring uses published-anchor log interpolation, exact hidden curve not claimed |
| Play Daily Guess the Song Multiplayer | Continuous server-authoritative20s rounds/6s reveals, private+club-listed rooms, late-join warmups,1–50players, chat/reactions, co-op; real clients +Safari co-op | No50-client load test; exact hidden speed/scoring curve and advanced moderation parity unverified; eight-track pool |
| Play Daily Layered/Bandle | Audio focus policy only | /bandle currently404; research rules and acquire permitted stems, not mixed recordings |
| Play Daily Air Hockey | Three-stage sliding puck, walls, ordered3keys/unlocked exit;12 original solver-verified13×13 mazes. Offline saved solo/best, authoritative private races and shared co-op. | Core loop implemented/tested; original maze bank rather than reference layouts. Physical touch and exact reference difficulty/animation/results parity remain open. |
| Play Daily Coin Maze | Three-stage17×17 full-axis slides, collect-all coins, timed shortest-path chaser/catch reset;12 original verified mazes. Saved solo/best, private races and shared co-op. Reference-style blue maze/round gold coins/blue runner/centered HUD. | Core loop tested; full procedural variety, stage-intro clock pauses, exact transition/results/character-art parity remain open. |
| Play Daily Tile Fit | None | Tray/oversized pieces, rows/columns/boxes |
| Play Daily Traffic Jam | Three timed sliding-car puzzles with fixed blockers;12 original solver-verified layouts. Solo local resume/best;2–10-player private-board races and shared co-op board. | Core loop implemented/tested; original puzzle bank rather than reference content. Physical touch/keyboard-focus browser QA and exact reference results/difficulty parity remain open. |
| Play Daily Word Hunt |120s4×4 adjacent/no-reuse word paths, length scores,3same-letter shuffles; original generated layouts,171,108-word public-domain lexicon; saved solo/private race/shared co-op | Core solo/race/co-op verified; exact reference vocabulary/board selection and animation identity not claimed; physical touch and hosted play untested |
| Rhythm Plus (added by owner) | Core4-lane tap/hold/release game, scoring/results/calibration, map recording/editor/import/export and8 automatic song charts; Safari recorded+replayed2-note map for3 perfect judgments/3,000score | Full upstream V2 parity, community/discovery/accounts/multiplayer/variable scroll events and exact grading remain open. Automatic maps need human refinement; touch/mobile/import/export browser validation pending |
| Daily Five (original extra) | Preserved, UTC date reset/local save, corrupted array shape filtered | Small word bank/no full dictionary; not a Play Daily replacement |

## Shared features and testing
-16 Node tests passed at checkpoint2, including private HTTP/WebSocket sessions, copied-media hashes/ranges/charts and rhythm judgments/holds/misses/validation. Original9 tests include: original Socket.IO integration; new real-client drawing/telephone phases, secret views, host transfer/reconnect/expiry; drawing rules; Snake/Mines rules; mocked Jellyfin metadata/range proxy and exclusive-audio policy. Lint/build pass. Final localhost3001 socket-origin assertion, lint/build and diff check passed as well.
- Browser before Safari correction:2-client drawing/canvas sync/secret word/correct guess/server scores;3-client telephone write→draw→describe→full-chain reveal; Minesweeper safe opening, saved progress/reload, touch Flag-mode control. IAB viewport override didn't produce390px; do not claim a true phone-sized test.
- Safari JS (owner's chosen route): light/dark hub, local WAV playback, same audio continues hub→Snake, Snake food/score/collision; A Dark Room fire/forest/unlock/save recovery and theme bridge. Real radio in developer fixture verified pause+hide for Songless/Bandle/Rhythm Plus and restore same queue/3.4s position paused; seek45.1s, shuffle/repeat toggles, unconfigured Jellyfin feedback.
- Safari stage2: original practice playback; recording a D hold0.54s and F tap, then replay produced3 Perfect/3,000score/100% accuracy; selected Queen Don’t Stop Me Now loaded361-note draft, actual MP3 playback/pause at4s and ghost/miss scoring verified. Shared radio restored Dancing Queen paused at6.5s. A temporary native accessibility snapshot omitted the panel; screenshot confirmed correct rendering. Library/practice switching clears stale chart/duration/selection while loading; Safari verified Dancing Queen385notes→practice32notes/dropdown reset/24s duration.
- Earlier universal-player fixture used a silent generated WAV; copied real audio is now verified. No live authenticated Jellyfin streaming/stems tested. Physical touch and A Dark Room endgame remain unverified. Later Songless co-op used two Safari clients; Songless and cards passed390px embedded Safari checks.
- One transient Vite HMR error occurred while splitting context exports mid-edit; full refresh/restart fixed it. Source lint is clean. Native node watch failed with EMFILE; ordinary dev server now runs without watch. Vite polling enabled. No site deployed.

## Resolved media/private-site request
Owner confirmed permission for the whole library, then clarified only some songs are needed. Eight selected copies are now bundled (ABBA, Eminem, Queen×2, Nirvana, Linkin Park, Michael Jackson, Coldplay). No need to re-ask. Copies stay in private-media outside client/public and are served through the protected Node app, not public GitHub raw/Pages URLs. Mixed recordings are not isolated stems; Layered/Bandle still needs stems/rule research. Private repository upload authorized on codex/game-club-expansion; do not deploy or merge main. Anonymous GitHub API404 plus successful SSH/private repository baseline rechecked before upload.

## Collaboration
Friend has a more available/higher-usage agent, especially useful for external tasks. Suggested handoffs and module boundaries in docs/AGENT_HANDOFF.md; no messages/assignments sent. Origin/main rechecked2026-11-10 and still59c2286. Signed feature commits a2b5ce5 and8e7f4d2 uploaded to origin/codex/game-club-expansion; remote SHA matched8e7f4d25cbd07c9e65ea8507608aa07e6180a5b3. No main merge or deployment.

## Mandatory mode audit — latest owner requirement
Every game needs single-player **and** multiplayer. Social games need computer players plus practice; originally solo games need suitable competitive and cooperative modes (owner answered “all”). Existing mixed catalog does not satisfy this.

| Game / collection | Solo / computer players / practice | Competitive multiplayer | Cooperative multiplayer |
| --- | --- | --- | --- |
| Songless | Five-song solo implemented; practice via unlimited runs | Continuous live implemented/tested | Shared team implemented/tested |
| Cards Against Humanity | Rando random bots plus solo prompt/hand/preview/favorites workshop implemented and tested | Original classic rules and live/archived published decks implemented/tested; optional goal and selected house rules | Pending extension; keep separate from original rules |
| Frontier / OpenFront | Bots/practice pending; full OpenFront pending | Frontier only; full reference pending | Pending |
| Sketch & Guess / skribbl | Computer artist/guessers and practice pending | Normal mode implemented | Pending |
| Picture Telephone / Gartic | Computer partners and practice pending | Competitive variants pending | Normal collaborative chains implemented; further variants pending |
| A Dark Room | Full licensed source; long-run validation pending | Pending | Pending |
| Google console adventure | Pending | Pending | Pending |
| ev.io | Pending | Pending | Pending |
| Snake | Standard solo implemented | Pending | Pending |
| Minesweeper | Standard solo implemented | Pending | Pending |
| Daily Five | Original solo implemented | Pending | Pending |
| Rhythm Plus | Core solo/practice/editor implemented | Pending | Pending |
| Krillion, Krillocity, Noillirk | All pending | All pending | All pending |
| Find Otto, On Brand, Scale of Things, What’s Your Guess? | All pending | All pending | All pending |
| Layered/Bandle | All pending; actual stems/rule research needed | Pending | Pending |
| Traffic Jam | Solo three-stage run, local resume/best implemented/tested | Shared-seed races/server clock/private boards implemented/tested | Shared live board/revision conflicts/reconnect/host/leave implemented/tested |
| Air Hockey | Solo three-stage run/save/best implemented/tested | Shared-seed private races/server time implemented/tested | Shared puck/key order/reconnect/host/leave implemented/tested |
| Coin Maze | Three-stage run, validated save/best, keyboard/swipe/buttons implemented/tested | Server chase/private shared-seed races implemented/tested | Shared runner/chaser, atomic inputs, contribution scores and lifecycle implemented/tested |
| Word Hunt | Saved120s solo, best/results/replay, drag/tap/keyboard | Private same-start board/deadline, independent shuffles, scores/final word comparisons; tested | Shared words/board/three-shuffle budget, once-only scoring, retained contributions; tested |
| Tile Fit | All pending | All pending | All pending |
| Every remaining interactive Google Doodle and Search game | Dated complete manifest + implementations pending | Per-game modes pending | Per-game modes pending |

Final visual direction: animated2D, not3D. Cloudflare Pages frontend chosen; backend provider remains undecided. See RESUME.md/docs/STAGE_3.md before resuming.

2026-11-11: Owner canceled Subframe; it made no changes. Safari verified the real app embedded at390px: responsive hub,1s clip playback, title search, correct answer/reveal6,417points. This is actual390px CSS layout, not a physical touch-device test. Temporary QA tab closed. README/controls now describe Songless modes and Pages-first private routing. Full25-test suite passed again; no deployment.

## Stage4 — signed local ae868c5 (2026-11-11)
- Owner clarified CAH must directly follow the original and requested actual cards plus Xyzzy decks. Renamed the shelf entry Cards Against Humanity; actual content is default, optional original club packs remain available. No fixed goal is default. Computer/practice/co-op extensions remain explicitly separate from reference rules.
- Imported the official historic 500-white/80-black printable under embedded CC BY-NC-SA 2.0. Added all 42 published Xyzzy packs, 541 unique black/2,039 unique white cards, under its explicit CC BY-NC-SA 3.0 card-data notice. Revision/hash and reproducible importers/attribution/downloads included. This is a historic catalog; no unverified latest retail or arbitrary Cardcast content claim.
- Isolated server authority: ordered multi-pick/Draw 2, ten-card refill, physical draw/discard/reshuffle, anonymous shuffled submissions, rotating Czar, once-only points/wagers, optional match target, selected house rules, leave/reconnect/host recovery and bot-only cleanup. Added explicit validation for bonus packs missing one card color.
- Solo random Rando match seats and practice prompt selector, ordering/preview/redeal/local favorites. Searchable pack picker with counts/source/licenses; narrow game content now precedes crew panel; practice hides invitations.
- **34 tests passed**, lint/build/diff check passed. Real clients cover three-human match, solo bot lifecycle/rejoin/cleanup and practice isolation; rule cases cover multi-pick/privacy/ownership/deck conservation/wagers. Safari completed a bot match and ordered Pick 3 preview/favorite/reload. Xyzzy Red Box search/selection plus playable US+Red Box practice verified. Real 390px embedded Safari layout checked; physical touch not tested.
- Remaining collection/mode gaps above are still open. No deployment, merge or new push. See RESUME.md for exact local commit state and next implementation stage.

## Stage5 — signed local b682c82 (2026-11-11)
- Inspected reference in Safari:6×6 grid, orientation-constrained snapping, fixed blockers, rightward target exit, timer starting at Play, reset without clearing total clock. Official page advertises three timed puzzles; full reference stage2/3 completion/results was not manually reached. Implemented that defining loop with original CSS art/code and12 original generated puzzles; solver established legal paths for each.
- Offline solo: deterministic three-stage routes (64 combinations), automatic next stage, timed splits/results, total moves, reset without stopping clock, validated saved-history replay/local best. Radio stays available; shared theme/motion/reduced-motion styling applied.
- Competitive:2–10-player private boards on shared puzzle seed/server start, validated moves and fastest-time result/ties. Co-op: one authoritative board, atomic revisions, stale action feedback, per-player contribution scores plus lasting crew total. Reconnect, host transfer, leave and restart preserve correct state. Card-pack metadata no longer travels in unrelated room snapshots.
- **40 tests passed**, lint/build/diff check passed; card/traffic integration follow-up passed after snapshot optimization. Added5rule cases plus1real-client integration exercising complete races/co-op and lifecycle. Initial leave-ack fixture error fixed; no outstanding failure.
- Safari completed a full solo route, reload recovery, direct drag at actual390px CSS viewport and stage3 completion. Two Safari tabs contributed to same shared stage, advanced, then host left and remaining player kept board/control. Physical touch/keyboard-focus navigation not separately verified; hosted Pages flow still untested. One text-only follow-up preserves crew move totals after players leave, found in browser QA.
- Temporary reference/client tabs closed; test rooms left; main dark hub restored. No push/merge/deployment. Full remaining matrix still applies.

## Stage6 — signed local12ad97c (2026-11-11)
- Safari reference inspection completed stage1 into stage2:13×13 grid, axis slides until a wall, three ordered keys then unlocked exit, automatic next stage with total clock continuing. Stage2 Reset preserved timer. This is a sliding maze; no paddle-hockey substitution.
- Original code/CSS art and12 BFS-verified maze layouts. Offline three-stage solo, keyboard/WASD/swipe/buttons, active-key/status/exit indicators, animated puck/reduced-motion rules, local validated save/best/splits/reset.64 route combinations, no daily limit.
- Authoritative2–10-player private-board races and shared-puck co-op, server timing/match/revision/once-only completion, contribution scores/persistent totals, host/reconnect/leave/restart. Shared staged-run lifecycle, server race/co-op engine and timer UI extracted from Traffic Jam; existing saves and behavior preserved.
- **46 tests passed**, lint/build/diff check clean.5new Air rule cases plus real-client Air integration; Traffic Jam tests and real clients rerun. All12 solutions, future-key order, locked exit, reset/replay corruption, race privacy/forged completion, simultaneous actions, lifecycle tested.
- Safari complete solo52slides/1:45.04; keyboard, stage2 resume and swipe at390px, stage2/3 completion. Two tabs shared stage1 and13slides; Alice left→Bob host with stage2/key state/crew total preserved. Traffic Jam old saved result2:25.59/41moves reopened after refactor. Test rooms left, extra tab closed, dark hub restored. Physical touch/hosted deployment not checked.
- No new push/merge/deployment. Remaining games/modes and full Doodle/Search manifest still open. See RESUME.md for next concrete stage.


## Stage7 — Coin Maze, signed local2dde8cb (2026-11-11)
- Inspected the actual reference in Safari, completed stage1→2, and inspected its published client timing read-only. Full-axis slides250ms; first valid move starts3/2.5/2s spawn delay; shortest-path chaser steps500/450/400ms. Crossing the chaser catches; last-coin clear takes priority. Catch restores current stage/coins without resetting total time.
- Original17×17 mazes,12 safe timed solutions/four per tier,64 routes. Solo replay/save/best, three stages/splits/reset; pursuit freezes while solo tab is hidden/closed but total clock continues.2–10-player private races and shared-runner co-op use server chase/time, match/revision checks, contribution scores, reconnect/host/leave/restart. Live pursuit continues through disconnects.
- Owner clarified: prioritize complete copying of listed games and make them as visually close as possible. Revisited reference in Safari and replaced initial club-styled gold maze/tagline with centered Coin Maze title/stage/time, blue brick walls/dark corridors, round gold coins, independently drawn blue runner, and pill Reset. Shared hub/theme/radio retained. This is close visual reconstruction, not a claim of pixel-perfect identity or full parity.
- Found correlated low hash bits restricted old Traffic/Air runs to4 route combinations despite the earlier64 claim. Added mixed hashing for new version2 runs; all64 combinations tested. Version1 replay keeps exact prior layouts. Safari reopened old Air1:45.04/52moves and Traffic2:25.59/41moves unchanged.
- **54 tests passed**, lint/build/diff check clean. Six Coin rule cases and one real-client integration plus route-diversity/legacy-save regression. Full three-stage races/co-op, autonomous catches, private boards/forged results, simultaneous moves, host/token rejoin/restart/empty-room cleanup covered. No current failing test.
- Safari: original implementation complete53-slide solo with stage2 recovery/390px swipe; revised reference-style screen complete50-slide run0:59.57, best saved. Two tabs contributed8+3 slides to one stage, automatic stage2, Bob left→Alice host/shared11-slide total retained; idle chaser caused a catch and restored50coins while total time/12crew slides continued. Revised390px light/dark layout checked. Physical touch, reduced-motion runtime, hosted Pages flow and exact reference final presentation remain untested.
- Full procedural level variety and introduction/transition timer behavior remain fidelity work. See docs/REFERENCE_FIDELITY.md. No push/merge/deployment; full remaining collection and mode audit still apply.


## Stage8 — live Xyzzy catalog and View cards, signed local33f972f (2026-11-11)

- Followed owner’s all-packs/View Cards steering in Safari:52selected,0unchecked; complete718black/2,695white source records imported with original membership/Pick/Draw and pinned public data snapshot. Ten newly available packs plus updated existing sets. All42 old packs retained as2017 archive. Official free Family printable adds95black/505white, original wording/page provenance. Licenses/credits/import commands documented; no every-retail/custom-catalog claim.
- Added live US default, bulk selection and searchable/type-filtered/paged View cards in lobby and active play. Bounded private API exposes public source content only, allowed-origin credentials and existing production access gate. Runtime equivalent-wording dedup keeps original source data and different Pick/Draw variants; live52 gives618black/2,545white. Large-list Deal control made reachable above98packs.
- **59tests passed**, lint/build/diff check clean, both importers reproduce. Fixed asynchronous drawing test fixture waits surfaced by full suite; no drawing production changes. Focused post-CORS card integration6/6 passed.
- Safari: actual live reference all52 selection/viewer; local two-round bot match with Czar rotation/submission/scoring; desktop card search/filter/pagination and390px result recovery/viewer. Fixed native dialog StrictMode close and mobile Close wrapping. Test rooms left, local hub restored, public reference viewer left open. Did not complete reference-server rounds. No physical touch/hosted validation or full collection completion claimed.
- Latest next focus remains CAH fidelity/current official base PDF text validation, then recorded Coin/Air/Traffic gaps; full matrix/modes unchanged. No push/merge/deployment. See docs/STAGE_8.md.


## Stage9 — Word Hunt, signed local88434d7 (2026-11-11)

- Owner clarified this continuation can address any unfinished listed game; selected Word Hunt. Safari inspected real120s round/timeout/replay/look-at-board and3→2same-letter shuffle. Published client inspected read-only for scores/path/timer rules; no source/art/reference word bundle copied. Automation drags did not score on reference; no claim of scored reference playthrough.
- Original rules, seeded quality-checked16-letter boards, three letter-preserving shuffles; eight-direction/no-wrap/no-reuse paths, duplicate-word persistence,100/400/800/2000scoring. Public-domain ENABLE2K171,108playable entries with full notice/hash-pinned importer. Client module/lexicon loads lazily; exact vocabulary/generator parity not claimed.
- Solo action-replayed save/best, continuing wall clock, results/replay/look-at-board and optional missed words. Accessible drag/tap/arrow+Space/Submit/Escape controls; one-step backtrack/cancel logic, reference-like gray tiles/centered HUD/pill shuffle and light/dark/reduced-motion CSS.
- Authoritative2–10-player private races and shared co-op. Server validates path/dictionary/match/layout/time and calculates score; concurrent distinct co-op words accepted, duplicate once; shared shuffle invalidates paths. Reconnection/host transfer/departed contributions/restart/late-join rejection/empty-room cleanup.1s clock samples correct background-tab display lag without extending deadline.
- **67tests passed**, lint and production build pass. Eight new rule/real-client cases cover source hash/content,30seed variety/letter conservation, path/scoring/duplicates/expiry/replay corruption, privacy/stale matches/layouts/concurrent co-op/leave/rejoin/host/cleanup and regular clock samples. Initial path fixture accidentally had17letters; corrected fixture. Build reports the expected large lazy lexicon chunk (2.06MBminified/479KBgzip); hub bundle remains separate. No current failing check.
- Safari: solo drag LEA100 plus tap TOES400→500; all3shuffles; reload recovered score/words/deadline; actual390px light/dark board/results and saved expiry/best. Full race: Alice SET100, Bob PETS400, private lists, reload recovery; timed result Bob wins and final word comparison. Full co-op: Alice NET100+Bob WEST400→team500, shared shuffle, Alice left→Bobhost, retained score/contributions, deadline/result500. Arrow+Space initially failed Safari click focus; explicit tile focus fixed and actual keyboard SET submission verified. Post-clock-fix browser return read1:39.92 after~20s, with server samples advancing while deadline remained fixed. Temporary peers/rooms left, extra tab closed, main dark hub restored. Proof /private/tmp/gameclub-word-hunt-mobile.png and gameclub-word-hunt-coop.png; no physical-device touch/reduced-motion runtime/hosted claim.
- Full collection/mode matrix remains open. Next new-game stage: inspect/implement Tile Fit full loop with solo/race/co-op; retain recorded CAH/Coin/Air/Traffic fidelity gaps. No push, merge or deployment.
