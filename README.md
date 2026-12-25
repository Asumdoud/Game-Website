# Afterhours Game Club

A private game-night hub for friends, with a React/Vite client and an Express/Socket.IO backend. Multiplayer rooms share one authoritative server. The shared light/dark theme and persistent music player follow you between games; audio-dependent games pause and hide background music.

This is an incremental implementation. The full requested collection is tracked in [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md); many reference games and variants remain open. Links and placeholder cards are not counted as games. The owner’s latest priority is complete reference behavior and close visual fidelity for the listed games; the shared hub/theme/radio surround each game’s own presentation. Current fidelity gaps are recorded in [docs/REFERENCE_FIDELITY.md](docs/REFERENCE_FIDELITY.md).

## Playable now


| Game | Players | Current mode |
| --- | --- | --- |
| Block Blast |1 solo;2–10 in rooms | Endless8×8 block placement, continuous three-piece tray, row/column clears, combos, smaller rare large pieces, saved solo/private races/shared co-op |
| Word Hunt |1 solo;2–10 in rooms | Two-minute4×4 word paths, length scores, three same-letter shuffles, saved solo/best, private races and shared co-op |
| Coin Maze |1 solo;2–10 in rooms | Three timed sliding mazes, real-time shortest-path chaser,12 original layouts, solo resume and per-stage/route best times, private races and shared-runner co-op |
| Tomb of the Mask |1 solo;2–10 in rooms | Three-stage sliding-puck/key maze,12 original layouts, buffered arrow/WASD input, solo save and per-stage/route best times, private-board races and shared-puck co-op |
| Air Hockey Duel |1 solo | Real-time first-to-seven Canvas match against a scripted bot; pointer/touch and keyboard control, pause/resume and restart. Five deterministic bot profiles (Casual → Club → Competitive → Expert → Unbeatable) adjust reaction/noise, bot-only movement caps and attack aggression; the slider is locked during active play. Prior desktop Chromium smoke checks verified pointer/keyboard steering and match controls; difficulty gameplay across all levels, scoring/completion, and physical touch remain unverified. See [current controls and limits](docs/game-controls.md). |
| Traffic Jam |1 solo;2–10 in rooms | Three timed sliding-car puzzles,12 solved base layouts at6×6/7×7/8×8, drag/tap/keyboard controls, solo resume/best per size, shared-seed races and live cooperative boards |
| Cards Against Humanity |1–10 seats | Ten-card hands, ordered Pick 2/3, rotating Card Czar, Awesome Points; All 52 live Xyzzy packs, 42 archived packs and official classic/Family printables; searchable View cards. Solo Rando bots and practice available. Classic hosts may enable match-wide temporary answer plays: each wagers `max(1, ceil(roundsPlayed / 3 - 1))` based only on resolved rounds; a winning play returns its stake plus the round point, and unresolved wagers are refunded if the round is canceled, the submitter leaves, or the match is canceled before judging—including when the host returns it to the lobby. Temporary text is never saved or added to a reusable pack.
| Frontier |2–10 | Preserved independent20-tile territory game; not OpenFront |
| Sketch & Guess |2–10 | Secret word selection, live pointer/touch drawing, guesses, hints, timed turns and server scores |
| Picture Telephone |3–10 | Write→draw→describe chains with timers, missing-entry handling and full reveal |
| Songless |1 | Five-song runs,0.1–30s clips, search/guess/skip, local resume/results and multi-select artist/genre filters |
| Songless Live |1–50 | Continuous20s rounds, private/club-listed discovery, multi-select artist/genre filters, competitive individual or shared cooperative scores |
| Bandle |1 solo;2–10 in rooms | Six private instrument stems, fixed12-second excerpts, layered or single-instrument play, multi-select artist/genre filters, competitive or co-op scoring |
| Rhythm Plus |1 |4-lane D/F/J/K/touch tap-and-hold play, results, calibration, chart recording/editing/import/export; original practice audio and eight copied-song chart drafts |
| Daily Five |1 | Original daily word puzzle, six guesses, UTC reset, local save |
| Snake |1 | Standard grid game, keyboard/direction pad, best-score saving |
| Minesweeper |1 | Safe first neighborhood, flood/chord/flags, two difficulties, saved easy board and separate best times per size (N/A until a win) |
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

