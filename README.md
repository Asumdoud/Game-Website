# Afterhours Game Club

A private game-night hub for friends, with a React/Vite client and an Express/Socket.IO backend. Multiplayer rooms share one authoritative server. The shared light/dark theme and persistent music player follow you between games; audio-dependent games pause and hide background music.

This is an incremental implementation. The full requested collection is tracked in [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md); many reference games and variants remain open. Links and placeholder cards are not counted as games. The owner’s latest priority is complete reference behavior and close visual fidelity for the listed games; the shared hub/theme/radio surround each game’s own presentation. Current fidelity gaps are recorded in [docs/REFERENCE_FIDELITY.md](docs/REFERENCE_FIDELITY.md).

## Playable now


| Game | Players | Current mode |
| --- | --- | --- |
| Tile Fit |1 solo;2–10 in rooms | Endless9×9 block placement, continuous tray, row/column/box clears, combos, oversized pieces, saved solo/private races/shared co-op |
| Word Hunt |1 solo;2–10 in rooms | Two-minute4×4 word paths, length scores, three same-letter shuffles, saved solo/best, private races and shared co-op |
| Coin Maze |1 solo;2–10 in rooms | Three timed sliding mazes, real-time shortest-path chaser,12 original layouts, solo resume/best, private races and shared-runner co-op |
| Air Hockey |1 solo;2–10 in rooms | Three-stage sliding-puck/key puzzle,12 original mazes, solo save/best, private-board races and shared-puck co-op |
| Traffic Jam |1 solo;2–10 in rooms | Three timed sliding-car puzzles,12 original solved layouts, solo resume/best, shared-seed races and live cooperative boards |
| Cards Against Humanity |1–10 seats | Ten-card hands, ordered Pick 2/3, rotating Card Czar, Awesome Points; All 52 live Xyzzy packs, 42 archived packs and official classic/Family printables; searchable View cards. Solo Rando bots and practice available. |
| Frontier |2–10 | Preserved independent20-tile territory game; not OpenFront |
| Sketch & Guess |2–10 | Secret word selection, live pointer/touch drawing, guesses, hints, timed turns and server scores |
| Picture Telephone |3–10 | Write→draw→describe chains with timers, missing-entry handling and full reveal |
| Songless |1 | Five-song runs,0.1–30s clips, search/guess/skip, local resume/results and filters |
| Songless Live |1–50 | Continuous20s rounds, private/club-listed discovery, competitive individual or shared cooperative scores |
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

## OpenFront fork (separate application)

The merge from `main` preserves the OpenFront fork in `openfront/`, contributed in PR #2, alongside the original Frontier. It retains upstream commit `5bc2925873d94b12484cf7b6e8d2b4f8b4fe237b`, AGPL-3.0 code, CC BY-SA 4.0 open assets, visible copyright/source notices, and World 4000, Europe and North America maps. Restricted `proprietary/` assets are excluded. See [OpenFront licensing](openfront/LICENSING.md) and [upstream setup](openfront/OPENFRONT-README.md).

OpenFront uses its own dependencies, server, rooms and UI. Its declared engine range is **Node >=24.15.0 <25 and npm >=12.1.0 <13**; the hub's Node26/npm11 installation does not satisfy that separate package. With a matching runtime, install/start from the repository root:

```sh
npm --prefix openfront run inst
npm run dev:openfront
```

OpenFront's dev client runs at `http://localhost:9000`. Point the hub at that fork when starting or building the hub:

```sh
VITE_OPENFRONT_URL=http://localhost:9000 npm run dev:client
```

Without `VITE_OPENFRONT_URL`, the separate OpenFront shelf link explicitly opens the official site, preserving the previous `main` behavior. That link is **not** counted as a completed local implementation. The vendored fork still needs its own runtime/gameplay validation, private hosting configuration, and shared theme/media/room integration. The default hub build does not build or serve OpenFront.

For a later production setup, `npm run build:openfront` builds the fork and `npm run start:openfront` starts its server; its Dockerfile and environment example describe its separate hosting requirements. Keep `/openfront-source.tar.gz` available through the fork footer: its build generates this corresponding-source archive. Do not include the hub's private media or secrets in that archive. Nothing is deployed by this merge.

### Deploy this fork on Render

Render can build OpenFront's Docker image directly from this repository. Create a **Web Service** using Docker, set the repository root directory to `openfront`, and use `Dockerfile` as the Dockerfile path. The image's Nginx proxy listens on port80 (the master and game workers listen internally on3000 and3001+), so set the Render service's `PORT` environment variable to `80`; its default port10000 will not reach this image.

