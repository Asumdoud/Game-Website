# Resume checkpoint — 2026-11-10

**Current handoff: stage3 is verified and being saved as a local signed checkpoint; inspect Git log/status for the exact state. Do not reset it or rebuild stage2. Stage1/2 plus documentation are uploaded through dbbbaf0; current local Git status is authoritative. Owner canceled the Subframe handoff and confirmed it made no changes; continuation remains in this checkout.**

When the owner says **continue**, read this file, IMPLEMENTATION_PROGRESS.md, docs/requirements.md and docs/AGENT_HANDOFF.md, then current source/Git state. Do the next concrete stage; do not repeat resolved questions. Update this file as work changes. The owner explicitly expects credit-limited sessions.

## Live checkout / Git
`/Users/sgranados/Documents/ChatGPT/Vibe Coding in a Google Doc/Game-Website-main`
Remote `git@github.com:Asumdoud/Game-Website.git`; SSH works. GitHub MCP can't access private repo; gh unauthenticated, neither blocks Git. Branch `codex/game-club-expansion`, base/main59c22865766473e883dc2da13f451d9a05b6b7d5, remote rechecked and unchanged. Private feature branch uploaded successfully. No main merge or site deployment. Check git log/status for the latest documentation checkpoint and any concurrent edits.

Parent folder has the original ZIP and baseline backup, not current source. Parent AGENTS.md points to this checkout.

## Next concrete work
1. Inspect/preserve every current uncommitted diff. Read docs/STAGE_3.md for implemented stage3 behavior and latest owner decisions. Current branch codex/game-club-expansion; do not reset/rebase over it or assume all files are pushed.
2. Finish stage3 UI/hosting QA and documentation. Songless solo, continuous competitive live and cooperative live modes are already implemented; do not rebuild them. Final25-test suite passed; follow-up changed Pages status validation/login animation and3 affected HTTP/Pages tests passed, lint/build passed. Wrangler4.160.0 compiled the Pages Function successfully. No hosted deployment/WebSocket proxy validated on Cloudflare yet.
3. Design direction: polished animated2D **everywhere**. Shared motion CSS and score animation are implemented, not just a plan. Inspect existing source/theme and improve cohesively in the existing checkout; preserve game rules and working state. Owner explicitly canceled3D, no Three.js/WebGL dependency was added. Respect reduced-motion preference.
4. Full next gameplay stage: CAH10-card/multi-pick/match-goal/full permitted deck work plus computer players/practice; then remaining Play Daily games and every game's solo/competitive/cooperative modes. All mode gaps are tracked in IMPLEMENTATION_PROGRESS.md. Full Google Doodle/Search manifest and OpenFront/ev.io/etc. remain open.
5. README/controls/handoff still need a final coherent stage3 update (earlier single-Node preferred hosting text is superseded by Cloudflare Pages frontend). Backend provider is undecided. Do not deploy, merge main or change external hosting settings.

## Current stage3 evidence and tooling
-25 tests pass: existing16 plus5Songless rule cases,1co-op rule case,1real-client integration and2Pages middleware cases. Real clients cover shared deadlines, bounded opaque audio, private answers/unlocks, scoring, warmup late joins, token reconnection, host transfer, auto reveal/advance, restart, private discovery and co-op. An early integration test timed out because its test client was deliberately disconnected before reuse; corrected the fixture to create a new client. Final suite passes.
- Follow-up3access/Pages tests passed after strict authenticated-status validation and login changes; lint clean, production client build passed. Wrangler4.160.0 `pages functions build functions --outdir /private/tmp/gameclub-pages-build --compatibility-date 2026-11-10` compiled successfully; no deployment.
- Safari: complete5-song solo run (Bohemian1s→6,417points; wrong guess and3s unlock persisted across reload; skips/results/best6,417). Actual WebAudio clip playback. Two Safari tabs completed cooperative ABBA round: shared1s unlock, Bob correct→team7,187 visible in Alice tab, next rounds automatically reset0.1s and preserve score. Alice left→Bob became host. Both test seats left, extra tab closed.
- Dark/light animated hub/co-op views inspected; OS-quarter-size window checked (1800physical px screenshot, not a390px mobile viewport). Edge drags did not establish a smaller viewport; **do not claim mobile testing**. Browser restored to filled window/dark hub. Physical touch/390px, reduced-motion runtime, long-song maps and hosted HTTPS Pages WebSocket flow still unverified.
- Safari approval briefly failed because Codex token could not refresh; normal Safari access later succeeded. Not an outstanding blocker. Use Safari, not Opera, for external JS browser automation.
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
No authenticated live Jellyfin streaming/stems, physical mobile/390px Safari, full upstream endgame, Safari multiplayer, chart import/export browser flow, or hosted HTTPS login tested. Temporary HMR split error fixed earlier, not outstanding.

## Owner decisions (do not re-ask)
- Console game =2018 Google Search blue-G letter hunt.
- “All Google Sketches” = every interactive Doodle **plus** Search games, including Champion Island and multiple Halloween games. Not just three examples.
- Universal theme and radio required. Radio must disappear AND pause in audio-dependent games.
- Rhythm Plus additionally required.
- Friend has own more available/higher-usage agent, useful for external work. No identity/branch/channel given; don't contact/assign without owner instruction. See handoff.
- Browser preference: **Safari through JavaScript computer-use**, not Opera. Owner explicitly requested permanent memory; note saved at /Users/sgranados/.codex/memories_v2/extensions/ad_hoc/notes/2026-11-10-safari-browser-preference.md. Use Safari going forward. Prior Opera/IAB/CLI work predates correction. The extra terminal Chromium test was closed.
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
Default dev frontend5173, server3001. VITE_SERVER_URL override for split host; production defaults own origin. CLIENT_ORIGIN exact origin(s), default localhost5173 and localhost3001. Do not rely on processes surviving interruption. Current dev processes are tool sessions; check ports before restarting. Tests spawn their own ports. Native Safari is used through mcp__cua_repl.js; read returned docs again after a context summary as required.

## Third-party source
A Dark Room source commit1fada4620b6c66bd07bf15a3f1eb8223df8bc1d7 (MPL2.0) fully vendored under client/public/games/adarkroom. Bundled jQuery, analytics removed, afterhours CSS/JS bridge. THIRD_PARTY_NOTICES.md records modifications and sources. Full source shipped unminified.
OpenFront AGPL3.0, resources CC BY-SA4.0, separate proprietary terms. No OpenFront files in build. Research ZIP /private/tmp/openfront.zip and partial extraction /private/tmp/OpenFrontIO-inspection-partial; stock unzip failed on Unicode filename, not disk space. Re-extract with Python if continuing full integration and preserve source-offer/attribution terms. Do not use proprietary assets in unrelated games.

2026-11-11: Owner canceled Subframe; it made no changes. Safari verified the real app embedded at390px: responsive hub,1s clip playback, title search, correct answer/reveal6,417points. This is actual390px CSS layout, not a physical touch-device test. Temporary QA tab closed. README/controls now describe Songless modes and Pages-first private routing. Full25-test suite passed again; no deployment.
