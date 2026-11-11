# Game Website progress — 2026-11-10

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

## Full requirements matrix
“Implemented” below describes the stated mode, not every reference variant. Keep the remaining column open until verified.

| Reference | Current implementation | Remaining / evidence limits |
| --- | --- | --- |
| Cards Against Humanity | Original Wild Cards preserved | Still 7-card single-pick sample packs; need10-card hands, multi-pick prompts, match goal, permitted full core content/attribution |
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
| Play Daily Guess the Song | Audio focus policy only | Actual song game not implemented; eight cleared copied tracks available for implementation |
| Play Daily Guess the Song Multiplayer | Audio focus policy only | Shared20s clock/server scoring/gameplay/content pending |
| Play Daily Layered/Bandle | Audio focus policy only | /bandle currently404; research rules and acquire permitted stems, not mixed recordings |
| Play Daily Air Hockey | None | Ordered key/slide/exit reference mechanics, not assumed paddle hockey |
| Play Daily Coin Maze | None | All coins + pursuing chaser |
| Play Daily Tile Fit | None | Tray/oversized pieces, rows/columns/boxes |
| Play Daily Traffic Jam | None |3 timed sliding-car puzzles |
| Play Daily Word Hunt | None |4×4 paths and3 same-letter shuffles |
| Rhythm Plus (added by owner) | Core4-lane tap/hold/release game, scoring/results/calibration, map recording/editor/import/export and8 automatic song charts; Safari recorded+replayed2-note map for3 perfect judgments/3,000score | Full upstream V2 parity, community/discovery/accounts/multiplayer/variable scroll events and exact grading remain open. Automatic maps need human refinement; touch/mobile/import/export browser validation pending |
| Daily Five (original extra) | Preserved, UTC date reset/local save, corrupted array shape filtered | Small word bank/no full dictionary; not a Play Daily replacement |

## Shared features and testing
-16 Node tests passed at checkpoint2, including private HTTP/WebSocket sessions, copied-media hashes/ranges/charts and rhythm judgments/holds/misses/validation. Original9 tests include: original Socket.IO integration; new real-client drawing/telephone phases, secret views, host transfer/reconnect/expiry; drawing rules; Snake/Mines rules; mocked Jellyfin metadata/range proxy and exclusive-audio policy. Lint/build pass. Final localhost3001 socket-origin assertion, lint/build and diff check passed as well.
- Browser before Safari correction:2-client drawing/canvas sync/secret word/correct guess/server scores;3-client telephone write→draw→describe→full-chain reveal; Minesweeper safe opening, saved progress/reload, touch Flag-mode control. IAB viewport override didn't produce390px; do not claim a true phone-sized test.
- Safari JS (owner's chosen route): light/dark hub, local WAV playback, same audio continues hub→Snake, Snake food/score/collision; A Dark Room fire/forest/unlock/save recovery and theme bridge. Real radio in developer fixture verified pause+hide for Songless/Bandle/Rhythm Plus and restore same queue/3.4s position paused; seek45.1s, shuffle/repeat toggles, unconfigured Jellyfin feedback.
- Safari stage2: original practice playback; recording a D hold0.54s and F tap, then replay produced3 Perfect/3,000score/100% accuracy; selected Queen Don’t Stop Me Now loaded361-note draft, actual MP3 playback/pause at4s and ghost/miss scoring verified. Shared radio restored Dancing Queen paused at6.5s. A temporary native accessibility snapshot omitted the panel; screenshot confirmed correct rendering. Library/practice switching clears stale chart/duration/selection while loading; Safari verified Dancing Queen385notes→practice32notes/dropdown reset/24s duration.
- Earlier universal-player fixture used a silent generated WAV; copied real audio is now verified. No live authenticated Jellyfin streaming/stems tested. Physical mobile, full390px Safari, multiplayer Safari clients, A Dark Room endgame remain unverified.
- One transient Vite HMR error occurred while splitting context exports mid-edit; full refresh/restart fixed it. Source lint is clean. Native node watch failed with EMFILE; ordinary dev server now runs without watch. Vite polling enabled. No site deployed.

## Resolved media/private-site request
Owner confirmed permission for the whole library, then clarified only some songs are needed. Eight selected copies are now bundled (ABBA, Eminem, Queen×2, Nirvana, Linkin Park, Michael Jackson, Coldplay). No need to re-ask. Copies stay in private-media outside client/public and are served through the protected Node app, not public GitHub raw/Pages URLs. Mixed recordings are not isolated stems; Layered/Bandle still needs stems/rule research. Private repository upload authorized on codex/game-club-expansion; do not deploy or merge main. Anonymous GitHub API404 plus successful SSH/private repository baseline rechecked before upload.

## Collaboration
Friend has a more available/higher-usage agent, especially useful for external tasks. Suggested handoffs and module boundaries in docs/AGENT_HANDOFF.md; no messages/assignments sent. Origin/main rechecked2026-11-10 and still59c2286. Signed feature commits a2b5ce5 and8e7f4d2 uploaded to origin/codex/game-club-expansion; remote SHA matched8e7f4d25cbd07c9e65ea8507608aa07e6180a5b3. No main merge or deployment.
