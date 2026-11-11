# Resume checkpoint — 2026-11-10

**Stage1 implemented, verified and checkpointed locally. Stage2: Rhythm Plus. Full requested scope remains open.**

When the owner says **continue**, read this file, IMPLEMENTATION_PROGRESS.md, docs/requirements.md and docs/AGENT_HANDOFF.md, then current source/Git state. Do the next concrete stage; do not repeat resolved questions. Update this file as work changes. The owner explicitly expects credit-limited sessions.

## Live checkout / Git
`/Users/sgranados/Documents/ChatGPT/Vibe Coding in a Google Doc/Game-Website-main`
Remote `git@github.com:Asumdoud/Game-Website.git`; SSH works. GitHub MCP can't access private repo; gh unauthenticated, neither blocks Git. Branch `codex/game-club-expansion`, base/main59c22865766473e883dc2da13f451d9a05b6b7d5, remote rechecked and unchanged. No push/deployment yet. Check git log/status for checkpoint commit and current stage2 edits.

Parent folder has the original ZIP and baseline backup, not current source. Parent AGENTS.md points to this checkout.

## Next concrete work
1. Check current Git state and stage2 edits. Stage1 checkpoint passed9 tests, lint, production build and diff check, including localhost3001 socket-origin coverage.
2. Implement Rhythm Plus core as its own playable game:4 scrolling lanes, D/F/J/K and touch, tap/hold/release judgments, miss handling, combo/accuracy/results, audio offset, load permitted audio+chart, playable map editor/import/export/local saves. References https://rhythm-plus.com/ and https://wiki.rhythm-plus.com/ (official wiki controls/holds confirmed). Do not claim all V2 features from just a core implementation.
3. In parallel with independent game code, resolve pending media-content question below; implement a bounded manifest/copy workflow after rights/selection and host strategy are concrete. Never overwrite/delete Umbrel originals.
4. Then full CAH rules and Play Daily trivia family; remaining collection stays in full matrix. Inventory **all** interactive Google Doodles/Search games before calling that scope complete. OpenFront/ev.io/console adventure/etc. still open.

## What stage1 actually contains
- Original games preserved: Wild Cards, Frontier, Daily Five.
- New Sketch & Guess/Picture Telephone normal modes with server authority, secret views, settings, clocks, scores where appropriate, disconnect/reconnect/host/leave handling.
- Snake/Minesweeper rules and UI; full local A Dark Room source, licenses/attribution/theme bridge.
- Shared light/dark styling, shelf search/filter/invites/recovery feedback.
- Persistent radio with local file queue and full controls; optional server-only Jellyfin proxy; audio focus hides/pauses for Songless/Bandle/Layered/Rhythm Plus and metadata-marked future audio games. Queue/position returns paused. Those music games are not implemented merely by this policy.
- Build can be served with Node via npm start; no deployment. README and docs/game-controls.md contain commands, hosting routes and honest limitations.

## Verified
9 Node rule/integration tests passed, source lint clean, production build passed, backend serves built client. The default localhost3001 production-origin assertion also passed. See matrix for exact cases.
Browser: before correction, IAB completed2-client sketch (including synced stroke) and3-client telephone, Mines opening/save/Flag. Safari JS verified themes, continuous local WAV across game navigation, Snake score/collision, A Dark Room fire→forest and save recovery/theme. Developer fixture verified actual radio pause/hide and3.4s-position queue restore for music/rhythm ids, seek45.1s, shuffle/repeat and missing-Jellyfin feedback. No authenticated Jellyfin streaming, physical mobile/390px Safari, full upstream endgame, or Safari multiplayer tested.
Transient HMR context-null error during a mid-edit export split was fixed by refresh/restart; source current clean. Do not treat that old tool log as an outstanding production failure.

## Owner decisions (do not re-ask)
- Console game =2018 Google Search blue-G letter hunt.
- “All Google Sketches” = every interactive Doodle **plus** Search games, including Champion Island and multiple Halloween games. Not just three examples.
- Universal theme and radio required. Radio must disappear AND pause in audio-dependent games.
- Rhythm Plus additionally required.
- Friend has own more available/higher-usage agent, useful for external work. No identity/branch/channel given; don't contact/assign without owner instruction. See handoff.
- Browser preference: **Safari through JavaScript computer-use**, not Opera. Owner explicitly requested permanent memory; note saved at /Users/sgranados/.codex/memories_v2/extensions/ad_hoc/notes/2026-11-10-safari-browser-preference.md. Use Safari going forward. Prior Opera/IAB/CLI work predates correction. The extra terminal Chromium test was closed.
- No site publication/deployment without request.

## Media: newest request supersedes earlier live-source plan
Owner first chose permitted recordings/stems and directed us to Jellyfin. Then explicitly asked to **copy** those files and upload to GitHub to serve from there if possible. Do not delete/move originals. Question currently pending: is the whole library cleared for copying/website serving, or only particular recordings/stems? Ask result arrives asynchronously in the chat; don't mistake time passing for confirmation.

Live verified Jellyfin: ready12.4 at http://umbrel.local:8096, system/public info reachable. Downloads mount=/External/WDPASSPORT/Media, main folder=/External/WDPASSPORT/Media/Music (720 immediate entries); another lowercase music folder exists. No media copied/changed, no API credentials obtained, stems not located yet.

GitHub primary docs: regular Git rejects files >100MiB (https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github); LFS cannot be used with Pages (https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage). Private raw URLs are not a public media-host route. A small cleared static set can be bundled with app; full library likely needs a separate storage strategy. Do not silently choose a paid service or expose credentials.

Existing optional proxy remains in server/media.js, configured by server-only JELLYFIN_URL/JELLYFIN_API_KEY. Current user prefers copied assets; retain as optional fallback until plan agreed, don't silently force live Umbrel. Metadata/stream fixture tests pass, real private streaming not configured. Local media queues use blob URLs, not uploads, and reset on reload.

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
