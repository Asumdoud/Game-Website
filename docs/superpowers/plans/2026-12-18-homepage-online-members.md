# Homepage Online Members Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Require a display-only name at club sign-in and show authenticated, currently connected members on the homepage.

**Architecture:** Store the entered name with the existing authenticated session and expose it only to authenticated HTTP and Socket.IO clients. Track one in-memory presence entry per session, broadcast roster changes over the existing Socket.IO connection, and render a responsive homepage roster without adding accounts, a database, or a second connection.

**Tech Stack:** React 19, Vite, Express 5, Socket.IO 4, Node.js built-in `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-18-homepage-online-members-design.md`

## Global Constraints

- Names are display-only, non-unique, trimmed, and 1–20 characters; do not restrict their character set.
- The shared club password and existing session token remain the access controls; names are not credentials or proof of identity.
- Invalidate pre-feature sessions without names so members sign in once more; parse their old stored record shape without failing server startup.
- Count one entry per authenticated session, even across multiple tabs; remove it after the final socket disconnects or logout.
- Retain the editable nickname flow for local development when the access gate is disabled.
- Do not change OpenFront’s separate in-game username flow.
- Preserve unrelated work; do not stage or modify existing unrelated changes, including the current `RESUME.md` changes.
- Do not deploy or publish.

---

## File Structure

- `server/access.js`: login form validation, display-name session persistence, authenticated identity lookup, and `/api/access` response.
- `server/access.test.js`: required-name, name validation, API identity, persistence, logout, and legacy-session tests.
- Existing login test fixtures in `server/private-socket.test.js`, `server/openfront-access.test.js`, `server/library.test.js`, `server/bandle-media.test.js`, `server/songless-archive.integration.test.js`, `server/openfront-gateway.test.js`, and `openfront/tests/private-club-smoke.mjs`: submit the newly required display name.
- `server/index.js`: maintain per-session socket presence, broadcast `presence:update`, and use the authenticated display name for Afterhours room players.
- `server/private-socket.test.js`: verify authenticated presence, same-session tab deduplication, room identity, disconnect, and logout.
- `client/src/App.jsx`: receive presence events, use the server-provided name in room flows, and place the roster with the open-room directory.
- `client/src/club/OnlineMembers.jsx` and `client/src/club/online-members.css`: accessible roster panel and responsive layout.
- `client/src/club/presence.js` and `client/src/club/presence.test.js`: pure alphabetical display ordering and its focused test.
- `client/src/games/Bandle.jsx` and `client/src/games/Songless.jsx`: show the signed-in name in production instead of offering a second editable identity; preserve their local-development nickname input.
- `README.md`: document the display-name sign-in and one-time re-sign-in.

## Task 1: Add Display Names To Club Sign-In Sessions

**Files:**
- Modify: `server/access.js`
- Test: `server/access.test.js`
- Modify login fixtures: `server/private-socket.test.js`, `server/openfront-access.test.js`, `server/library.test.js`, `server/bandle-media.test.js`, `server/songless-archive.integration.test.js`, `server/openfront-gateway.test.js`, `openfront/tests/private-club-smoke.mjs`
- Modify: `README.md`

**Interfaces:**
- `POST /login` accepts `username`, `password`, and the existing optional `next`.
- `GET /api/access` returns `{ authenticated: true, username: string }` for a named session. The no-gate local-development response remains authenticated with no username.
- `createAccessGate()` exposes `usernameForSession(sessionKey)`, returning the active session’s username or `null`.
- Persist new session rows as `[sessionKeyHash, expiresAt, username]`. Parse legacy two-field rows but do not load them as authenticated sessions.

- [ ] **Step 1: Add failing access-gate tests.** In `server/access.test.js`, assert the login page has a required display-name input with `maxlength="20"`, blank and 21-character names return HTTP 400, and an arbitrary Unicode name is trimmed and returned by `/api/access`:

```js
const login = await fetch(base + '/login', {
  method: 'POST',
  body: new URLSearchParams({
    username: '  Mia 🍊  ',
    password: 'test-only-password',
  }),
  redirect: 'manual',
})
assert.equal(login.status, 303)
const cookie = login.headers.get('set-cookie').split(';')[0]
assert.deepEqual(
  await (await fetch(base + '/api/access', { headers: { cookie } })).json(),
  { authenticated: true, username: 'Mia 🍊' },
)
```

- [ ] **Step 2: Run the focused test and confirm it fails for the missing behavior.**

Run: `node --test server/access.test.js`

Expected: the new form/name assertions fail because `/login` does not yet require or return a username.

