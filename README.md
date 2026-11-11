# Afterhours Game Club

A private game-night hub for friends, with a React/Vite client and an Express/Socket.IO backend. Multiplayer rooms share one authoritative server. The shared light/dark theme and persistent music player follow you between games; audio-dependent games pause and hide background music.

This is an incremental implementation. The full requested collection is tracked in [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md); many reference games and variants remain open. Links and placeholder cards are not counted as games.

## Playable now

| Game | Players | Current mode |
| --- | --- | --- |
| Wild Cards |3–10 | Original sample-card party game with rotating judge/server scores; full CAH rules/content remain open |
| Frontier |2–10 | Preserved independent20-tile territory game; not OpenFront |
| Sketch & Guess |2–10 | Secret word selection, live pointer/touch drawing, guesses, hints, timed turns and server scores |
| Picture Telephone |3–10 | Write→draw→describe chains with timers, missing-entry handling and full reveal |
| Rhythm Plus |1 |4-lane D/F/J/K/touch tap-and-hold play, results, calibration, chart recording/editing/import/export; original practice audio and eight copied-song chart drafts |
| Daily Five |1 | Original daily word puzzle, six guesses, UTC reset, local save |
| Snake |1 | Standard grid game, keyboard/direction pad, best-score saving |
| Minesweeper |1 | Safe first neighborhood, flood/chord/flags, two difficulties, saved easy board |
| A Dark Room |1 | Full locally hosted licensed source with shared theme and upstream saves |

See [controls and current limits](docs/game-controls.md). Normal drawing/telephone modes and standard classics do not imply every feature of their references is complete. A Dark Room's opening progression/save recovery is verified; a complete endgame/mobile playthrough is still open.

## Run locally

Use a recent supported Node release (Node24 LTS recommended; this checkpoint was tested on26.11.1) and npm. From this directory:

```
npm ci --include=dev
```

In separate terminals:

```
npm run dev:server
npm run dev:client
```

Open http://localhost:5173. Enter a nickname, create a room, and share its six-character code/invite link. Dev backend defaults to127.0.0.1:3001. Restart it after backend edits; `npm run dev:watch --workspace server` is optional where watchers work. Vite uses polling for reliable refresh in restricted environments.

If this Mac's default npm cache is not writable, use `npm ci --include=dev --cache /private/tmp/game-website-npm-cache`.

## Private production hosting (not deployed)

The simplest configuration is **one Node service** serving the built frontend, API, music and WebSockets from the same HTTPS origin:

```
npm ci --include=dev
npm run build
# Configure CLUB_PASSWORD and CLIENT_ORIGIN privately on the host first.
npm start
```

`npm start` enables production mode and refuses to start unless CLUB_PASSWORD has at least12 characters. Set CLIENT_ORIGIN to the exact HTTPS site origin, without a trailing slash. PORT is supplied by most hosts; default3001. Production binds to0.0.0.0; HOST can override it.

The club login protects frontend files, music/charts/API and Socket.IO handshakes. Sessions use HttpOnly/SameSite cookies, Secure in production, and expire after seven days. Sign out revokes your session. Server restarts clear sessions and rooms. `/health` remains public and returns only `{ok:true}`. This is a shared friends' club password, not individual accounts.

A [Render Web Service](https://render.com/docs/web-services) supports the required [WebSocket connections](https://render.com/docs/websocket). Build: `npm ci --include=dev && npm run build`; start: `npm start`; health check: `/health`. Configure CLUB_PASSWORD and CLIENT_ORIGIN as private environment variables. Check current plan/sleep behavior before choosing a service: restarts/sleeping erase in-memory rooms. Use one instance until shared room persistence exists.

Hosting privately on Umbrel/another home server is also possible with a suitable Node container/process and HTTPS/private-network access. No container, hosting account, DNS, tunnel or deployment has been created. The Vite development server is for local work; the protected production service is the hosting route. A public static-only host cannot run the multiplayer backend or enforce this server access gate.

The production client defaults to its own origin. VITE_SERVER_URL is only needed when deliberately separating frontend/backend; set it at build time and rebuild after changes. Private auth is simplest on one origin. CLIENT_ORIGIN is an exact comma-separated allowlist; dev defaults to localhost5173 and localhost3001.

## Music

The universal player supports a queue, play/pause, previous/next, seeking, volume, shuffle, repeat, local audio files and the **Club library**. Local files stay in the browser and are not uploaded. Queue/position survive in-app navigation, not reloads.

Songless, Bandle/Layered, Rhythm Plus and future games marked `audioFocus:'exclusive'` hide the player and Music button and pause background playback. Leaving restores the preserved queue/position paused. Only Rhythm Plus is implemented so far among those music games; audio-focus switches in `client/qa/audio-focus.html` are a developer fixture, not games.

The owner approved a small selection copied from their media library for this private friends-only site. Eight160kbps MP3 copies total about41.9MiB, each below7MiB. Originals on Umbrel were not edited or removed. Copies live in `private-media/` outside the public frontend folder and are served through protected backend routes. Deploy them from the private GitHub checkout; do not replace these routes with public raw-file/Pages URLs. [Provenance and manifests](private-media/README.md) include track metadata, sizes and SHA256.

Rhythm charts for the copied songs are editable automatic beginner drafts, not expert-reviewed charts. Record your own map by playing along or edit/import/export chart JSON. Best scores and charts for club/local recordings save on the device. Full upstream Rhythm Plus V2 feature/scoring parity remains open.

The earlier read-only Jellyfin proxy remains optional in server/media.js (server-only JELLYFIN_URL/JELLYFIN_API_KEY), but is no longer the player's default source. No key was obtained/committed. Mixed recordings are not isolated instrument stems; Layered/Bandle content remains open.

## Room behavior and limits

Rooms are kept in one server process's memory. Refresh/reconnect in the same tab uses session storage to reclaim the seat within60 seconds. Host control transfers to a connected player immediately. After grace expiry the departed seat is removed; too few drawing/telephone players reset to lobby. New seats currently join only before start. Host can end a game and restart from lobby. Higher reference player caps, spectator/late-join modes, moderation and durable room persistence remain open.

Wild Cards packs are original samples in server/cards.js; they are not official CAH core/expansions. Frontier is independently written and deliberately simplified, not a port of OpenFront. Do not mistake either for completion of its requested reference.

## Verification and continuation

```
npm test
npm run lint
npm run build
```

Current tests cover game rules, real Socket.IO clients, secret views and lifecycle recovery, copied-file integrity/range playback, private HTTP/WebSocket access and optional Jellyfin proxy fixtures. Safari JS verified copied audio, shared theme/audio isolation and actual rhythm recording/hold/tap scoring. Earlier multi-client browser checks verified drawing and telephone. Physical mobile/390px Safari, full upstream endgames and advanced modes remain unverified; see the progress record.

To resume after a credit interruption, say **continue** in the existing chat. Workspace/repository AGENTS.md routes the agent to [RESUME.md](RESUME.md), the full [checklist](IMPLEMENTATION_PROGRESS.md), [requirements](docs/requirements.md), and current Git/source state. Do not rely on a dev process surviving interruption. Your friend's agent can use [the handoff and suggested independent work](docs/AGENT_HANDOFF.md). No work has been assigned or messaged to that agent.

[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) records the full A Dark Room source/license and integration modifications. Preserve upstream attribution and license obligations.