Every multiplayer waiting room starts private. Its host can switch on **Public lobby** to list it on the signed-in home page; active non-Songless games leave that directory until they return to the waiting room.

If this Mac's default npm cache is not writable, use `npm ci --include=dev --cache /private/tmp/game-website-npm-cache`.

## OpenFront fork (separate application)

The repository includes a separate OpenFront application in `openfront/`, alongside the original Frontier game. It has its own dependencies, server, rooms, and UI. The default hub build does not build or serve it, and nothing is deployed automatically.

The fork preserves upstream commit `5bc2925873d94b12484cf7b6e8d2b4f8b4fe237b`, AGPL-3.0 code, CC BY-SA 4.0 open assets, required copyright/source notices, and the World 4000, Europe, and North America maps. Restricted `proprietary/` assets are excluded. See [OpenFront licensing](openfront/LICENSING.md) and [upstream setup](openfront/OPENFRONT-README.md).

### Run OpenFront locally

1. **Use a compatible Node.js and npm version.** OpenFront requires Node **>=24.15.0 and <25** and npm **>=12.1.0 and <13**. The versions used by the game hub (Node 26 and npm 11) are not compatible with this separate app. Check your versions with `node --version` and `npm --version`.
2. **Install OpenFront's dependencies.** From the repository root, run:

   ```sh
   npm --prefix openfront run inst
   ```

   This installs the versions recorded for OpenFront. Use this command rather than `npm install` in the `openfront` directory.
3. **Start the game.** Still from the repository root, run:

   ```sh
   npm run dev:openfront
   ```

   When the client is ready, open <http://localhost:9000>. Leave this terminal running while you play; press `Ctrl+C` to stop it.
4. **Optionally connect the hub to your local game.** If the hub is already running, restart its client with this setting so its OpenFront link opens your local fork:

   ```sh
   VITE_OPENFRONT_URL=http://localhost:9000 npm run dev:client
   ```

   Set this on the hub's frontend build as well when building it. Without `VITE_OPENFRONT_URL`, the hub's OpenFront link opens the official site; it does not point to this local copy.

### Private club OpenFront (experimental)

The private mode replaces the **authentication needed for a small, single-server game**, not the complete OpenFront API. It uses the existing club password; no third-party API key is needed. The gateway protects HTTP and WebSockets and checks the hub session. Account profiles, purchases, progression, ranked matchmaking and other upstream API features are not implemented and may still appear in the upstream UI. Games and bridge sessions are in memory and end on restart. A guest who disconnects in a lobby can rejoin while the host remains; the upstream host leaving closes that lobby.

**Not yet deployed or verified in a browser or container.** The following is the intended setup, not a claim that the hosted service is ready:

1. Make these changes available to the service's selected deployment branch only when deployment is authorized. The existing OpenFront Render service uses this repository with Docker, root directory `openfront` and Dockerfile `Dockerfile`.
2. Generate a new secret locally with `openssl rand -hex 32`. Keep it private; do not commit it or share it in chat. Enter the **same** value as `OPENFRONT_BRIDGE_SECRET` in the Render environment settings of both the hub backend and OpenFront service.
3. In the **hub backend** Render settings, retain the existing `CLUB_PASSWORD`, set `OPENFRONT_PUBLIC_ORIGIN` to the OpenFront service's HTTPS origin (for example `https://openfront-jijw.onrender.com`), and ensure `CLIENT_ORIGIN` includes the exact Pages HTTPS origin used by players. Changing the bridge secret invalidates existing handoffs and changes player identities; restart both services together.
4. In the **OpenFront** Render settings, set:

   | Variable | Value |
   | --- | --- |
   | `PRIVATE_CLUB_MODE` | `1` |
   | `OPENFRONT_BRIDGE_SECRET` | The same secret configured on the hub backend |
   | `OPENFRONT_PUBLIC_ORIGIN` | The exact HTTPS origin of this OpenFront service |
   | `CLUB_BACKEND_ORIGIN` | The hub backend HTTPS origin, e.g. `https://game-website-lwa5.onrender.com` |
   | `CLUB_SITE_ORIGIN` | The actual Pages HTTPS origin used for club sign-in |
   | `PORT` | `8080` (replace any old `80` setting for this mode) |

   Origins are scheme and host only, without paths or credentials. The private image supplies its own game environment, one worker and local-only internal listeners; do not apply the upstream `PORT=80`/Nginx configuration to this mode. Keep a single instance. Never set `GAME_ENV=dev` as a substitute for access control.