The game service is **not a standalone OpenFront network**. This repository contains the game client and game servers, but not the OpenFront API. The servers fetch JWT signing keys, verify joins and register for public discovery through `https://api.<DOMAIN>`. You need an OpenFront API that supports your site and provides its API key; deploying only this Render service will not provide those API functions or make the server discoverable. For a fully independent deployment, operate/configure the matching API as well.

Set these Render environment variables using values issued/configured by that API:

```text
PORT=80
GAME_ENV=prod
DOMAIN=<domain configured with your OpenFront API>
API_KEY=<API-issued server key>
TURNSTILE_SITE_KEY=<site key configured for your site>
NUM_WORKERS=1
INSTANCE_LETTER=<unique lowercase letter assigned by the API>
GAME_HOST=<public hostname of this Render service>
```

`DOMAIN` is the audience and API hostname base: for example, `openfront.io` makes the game server use `https://api.openfront.io`. Do not choose an arbitrary domain unless the API is configured to issue/accept tokens for it. `GAME_HOST` should be the public Render hostname (or the API-registered game hostname); the API must accept the host and instance letter for check-ins. If the page uses a different custom hostname, set `SITE_HOST` to that API-registered page hostname too. Keep this as one Render instance with one worker for a simple deployment; running games are in memory and end when the service restarts.

To link the hub to the hosted fork, set `VITE_OPENFRONT_URL` to the Render service's public HTTPS URL in the hub's frontend build environment, then rebuild/redeploy the hub. This variable belongs to the hub build, not the OpenFront Render service.

## Cloudflare Pages frontend + portable Node backend

Cloudflare Pages hosts the frontend and a Render web service currently hosts the Node backend. Keep one Node instance with WebSocket upgrades; room state is in memory. Login sessions are stored in a file and require persistent storage to survive backend restarts or spin-downs.

Pages setup:
- Repository root as project root; build command `npm ci --include=dev && npm run build`; output `client/dist`.
- Keep the repository-root `functions/` directory: `_middleware.js` protects frontend files and proxies login/logout/API/audio/Socket.IO to the backend. `client/public/_routes.json` includes every path. Do not upload only static dist files without the Functions adapter: that would omit private frontend access.
- Set the Pages Function variable `BACKEND_ORIGIN` to the chosen backend HTTPS origin, without a path. This is a server-side Function variable, not a VITE variable. Leave production `VITE_SERVER_URL` unset so the client uses the Pages origin.
- Backend build: `npm ci --include=dev`; start: `npm start`. Supply `CLUB_PASSWORD` (at least12characters), exact frontend HTTPS `CLIENT_ORIGIN`, and the host's `PORT`. Include only actual approved preview/custom origins if used.
- Set `CLUB_SESSION_FILE` to a file in a writable persistent volume, for example `/var/lib/game-website/sessions.json`; the parent directory must exist and be writable. The default is `.club-sessions.json` in the backend working directory. Render's free ephemeral filesystem does **not** preserve it across spin-downs or deploys; use a backend with persistent storage to keep logins for 14 days. Do not share the session file between multiple Node instances.