- [ ] **Step 3: Implement the named-session contract in `server/access.js`.** Add the required `username` field before the password field; trim and reject names outside 1–20 characters without restricting characters; return a clear HTTP 400 login-page message for invalid names; store the name with the session hash and 14-day expiry; expose `usernameForSession`; and add `username` to the authenticated `/api/access` response. Keep the token hash, password check, origin check, rate limit, cookie settings, logout revocation, and `next` redirect behavior unchanged. Ignore legacy two-field records when loading valid sessions so visitors must sign in again while the existing session file remains parseable.

- [ ] **Step 4: Extend access tests for persistence and migration.** In the existing restart test, log in as `"Mia"`, assert `/api/access` still returns `"Mia"` after restart, and assert logout removes that identity. For migration, rewrite the saved row to its old `[sessionKeyHash, expiresAt]` shape, restart the gate, and assert that cookie receives HTTP 401 from `/api/access` and is redirected to `/login`.

- [ ] **Step 5: Update every existing direct login fixture.** Add a `username` entry to every valid and wrong-password form submission in the listed tests; preserve each test’s existing expected password, origin, redirect, and OpenFront behavior. Update the README’s private-access section to explain that the sign-in name is display-only and existing sessions require one re-sign-in.

- [ ] **Step 6: Run access and session-dependent tests.**

Run: `node --test server/access.test.js server/private-socket.test.js server/openfront-access.test.js server/library.test.js server/bandle-media.test.js server/songless-archive.integration.test.js server/openfront-gateway.test.js`

Expected: all listed tests pass, including name persistence and legacy-session reauthentication.

- [ ] **Step 7: Commit only the access, fixture, and README files.**

```bash
git add server/access.js server/access.test.js server/private-socket.test.js server/openfront-access.test.js server/library.test.js server/bandle-media.test.js server/songless-archive.integration.test.js server/openfront-gateway.test.js openfront/tests/private-club-smoke.mjs README.md
git commit -m "feat: require club display names at sign-in"
```

## Task 2: Track Authenticated Socket Presence

**Files:**
- Modify: `server/index.js`
- Test: `server/private-socket.test.js`

**Interfaces:**
- On each authorized socket, emit `presence:update` with `{ username, users }`, where `username` is that socket’s session name and `users` is the alphabetized list of active session names. Do not include session keys or cookie data.
- `users` contains one entry per active session, not one per socket; duplicate names from distinct sessions remain separate entries.
- If the access gate is disabled in local development, send only that socket `{ username: null, users: [] }`; do not add anonymous sockets to or broadcast them through the roster.
- Authenticated `create` and all `join` requests, including token-based reconnects, use `usernameForSession(socket.data.sessionKey)` as the room player name. Unauthenticated local-development requests retain their submitted nickname.
- When clearing room state after `leave` or replacing an old room socket, preserve `sessionKey`, `username`, and the presence association.

- [ ] **Step 1: Add a failing Socket.IO presence integration test.** Extend `server/private-socket.test.js` with a login helper that posts a username, `nextPresence(socket)` that resolves `socket.once('presence:update', ...)`, and `waitForConnect(socket)` that resolves on `connect` or rejects on `connect_error`. Create test clients with `autoConnect: false`, attach `nextPresence` before calling `connect()`, and assert an initial single-user roster, a second distinct session, and a second tab using the first cookie:

```js
const firstUpdate = nextPresence(first)
await waitForConnect(first)
assert.deepEqual(await firstUpdate, { username: 'Avery', users: ['Avery'] })
```

Assert the second tab also sees only one `"Avery"` entry and a separate `"Blair"` session produces `['Avery', 'Blair']`.

- [ ] **Step 2: Run the socket test and confirm it fails because no presence event exists.**

Run: `node --test server/private-socket.test.js`

Expected: the new test times out waiting for `presence:update`.

- [ ] **Step 3: Implement the per-session presence map in `server/index.js`.** On connection, resolve the authenticated session name, add the socket ID to that session’s socket set, and send a snapshot. Broadcast a new snapshot when a session’s first socket connects or its last socket disconnects. Sort the names with case-insensitive `localeCompare`; never send session keys. If no access gate is configured, send `{ username: null, users: [] }` only to that socket and do not add it to the shared roster.

- [ ] **Step 4: Preserve identity during room cleanup.** Run presence cleanup at the start of every socket disconnect, even when the socket is not in a room. In both the `leave` handler and the replaced-socket path in `join()`, clear only room/action fields and retain `sessionKey`, `username`, and presence metadata. This ensures final-tab disconnect and logout still remove presence after a room leave or replacement.

- [ ] **Step 5: Bind Afterhours room player names to the authenticated session.** In `create` and every `join`, including a rejoin using an existing room token, set the player name from `access.usernameForSession(socket.data.sessionKey)` instead of client-supplied `data.name`; keep client-supplied names only for the no-gate local-development path. Leave OpenFront ticket and in-game identity behavior unchanged.