5. In **Cloudflare Pages**, set the frontend build variable `VITE_OPENFRONT_URL` to `/openfront/launch` and rebuild the frontend when authorized. Keep `BACKEND_ORIGIN` pointing to the hub backend. Do not link directly to the Render game URL: the launch route performs the login handoff.
6. After an authorized rollout, check the Render build and logs, then sign in through Pages and test creating and joining a game from two devices, an invitation, reconnect, and logout. Verify an unauthenticated browser cannot access the game and that access fails closed if the hub is unavailable. A failed or sleeping hub prevents game requests and disconnects existing sockets on the next authorization check.

The original upstream deployment mode remains available separately and still requires its compatible API and registered credentials; see [upstream setup](openfront/OPENFRONT-README.md).

For other production setups, `npm run build:openfront` builds the fork and `npm run start:openfront` starts its server. The OpenFront Dockerfile and environment example describe its hosting requirements. Keep `/openfront-source.tar.gz` available through the fork footer; the build generates this corresponding-source archive. Do not include the hub's private media or secrets in it.

## Cloudflare Pages frontend + portable Node backend

Cloudflare Pages hosts the frontend and a Render web service currently hosts the Node backend. Keep one Node instance with WebSocket upgrades; room state is in memory. Login sessions are stored in a file and require persistent storage to survive backend restarts or spin-downs.

Pages setup:
- Repository root as project root; build command `npm ci --include=dev && npm run build`; output `client/dist`.
- Keep the repository-root `functions/` directory: `_middleware.js` protects frontend files and proxies login/logout/API/audio/Socket.IO to the backend. `client/public/_routes.json` includes every path. Do not upload only static dist files without the Functions adapter: that would omit private frontend access.
- Set the Pages Function variable `BACKEND_ORIGIN` to the chosen backend HTTPS origin, without a path. This is a server-side Function variable, not a VITE variable. Leave production `VITE_SERVER_URL` unset so the client uses the Pages origin.
- Backend build: `npm ci --include=dev`; start: `npm start`. Supply `CLUB_PASSWORD` (at least12characters), exact frontend HTTPS `CLIENT_ORIGIN`, and the host's `PORT`. Cloudflare Pages and Workers project origins automatically permit HTTPS subdomains and sibling branch previews in the same project. Additional custom preview origins must be explicitly listed, or a wildcard such as `https://*.preview.example` may be used intentionally.
- Set `CLUB_SESSION_FILE` to a file in a writable persistent volume, for example `/var/lib/game-website/sessions.json`; the parent directory must exist and be writable. The default is `.club-sessions.json` in the backend working directory. Render's free ephemeral filesystem does **not** preserve it across spin-downs or deploys; use a backend with persistent storage to keep logins for 14 days. The sibling `club-play-counts.json` file is written beside `CLUB_SESSION_FILE`, so the same persistent-volume requirement applies to durable shared play counts. Shared counts support a single backend instance; do not share either file between multiple Node instances.

### Chrome app and notifications

On HTTPS, Chrome can offer **Install Afterhours** in its address bar or menu. This is an installed web app, not an EXE/DMG download. The install prompt is controlled by Chrome and may not appear in every browser or profile. Sign in first. The app still needs a network connection; it does not cache private game data for offline play.

Notifications are opt-in under **Notifications** in the header. They report someone opening the site, room creation, and the sender and text of room chat, **including chat in unlisted/private rooms**, to every subscribed club session other than the sender's session. A shared club password does not identify individual people; other sessions belonging to the sender can receive these notifications. Chrome/OS permissions and background execution must remain enabled for delivery while closed. Notifications can expose chat on lock screens or shared devices. Signing out or session expiry stops delivery to that session; sign in and enable again as needed. Events are not queued while the backend is offline.

