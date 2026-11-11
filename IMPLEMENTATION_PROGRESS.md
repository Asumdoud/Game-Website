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
| Play Daily Guess the Song | Audio focus policy only | Actual song game not implemented; cleared copied audio set pending |
| Play Daily Guess the Song Multiplayer | Audio focus policy only | Shared20s clock/server scoring/gameplay/content pending |
| Play Daily Layered/Bandle | Audio focus policy only | /bandle currently404; research rules and acquire permitted stems, not mixed recordings |
| Play Daily Air Hockey | None | Ordered key/slide/exit reference mechanics, not assumed paddle hockey |
| Play Daily Coin Maze | None | All coins + pursuing chaser |
| Play Daily Tile Fit | None | Tray/oversized pieces, rows/columns/boxes |
| Play Daily Traffic Jam | None |3 timed sliding-car puzzles |
| Play Daily Word Hunt | None |4×4 paths and3 same-letter shuffles |
| Rhythm Plus (added by owner) | Reference researched; audio exclusivity policy tested | Next stage: playable4-lane D/F/J/K/touch game, hold notes, grading/combo/results, calibration, map editing/import/export; official wiki includes V2 features, keep further gaps explicit |
| Daily Five (original extra) | Preserved, UTC date reset/local save, corrupted array shape filtered | Small word bank/no full dictionary; not a Play Daily replacement |

## Shared features and testing
-9 Node tests passed: original Socket.IO integration; new real-client drawing/telephone phases, secret views, host transfer/reconnect/expiry; drawing rules; Snake/Mines rules; mocked Jellyfin metadata/range proxy and exclusive-audio policy. Lint/build pass. Final localhost3001 socket-origin assertion, lint/build and diff check passed as well.
- Browser before Safari correction:2-client drawing/canvas sync/secret word/correct guess/server scores;3-client telephone write→draw→describe→full-chain reveal; Minesweeper safe opening, saved progress/reload, touch Flag-mode control. IAB viewport override didn't produce390px; do not claim a true phone-sized test.
- Safari JS (owner's chosen route): light/dark hub, local WAV playback, same audio continues hub→Snake, Snake food/score/collision; A Dark Room fire/forest/unlock/save recovery and theme bridge. Real radio in developer fixture verified pause+hide for Songless/Bandle/Rhythm Plus and restore same queue/3.4s position paused; seek45.1s, shuffle/repeat toggles, unconfigured Jellyfin feedback.
- Universal-player tests use a silent generated WAV fixture, not an unsolicited substitute song catalog. No live authenticated Jellyfin streaming/stems tested. Physical mobile, full390px Safari, multiplayer Safari clients, A Dark Room endgame remain unverified.
- One transient Vite HMR error occurred while splitting context exports mid-edit; full refresh/restart fixed it. Source lint is clean. Native node watch failed with EMFILE; ordinary dev server now runs without watch. Vite polling enabled. No site deployed.

## Pending media request
Owner now asks to **copy** Umbrel media into GitHub instead of live-reading originals. Copy/upload authorized in principle; originals must stay unchanged. Question pending: whole library cleared for website use vs named permitted subset. Regular Git rejects >100MiB per file; LFS not compatible with Pages; private raw URLs require authentication. Do not bulk-copy thousands of recordings without resolving the permitted subset and a workable serving strategy. Continue independent code meanwhile.

## Collaboration
Friend has a more available/higher-usage agent, especially useful for external tasks. Suggested handoffs and module boundaries in docs/AGENT_HANDOFF.md; no messages/assignments sent. Origin/main rechecked2026-11-10 and still59c2286. Feature branch isolated, no push or deployment yet.