- [ ] **Step 6: Finish the integration test.** Verify a client-supplied `"Spoofed"` name does not replace the authenticated name in room state; a separate session using the same `"Avery"` name creates a second roster entry; disconnecting one tab from Avery’s first session leaves both Avery entries online, and disconnecting that session’s final tab removes only its entry. Verify a new session named `"Morgan"` that rejoins Avery’s room token replaces Avery as the room player name and that the replaced socket is removed from presence. Also verify that after Blair leaves a room, logging Blair out still disconnects Blair and broadcasts the updated roster. Retain the existing unauthenticated socket rejection assertion.

- [ ] **Step 7: Run socket and server tests.**

Run: `node --test server/private-socket.test.js`

Expected: initial snapshots, updates, deduplication, canonical room names, disconnects, logout, and unauthenticated rejection all pass.

Run: `npm test`

Expected: the complete server test suite passes.

- [ ] **Step 8: Commit only the server presence files.**

```bash
git add server/index.js server/private-socket.test.js
git commit -m "feat: broadcast signed-in club presence"
```

## Task 3: Render The Live Roster And Use The Session Name In The UI

**Files:**
- Modify: `client/src/App.jsx`
- Create: `client/src/club/OnlineMembers.jsx`
- Create: `client/src/club/online-members.css`
- Create: `client/src/club/presence.js`
- Create: `client/src/club/presence.test.js`
- Modify: `client/src/games/Bandle.jsx`
- Modify: `client/src/games/Songless.jsx`

**Interfaces:**
- `OnlineMembers` accepts `{ users, status }`, where `status` is one of `connecting`, `ready`, `disconnected`, `unavailable`, or `unsigned`.
- `sortOnlineNames(names)` returns a new array sorted alphabetically without mutating its input.
- `App` listens for `presence:update`; a string `username` becomes the production room name, and `users` plus connection state feed `OnlineMembers`.

- [ ] **Step 1: Add a failing pure client test.** Create `client/src/club/presence.test.js` using `node:test` and assert `sortOnlineNames(['Zed', 'ada', 'Ada', 'Milo'])` returns `['ada', 'Ada', 'Milo', 'Zed']` without changing the input array.

- [ ] **Step 2: Run the test and confirm the helper is missing.**

Run: `node --test client/src/club/presence.test.js`

Expected: the test fails because `presence.js` does not exist.

- [ ] **Step 3: Add the sorting helper and `OnlineMembers` panel.** Render a semantic “Online now” section with the live count in an `aria-live="polite"` status, green dots, and a scrollable alphabetized list. For `connecting`, `disconnected`, and `unavailable`, render status text rather than stale names or an empty roster. For `unsigned`, explain that the roster is available to signed-in club members. Render all names as React text.

- [ ] **Step 4: Connect `App.jsx` to the server event.** Track `users`, `presenceStatus`, and `sessionUsername`; listen for `presence:update`, clear the roster on disconnect, and show unavailable state on `connect_error`. In production, use `sessionUsername` for all Afterhours multiplayer `create`/`join` calls and reject those actions while the identity is still loading. In local development, continue using the editable local nickname.

- [ ] **Step 5: Remove duplicate production identity inputs.** Hide the homepage nickname input in production. Pass the server name into `BandleRoomSetup` and `SonglessRoomSetup` as a fixed identity and display “Playing as {name}” instead of an editable name input; keep existing editable inputs when the development access gate is disabled. Do not alter OpenFront’s separate username UI.

- [ ] **Step 6: Place and style the roster.** Wrap the existing open-room directory and `OnlineMembers` in a two-column homepage layout with the roster beside open rooms on wide screens and stacked below them on narrow screens. Use existing Afterhours CSS variables, focus styles, and responsive breakpoints; preserve all existing room-directory behavior.

- [ ] **Step 7: Run focused client and integration tests.**

Run: `node --test client/src/club/presence.test.js`

Expected: alphabetical ordering passes and the input remains unchanged.

Run: `node --test server/private-socket.test.js`

Expected: the UI-facing `presence:update` payload contract remains unchanged and passes.

- [ ] **Step 8: Run complete verification.**

Run: `npm test`

Expected: all server tests pass.

Run: `node --test openfront/tests/private-club-smoke.mjs`

Expected: the updated club sign-in fixture still completes the private OpenFront ticket handoff and in-game join.

Run: `npm run lint`

Expected: no lint errors in client, server, shared rules, Pages functions, or wake worker.

Run: `npm run build`

Expected: Vite completes successfully; the build alone is not treated as proof of rendered-layout or gameplay correctness.

- [ ] **Step 9: Commit only the client feature files.**

```bash
git add client/src/App.jsx client/src/club/OnlineMembers.jsx client/src/club/online-members.css client/src/club/presence.js client/src/club/presence.test.js client/src/games/Bandle.jsx client/src/games/Songless.jsx
git commit -m "feat: show online members on the homepage"
```