To enable push, generate a stable VAPID key pair privately with `npx web-push generate-vapid-keys`. Set backend-only `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` (a contact `mailto:` or HTTPS URL). Never commit the private key. Set `PUSH_SUBSCRIPTION_FILE` to a writable persistent-volume path, separate from `CLUB_SESSION_FILE`. Both files must survive restarts, or sign-ins/subscriptions are lost. Keep one backend instance, and do not share these files between instances. Changing the VAPID keys invalidates existing browser subscriptions; users must turn notifications off and enable them again. Chrome's push service must be reachable from the backend. HTTPS (or localhost), a working signed-in session and the service worker are required; notifications are unavailable without server configuration. Browser push endpoints are restricted to Chrome's FCM service.

The proxy keeps club cookies on the Pages origin and forwards streaming audio and Socket.IO requests. An authenticated `/api/access` check protects frontend assets. Missing/invalid backend configuration fails closed with503. Invitations retain their room query through login. This design avoids relying on cross-site cookies between unrelated frontend/backend domains. [Pages Functions](https://developers.cloudflare.com/pages/functions/) uses the Workers runtime; its [WebSockets API](https://developers.cloudflare.com/workers/examples/websockets/) supports upstream upgrades. Local proxy-contract tests and Wrangler compilation pass; **actual hosted HTTPS/WebSocket behavior is not yet verified**.

Club sign-in asks for a display name so friends can identify one another; it is not an authentication credential and does not replace OpenFront's separate in-game username. Existing saved sessions require one re-sign-in after this update.

When a browser navigation reaches an unavailable backend, Pages displays a startup screen. Without a configured wake coordinator, the browser retries credential-free requests directly to the backend's public `/health` endpoint while Pages checks readiness for up to two minutes. Browser blockers can prevent this wake request, and this exposes the backend's public origin to visitors. With the optional GitHub Actions pathway below, Pages requests a server-side wake instead. In either case it reloads the original URL when the access gate responds, preserving invitations; persistent or invalid responses offer a manual retry. API, audio, WebSocket, and login submission errors are not automatically retried.

If the backend returns HTTP 429, the startup screen pauses wake and readiness requests until `Retry-After`, or for 60 seconds if that header is absent, before checking again. It does not dispatch a wake while the backend is rate-limited. The two-minute deadline still applies; a longer rate limit may require waiting and retrying later or contacting the hosting provider.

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

## Block Blast

Launch Block Blast · Solo or create a Block Blast room. The desktop-first board is8×8. Drag a tray piece, or click a piece and move its preview with the mouse; the piece stays attached to the cursor without a mobile-style lift. Click the board or use Place piece to commit. Keyboard: `1`–`3` select a piece, arrow keys move the preview, `Enter` or `Space` places it, and `Escape` cancels. Pieces keep their shown orientation.

The three-piece tray refills after every placement. Fill a complete row or column to clear it; crossing lines clear together. Score10 per block, plus100 × cleared lines² × combo multiplier; the multiplier starts at1 and rises by0.5 each combo step. Three placements without a clear reset the combo. Perfect clears add1,000. Every20 placements, a connected6–10-block large piece spanning4×4 joins the tray. Game over occurs when none of the tray pieces fits. Runs have no time limit or daily lock. Older saved Tile Fit runs retain their original9×9/box-clear rules so existing progress remains recoverable.

Solo saves validated placement history and best scores on this device. Races use private boards with the same piece sequence; highest score wins once every player locks out or retires, with tied winners. Retired players keep their recorded score but cannot win. Co-op shares one board/tray/score; each accepted move contributes its full earned points, including clear bonuses, to that player’s crew total. Stale board revisions are rejected, reconnection uses the normal room grace, and departed contributions remain. Board/piece generation and all game art/code are original; exact seeded sequences, oversized sampling and animation timing are not claimed identical to Play Daily.

## Word Hunt

Launch Word Hunt · Solo or create a Word Hunt room. Trace adjacent tiles in any direction without reusing a tile; release to submit. Tap/keyboard controls and an explicit Submit word button are available. Three shuffles preserve all sixteen letters and keep the clock running. Score:3letters100,4letters400,5letters800,6+letters2,000. Each word scores once per round, even across shuffles. Solo progress and best score save locally; the120-second clock continues through reloads/hidden tabs/leaving. There is no daily lock.

Rooms support private-board races and a shared co-op word set/three-shuffle budget. The server validates paths, word membership, score, layout/match identity and deadline. Different co-op words can arrive concurrently; duplicate words score once. Departed-player contributions persist, tokens reclaim seats within the normal grace period, and host control transfers. Race words stay private until the deadline, when scores and word comparisons appear. Highest score wins, ties share the win. Host returns to lobby for another round.

The public-domain ENABLE2K lexicon has171,108 playable entries with source notices in shared/data/. Daily Five uses its five-letter subset to validate guesses against a separate curated 220-answer bank, including 200 niche entries. The expanded answer cycle starts on 2026-12-23 UTC to preserve the prior day’s answer and saved progress; the answer bank and Word Hunt’s boards are original. Exact Word Hunt acceptance/layout selection can differ from Play Daily. Daily Five and Word Hunt load the lexicon on demand, separate from the hub bundle. No backend is needed for solo play after the frontend loads.

## Room behavior and limits

Rooms are kept in one server process's memory. Refresh/reconnect in the same tab uses session storage to reclaim the seat within60 seconds. Host control transfers to a connected player immediately. After grace expiry the departed seat is removed; too few drawing/telephone players reset to lobby. New seats join cards/drawing/Frontier before start. Songless accepts mid-round joins; at least10seconds must remain for scored eligibility, otherwise that song is a warm-up. Host can end a game and restart from lobby. Songless supports up to50seats; other current room types retain10. Remaining reference caps, spectator modes, advanced moderation and durable room persistence remain open.

Cards Against Humanity defaults to Xyzzy’s published US base deck (500 white/100 black). All 52 packs from its live View Cards catalog (snapshot 2026-11-11) are selectable, alongside the preserved 42-pack 2017 archive, historic classic printable (500 white/80 black) and official free Family printable (505 white/95 black). Use Select all 52 Xyzzy packs in the lobby, then View cards to search, filter black/white cards and browse every selected card in pages. Repeated wording is deduplicated during play; different Pick/Draw versions remain separate. The live 52-pack selection yields 618 black/2,545 white cards from 718 black/2,695 white source identities; content attribution and CC BY-NC-SA terms are in server/data/README.md and each downloadable pack. This is an independent implementation, with no affiliation claimed. It is not the latest retail catalog or every custom Cardcast deck. Original Core/Arcade packs remain optional. Frontier is independently written and deliberately simplified, not a port of OpenFront.

## Verification and continuation

```
npm test
npm run lint
npm run build
```

Current tests cover game rules, real Socket.IO clients, secret views and lifecycle recovery, copied-file integrity/range playback, private HTTP/WebSocket access and optional Jellyfin proxy fixtures. Historical browser sessions verified copied audio, shared theme/audio isolation, actual rhythm recording/hold/tap scoring, a complete Songless solo run and two-client cooperative scoring/auto rounds/host transfer. Earlier multi-client browser checks verified drawing and telephone. Physical mobile input, full upstream endgames and advanced modes remain unverified; see the progress record.

To resume after a credit interruption, say **continue** in the existing chat. Workspace/repository AGENTS.md routes the agent to [RESUME.md](RESUME.md), the full [checklist](IMPLEMENTATION_PROGRESS.md), [requirements](docs/requirements.md), and current Git/source state. Do not rely on a dev process surviving interruption. Your friend's agent can use [the handoff and suggested independent work](docs/AGENT_HANDOFF.md). No work has been assigned or messaged to that agent.

[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) records the full A Dark Room source/license and integration modifications. Preserve upstream attribution and license obligations.

## Mode coverage and motion

Every requested game must ultimately support solo plus multiplayer. Social games also need computer players/practice; originally solo games need competitive/cooperative variants. Only Songless currently has all three solo/competitive/cooperative forms. See the per-game mode audit; none of the other games is declared complete merely because one mode works.

The interface remains2D. Shared motion covers page/shelf entrances, buttons/focus, theme transitions, scores, reveals, radio and game feedback, with reduced-motion CSS. `client/qa/responsive.html` embeds the real app at390/768/1280px for development QA; it is not a physical touch-device simulator and is not part of the production build.
