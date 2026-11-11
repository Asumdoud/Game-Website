# Afterhours Game Club

A lightweight game night hub for up to 10 friends per room. The React/Vite client is in `client/`; the Express and Socket.IO server is in `server/`.

## Games

- **Wild Cards** is a party-card game for 3–10 players. The host chooses packs in the lobby; players submit answers, a rotating Card Czar picks a winner, and the server tracks scores. The host advances each round.
- **Frontier** launches a separately hosted fork of [OpenFrontIO](https://github.com/openfrontio/OpenFrontIO), a real-time territory strategy game. The forked source is in `openfront/`; it retains OpenFront attribution and licenses and includes the World 4000, Europe, and North America maps.
- **Daily Five** is a browser-only daily word puzzle. Guesses are stored locally and the puzzle changes at midnight UTC. It does not need a server or socket connection.

The included Core and Arcade cards are **original sample content**, not Cards Against Humanity's core game or expansion packs. Cards Against Humanity and its expansions are not included; check the rights and license for any third-party cards before adding or distributing them. To add your own packs, edit `server/cards.js` using the existing `name`, `prompts`, and `answers` format.

The `openfront/` application is forked from OpenFrontIO at commit `5bc2925873d94b12484cf7b6e8d2b4f8b4fe237b`. Its code is licensed under AGPL-3.0; the included open assets are CC BY-SA 4.0. OpenFront copyright notices are retained in the game UI. Restricted `proprietary/` assets are not included. The game footer provides a downloadable source archive at `/openfront-source.tar.gz` for network users; keep this link and archive available when deploying the fork.

## Run locally

1. Install Node.js 20.19+ or 22.12+ and npm for the game hub.
2. From the repository root, install the hub dependencies:

   ```sh
   npm ci
   ```

3. In one terminal start the server:

   ```sh
   npm run dev:server
   ```

4. In another terminal start the client:

   ```sh
   npm run dev:client
   ```

5. Open `http://localhost:5173`, enter a nickname, and create a room. Share its six-character code with friends, who enter a nickname and join from the hub. To play from other devices, expose the client and server on your network and configure the URLs and allowed origin as described below.

The server defaults to port `3001` and accepts browser connections from `http://localhost:5173`. For a different port or frontend origin, set environment variables before starting the server, for example:

```sh
PORT=3001 CLIENT_ORIGIN=http://localhost:5173 npm run dev:server
```

`CLIENT_ORIGIN` is a comma-separated list of exact browser origins (scheme, hostname and port, without a trailing slash). It controls Socket.IO CORS and origin checks. Set `VITE_SERVER_URL` when starting/building the client if the server is not at `http://localhost:3001`:

```sh
VITE_SERVER_URL=http://localhost:3001 npm run dev:client
```

The Frontier card defaults to the official `https://openfront.io`. Set `VITE_OPENFRONT_URL` when starting or building the hub to use your own fork instead:

```sh
VITE_OPENFRONT_URL=https://your-openfront.example.com npm run dev:client
```

Run `npm test` for the server integration test, `npm run lint` for the client lint check, and `npm run build` for a production client build.

## Run the OpenFront fork

The fork runs its own client and multiplayer server; it does not use this site's Socket.IO room server or root dependencies. It requires Node.js 24.15+ and npm 12.1+. From the repository root, install its dependencies and start it:

```sh
cd openfront
npm run inst
npm run dev
```

Open the fork at `http://localhost:9000`. To link the hub's Frontier card to this local fork, start the hub client with `VITE_OPENFRONT_URL=http://localhost:9000 npm run dev:client` from the repository root.

For production, build from `openfront/` with `npm run build-prod` and deploy using its included `Dockerfile`. Configure the OpenFront server environment as described in `openfront/OPENFRONT-README.md` and `openfront/example.env`, then set the hub's `VITE_OPENFRONT_URL` to the deployed fork's origin. The fork's development and production builds generate the AGPL source archive linked in its footer; keep that download available when deploying.

The fork's map catalog is intentionally reduced to World 4000, Europe, and North America to keep this repository practical to clone. The source archive is generated during OpenFront builds and served from the game footer so users of a network deployment can obtain the corresponding source even though this repository is private.

## Deploy separately

The frontend is static; the backend must be a Node process that supports long-lived Socket.IO connections and WebSocket upgrades.

### Backend: for example, Render

1. Create a **Web Service** from this repository, with the repository root as the root directory and a supported Node version (e.g. set `NODE_VERSION` to `22`).
2. Set the build command to `npm ci` and the start command to `npm run start --workspace server`.
3. Set `CLIENT_ORIGIN` to your exact deployed frontend origin, for example `https://your-site.pages.dev`. For multiple approved frontend origins, separate them with commas. The platform supplies `PORT`; the server listens on it. Health checks can use `/health`.
4. Deploy and note the public HTTPS backend URL. Ensure the hosting platform permits WebSocket upgrades.

### Frontend: for example, Cloudflare Pages

1. Create a Pages project from the same repository, with the repository root as the root directory.
2. Set the build command to `npm ci && npm run build` and the output directory to `client/dist`.
3. Set the build environment variable `VITE_SERVER_URL` to the public HTTPS backend URL, for example `https://your-game-server.onrender.com`, with no trailing slash. Vite embeds this value at **build time**, so redeploy after changing it.
4. Deploy. Update `CLIENT_ORIGIN` on the backend to the actual Pages origin and redeploy/restart the backend. Include preview origins explicitly if you want to use them; do not use a wildcard for a private group.

Use HTTPS on both sides in production. Free hosting services may sleep or restart, and plans and availability can change. Room state is held only in server memory: restarts, sleeping instances, and deployments erase rooms. Run a **single server instance**; multiple independent instances do not share rooms. Players have 60 seconds to reconnect using their browser tab's session storage; after that they are removed, the host transfers if needed, and an empty room is deleted. Refreshing the same tab can reconnect, but a new tab or cleared storage cannot reclaim the seat. The daily puzzle's local progress is separate from multiplayer sessions.

This is intended for a trusted group, not a public service: room codes are invitations, not passwords, and there are no accounts, moderation, persistence, or rate limits. Avoid sharing sensitive information in nicknames or rooms.
