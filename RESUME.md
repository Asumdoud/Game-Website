# Resume checkpoint — 2026-11-10

**Stage1 a2b5ce5 and stage2 8e7f4d2 are signed and uploaded to private origin/codex/game-club-expansion. Remote SHA matched local 8e7f4d25cbd07c9e65ea8507608aa07e6180a5b3 after push. This documentation checkpoint follows them. Full requested scope remains open; next implementation is Songless solo/multiplayer.**

When the owner says **continue**, read this file, IMPLEMENTATION_PROGRESS.md, docs/requirements.md and docs/AGENT_HANDOFF.md, then current source/Git state. Do the next concrete stage; do not repeat resolved questions. Update this file as work changes. The owner explicitly expects credit-limited sessions.

## Live checkout / Git
`/Users/sgranados/Documents/ChatGPT/Vibe Coding in a Google Doc/Game-Website-main`
Remote `git@github.com:Asumdoud/Game-Website.git`; SSH works. GitHub MCP can't access private repo; gh unauthenticated, neither blocks Git. Branch `codex/game-club-expansion`, base/main59c22865766473e883dc2da13f451d9a05b6b7d5, remote rechecked and unchanged. Private feature branch uploaded successfully. No main merge or site deployment. Check git log/status for the latest documentation checkpoint and any concurrent edits.

Parent folder has the original ZIP and baseline backup, not current source. Parent AGENTS.md points to this checkout.

## Next concrete work
1. Check Git status/log/remote and finish any interrupted checkpoint/upload. Stage2 is a coherent implemented stage; do not rebuild it. Run tests if sources changed since recorded verification.
2. Implement Play Daily Songless solo and multiplayer using the eight copied tracks: inspect recorded reference evidence, preserve clip unlock/scoring/skip/search/5-song progression, shared20s multiplayer clock/speed points/wrong penalty/late joins. Both must hide/pause radio. Add authoritative rule/multiclient tests and Safari gameplay. Do not count bundled audio or the audio-focus fixture as Songless gameplay.
3. Continue full CAH rules/content, then Play Daily trivia family. Keep entire collection open in matrix. Inventory **all** interactive Google Doodles/Search games before calling that scope complete. OpenFront/ev.io/console adventure/etc. still open. Friend-agent external/source research handoff is available, no assignment sent.
4. Remaining stage2 QA: physical/touch/mobile390px Safari, chart file import/export interaction, long chart full round, production HTTPS browser login. HTTP/private-WebSocket behavior covered by tests. Automatic song charts need musical refinement. Do not claim full Rhythm Plus V2 parity.

## What stage1 actually contains
- Original games preserved: Wild Cards, Frontier, Daily Five.
- New Sketch & Guess/Picture Telephone normal modes with server authority, secret views, settings, clocks, scores where appropriate, disconnect/reconnect/host/leave handling.
- Snake/Minesweeper rules and UI; full local A Dark Room source, licenses/attribution/theme bridge.
- Shared light/dark styling, shelf search/filter/invites/recovery feedback.
- Persistent radio with local file queue and full controls; optional server-only Jellyfin proxy; audio focus hides/pauses for Songless/Bandle/Layered/Rhythm Plus and metadata-marked future audio games. Queue/position returns paused. Those music games are not implemented merely by this policy.
- Build can be served with Node via npm start; no deployment. README and docs/game-controls.md contain commands, hosting routes and honest limitations.

## Verified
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
