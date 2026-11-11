# Stage 3 — Songless, private Pages routing and animated2D UI

Sequence after inspection (2026-11-10):
1. Shared clip-length scoring/filter/run rules; copied-audio excerpt generator with no Umbrel changes.
2. Solo five-song game with local resume, gradual unlock, title/artist search, wrong penalties, skip/reveal/results and options.
3. Continuous20s authoritative multiplayer rooms, automatic reveal/advance, private/club-listed discovery, late-join10s eligibility, per-player unlocks/secret views, reconnect/leave/chat/settings.
4. Rules + real-client/HTTP tests, Safari gameplay and responsive checks; update matrix/RESUME and signed checkpoint. No deployment.

Reference reread: https://playdaily.org/songless and /songless/multiplayer. Solo5 songs; multiplayer continuous (not a five-round host-driven game). Published scoring anchors0.1/0.5/1/3/10/30 seconds are10,000/7,388/6,417/5,093/4,006/3,500. Interpolate logarithmically between published anchors; full hidden upstream curve cannot be claimed exact. Multiplayer speed bonus up to2,500 with first-second maximum. Further exact upstream values remain an explicit parity gap if unavailable.

Eight copied tracks are an approved starter pool, not the reference's6,637-song catalog. Local difficulty ordering must be labeled curated rather than fabricated streaming statistics. Metadata/filter coverage and reference caps remain tracked honestly. Source metadata tags are absent from copied MP3s; retrieve factual metadata before adding year/genre/clean filters.

## Owner steering during this stage (resolved)
- Cloudflare Pages will host the frontend. Backend provider is undecided; keep the Node/Socket.IO service portable and do not deploy. Preserve private access across the split.
- Owner briefly requested Bruno Simon's stack; inspected primary folio-2025/package.json (Three.js, Rapier, GSAP, Vite, Blender asset workflow). Owner then explicitly corrected: **do not make it3D; make it look good**. Final design direction is polished2D, shared theme/responsive layout. No Three.js dependency or3D hub was added; do not revive the superseded request.
- **Every game must have single-player and multiplayer.** Owner chose computer players plus practice for social games, and “all” modes for traditionally solo games: implement suitable competitive and cooperative variants. These are additional requirements for the entire collection, not already delivered by existing solo-only or multiplayer-only games. Keep bots/practice/co-op/competitive statuses per game in the matrix. Songless now covers solo, competitive live and cooperative live.

## Actual handoff checkpoint
Songless solo + competitive live + co-op are implemented in the current uncommitted working tree.25tests passed (including real timed clients);3affected access/Pages tests rechecked after follow-up changes; lint/build passed. Wrangler4.160.0 compiled functions. Safari full solo run +two-client co-op round/team7,187/automatic next song/host transfer passed. Animated dark/light views inspected; only compact desktop, not390px/mobile/touch. Browser auth failure resolved on a normal retry. No current UI blocker.

Do not repeat stage2 or discard the local changes. Finish docs/README/controls, refine the cohesive2D animated theme in the existing checkout, then move through the full game and mode checklist. Backend process may need restart for latest access changes. Stage3 local checkpoint is being saved; check git log for its commit. No stage3 push/deployment; previous uploaded tipdbbbaf0. No Three.js dependency added. Existing animation changes include client/src/club/motion.css and AnimatedNumber.jsx plus shared route/game styling.

Pages architecture: functions/_middleware.js validates /api/access through BACKEND_ORIGIN and proxies login/API/audio/Socket.IO; all frontend paths covered by client/public/_routes.json. Backend CLIENT_ORIGIN must allow exact frontend origin; VITE_SERVER_URL stays unset for same-origin Pages proxy. Backend provider/real HTTPS+WebSocket validation remain open. Read official Cloudflare Pages Functions/Workers WebSockets docs; don't infer actual deployment success from unit tests/bundling.

Owner clarified Subframe made no changes and canceled that handoff; continue here. New Vite-only client/qa/responsive.html embeds the real app in a390px viewport for Safari layout/gameplay QA without changing browser/OS settings. Do not confuse this with physical touch-device testing.

2026-11-11: Owner canceled Subframe; it made no changes. Safari verified the real app embedded at390px: responsive hub,1s clip playback, title search, correct answer/reveal6,417points. This is actual390px CSS layout, not a physical touch-device test. Temporary QA tab closed. README/controls now describe Songless modes and Pages-first private routing. Full25-test suite passed again; no deployment.