The proxy keeps club cookies on the Pages origin and forwards streaming audio and Socket.IO requests. An authenticated `/api/access` check protects frontend assets. Missing/invalid backend configuration fails closed with503. Invitations retain their room query through login. This design avoids relying on cross-site cookies between unrelated frontend/backend domains. [Pages Functions](https://developers.cloudflare.com/pages/functions/) uses the Workers runtime; its [WebSockets API](https://developers.cloudflare.com/workers/examples/websockets/) supports upstream upgrades. Local proxy-contract tests and Wrangler compilation pass; **actual hosted HTTPS/WebSocket behavior is not yet verified**.

When a browser navigation reaches an unavailable backend, Pages displays a startup screen. Without a configured wake coordinator, the browser retries credential-free requests directly to the backend's public `/health` endpoint while Pages checks readiness for up to two minutes. Browser blockers can prevent this wake request, and this exposes the backend's public origin to visitors. With the optional GitHub Actions pathway below, Pages requests a server-side wake instead. In either case it reloads the original URL when the access gate responds, preserving invitations; persistent or invalid responses offer a manual retry. API, audio, WebSocket, and login submission errors are not automatically retried.

### Optional GitHub Actions wake pathway

This pathway is **not deployed or cold-start verified**. It needs a separately deployed Cloudflare Worker with a SQLite-backed Durable Object, a Pages Durable Object binding, and a GitHub Actions credential. It sends no browser cookie, invitation, or password to GitHub. The Worker has no public route; Pages can invoke the named object only through its binding. The object reserves a dispatch before contacting GitHub and enforces a shared rolling limit of one attempt per two minutes and 48 per 24 hours, including failed attempts. A visitor can still exhaust this budget and deny other visitors a wake; this is a cost cap, not authentication.

1. The `wake-backend.yml` workflow must exist on GitHub's default branch before GitHub accepts workflow dispatches. It is intentionally pinned to `main` and the current Render `/health` URL, and uses no repository checkout or workflow token permissions. A branch preview alone cannot register a new workflow.
2. Deploy `wake-worker/` as a separate Worker only after approving the infrastructure change. `wake-worker/wrangler.toml` disables its public `workers.dev` and preview URLs. Create a GitHub credential restricted to this repository with **Actions: write**, and store it as the Worker's `GITHUB_WAKE_TOKEN` secret using Cloudflare's secret mechanism; never put it in Git, a `VITE_` variable, or chat. Actions-write can dispatch other workflows in this repository too: protect and rotate the credential accordingly.
3. Bind the Worker's `WakeCoordinator` Durable Object to the Pages environment as `WAKE_COORDINATOR`, then redeploy that Pages environment. Preview and production bindings to the same namespace share the dispatch budget and affect the same production backend; a preview is not isolated.
4. Test a genuine cold start with browser-to-Render requests blocked, confirm a GitHub run starts and `/health` succeeds, then confirm Pages returns to sign-in. GitHub runner queueing, Actions-minute quotas, token expiration, Cloudflare quotas, and the two-minute browser deadline can still cause failure. Dispatch acceptance is not proof the backend started. Verify those failure modes before production use.

`npm start` enables production mode and refuses startup without a12-character CLUB_PASSWORD. Cookies are HttpOnly/SameSite and Secure in production, expire after 14 days, and revoke on sign-out. Sessions survive restarts when the session file is on persistent storage; changing the password invalidates them. Rooms still clear on restart. Public `/health` returns only `{ok:true}`. Production binds to0.0.0.0; `HOST` can override. Keep the copied private-media directory with the backend checkout; it is intentionally outside the Pages build output. Never put passwords or backend secrets in VITE variables.

For local work, use the two dev commands above. To inspect the single-server build locally without production HTTPS cookies, run `npm run build`, then `node server/index.js`; this local-only mode binds to127.0.0.1. Do not use a password-free development server as a hosted service.

## Music

The universal player supports a queue, play/pause, previous/next, seeking, volume, shuffle, repeat, local audio files and the **Club library**. Local files stay in the browser and are not uploaded. Queue/position survive in-app navigation, not reloads.

Songless, Bandle/Layered, Rhythm Plus and future games marked `audioFocus:'exclusive'` hide the player and Music button and pause background playback. Leaving restores the preserved queue/position paused. Songless solo/live/co-op and the Rhythm Plus core are implemented; Bandle/Layered remains open; audio-focus switches in `client/qa/audio-focus.html` are a developer fixture, not games.

The owner approved a small selection copied from their media library for this private friends-only site. Eight160kbps MP3 copies total about41.9MiB, each below7MiB. Originals on Umbrel were not edited or removed. Copies live in `private-media/` outside the public frontend folder and are served through protected backend routes. Deploy them from the private GitHub checkout; do not replace these routes with public raw-file/Pages URLs. [Provenance and manifests](private-media/README.md) include track metadata, sizes and SHA256.

Rhythm charts for the copied songs are editable automatic beginner drafts, not expert-reviewed charts. Record your own map by playing along or edit/import/export chart JSON. Best scores and charts for club/local recordings save on the device. Full upstream Rhythm Plus V2 feature/scoring parity remains open.

The earlier read-only Jellyfin proxy remains optional in server/media.js (server-only JELLYFIN_URL/JELLYFIN_API_KEY), but is no longer the player's default source. No key was obtained/committed. Mixed recordings are not isolated instrument stems; Layered/Bandle content remains open.

## Tile Fit

Launch Tile Fit · Solo or create a Tile Fit room. Drag a tray piece onto the9×9 board; it floats above your pointer/finger. Alternatively select a piece, choose its top-left board position and press Place piece. Keyboard arrows move the preview, Enter places and Escape cancels. Pieces keep their shown orientation.

The three-piece tray refills after every placement. Fill rows, columns or3×3boxes; all completed groups clear together. Score10 per block, plus100 × cleared groups² × combo multiplier; the multiplier starts at1 and rises by0.5 each combo step. Three placements without a clear reset the combo. Perfect clears add1,000. Every tenth placement adds the previewed connected10–16-block oversized piece, spanning4×4, to the back of the tray. Game over occurs when none of the three pieces fits. Runs have no time limit or daily lock.

Solo saves validated placement history and best scores on this device. Races use private boards with the same piece sequence; highest score wins once every player locks out or retires, with tied winners. Retired players keep their recorded score but cannot win. Co-op shares one board/tray/score; each accepted move contributes its full earned points, including clear bonuses, to that player’s crew total. Stale board revisions are rejected, reconnection uses the normal room grace, and departed contributions remain. Board/piece generation and all game art/code are original; exact seeded sequences, oversized sampling and animation timing are not claimed identical to Play Daily.

## Word Hunt

Launch Word Hunt · Solo or create a Word Hunt room. Trace adjacent tiles in any direction without reusing a tile; release to submit. Tap/keyboard controls and an explicit Submit word button are available. Three shuffles preserve all sixteen letters and keep the clock running. Score:3letters100,4letters400,5letters800,6+letters2,000. Each word scores once per round, even across shuffles. Solo progress and best score save locally; the120-second clock continues through reloads/hidden tabs/leaving. There is no daily lock.

Rooms support private-board races and a shared co-op word set/three-shuffle budget. The server validates paths, word membership, score, layout/match identity and deadline. Different co-op words can arrive concurrently; duplicate words score once. Departed-player contributions persist, tokens reclaim seats within the normal grace period, and host control transfers. Race words stay private until the deadline, when scores and word comparisons appear. Highest score wins, ties share the win. Host returns to lobby for another round.

The public-domain ENABLE2K lexicon has171,108 playable entries with source notices in shared/data/. Boards are original seeded, quality-checked layouts, not copied reference boards. Exact word acceptance/layout selection can differ from Play Daily. Word Hunt and its lexicon load on demand; the first production load is about479KB compressed, separate from the hub bundle. No backend is needed for solo play after the frontend loads.

## Room behavior and limits

Rooms are kept in one server process's memory. Refresh/reconnect in the same tab uses session storage to reclaim the seat within60 seconds. Host control transfers to a connected player immediately. After grace expiry the departed seat is removed; too few drawing/telephone players reset to lobby. New seats join cards/drawing/Frontier before start. Songless accepts mid-round joins; at least10seconds must remain for scored eligibility, otherwise that song is a warm-up. Host can end a game and restart from lobby. Songless supports up to50seats; other current room types retain10. Remaining reference caps, spectator modes, advanced moderation and durable room persistence remain open.

Cards Against Humanity defaults to Xyzzy’s published US base deck (500 white/100 black). All 52 packs from its live View Cards catalog (snapshot 2026-11-11) are selectable, alongside the preserved 42-pack 2017 archive, historic classic printable (500 white/80 black) and official free Family printable (505 white/95 black). Use Select all 52 Xyzzy packs in the lobby, then View cards to search, filter black/white cards and browse every selected card in pages. Repeated wording is deduplicated during play; different Pick/Draw versions remain separate. The live 52-pack selection yields 618 black/2,545 white cards from 718 black/2,695 white source identities; content attribution and CC BY-NC-SA terms are in server/data/README.md and each downloadable pack. This is an independent implementation, with no affiliation claimed. It is not the latest retail catalog or every custom Cardcast deck. Original Core/Arcade packs remain optional. Frontier is independently written and deliberately simplified, not a port of OpenFront.

## Verification and continuation

```
npm test
npm run lint
npm run build
```

Current tests cover game rules, real Socket.IO clients, secret views and lifecycle recovery, copied-file integrity/range playback, private HTTP/WebSocket access and optional Jellyfin proxy fixtures. Safari JS verified copied audio, shared theme/audio isolation, actual rhythm recording/hold/tap scoring, a complete Songless solo run and two-client cooperative scoring/auto rounds/host transfer. Earlier multi-client browser checks verified drawing and telephone. Physical mobile/390px Safari, full upstream endgames and advanced modes remain unverified; see the progress record.

To resume after a credit interruption, say **continue** in the existing chat. Workspace/repository AGENTS.md routes the agent to [RESUME.md](RESUME.md), the full [checklist](IMPLEMENTATION_PROGRESS.md), [requirements](docs/requirements.md), and current Git/source state. Do not rely on a dev process surviving interruption. Your friend's agent can use [the handoff and suggested independent work](docs/AGENT_HANDOFF.md). No work has been assigned or messaged to that agent.

[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) records the full A Dark Room source/license and integration modifications. Preserve upstream attribution and license obligations.

## Mode coverage and motion

Every requested game must ultimately support solo plus multiplayer. Social games also need computer players/practice; originally solo games need competitive/cooperative variants. Only Songless currently has all three solo/competitive/cooperative forms. See the per-game mode audit; none of the other games is declared complete merely because one mode works.

The interface remains2D. Shared motion covers page/shelf entrances, buttons/focus, theme transitions, scores, reveals, radio and game feedback, with reduced-motion CSS. `client/qa/responsive.html` embeds the real app at390/768/1280px for development QA; it is not a physical touch-device simulator and is not part of the production build.
