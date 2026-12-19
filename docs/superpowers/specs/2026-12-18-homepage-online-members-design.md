# Homepage Online Members Design

## Goal

Show which signed-in Afterhours Game Club members are currently online, by the
display name they enter alongside the shared club password. This is a
display-only name, not an account or credential.

## Approved approach

Bind the submitted display name to the existing authenticated session and use
the existing Socket.IO connection for live presence. This keeps the shared
password as the only access control, makes the server the source of the roster,
and avoids adding an account system, database, or separate connection.

Names are arbitrary, may be duplicated, and may change at each new sign-in.
Trim whitespace, require 1–20 characters, and do not restrict the character
set. The name is visible to other authenticated club members and is never used
as a credential or proof of identity; the existing authenticated session
continues to authorize HTTP and Socket.IO requests.

## Sign-in and identity

- Add a required display-name field to the existing `/login` page, before the
  shared club-password field. Preserve the `next` redirect behavior and the
  current password gate.
- Store the display name with the existing hashed session key and expiry. It
  follows that sign-in session's lifetime and is removed on logout or expiry;
  there is no persistent user profile.
- Include the display name in the authenticated `/api/access` response and
  make it available to the authenticated Socket.IO connection.
- In gated production, use this session name as the player's name when
  creating or joining a game. Remove the duplicate nickname field from the
  production homepage.
- Sessions persisted before this change have no display name. Invalidate those
  legacy sessions so each existing visitor signs in once with a name. Continue
  to accept the old on-disk record shape while loading so a deployment does
  not fail on existing session files; do not treat a name-less record as
  authenticated.
- When the access gate is disabled for local development, retain the existing
  editable nickname flow so local game development does not depend on the
  production sign-in page. Do not present anonymous development sockets as
  authenticated online members.

## Live presence

- On an authorized Socket.IO connection, associate that socket with its
  server-verified session key and display name.
- Send an initial presence snapshot and broadcast updates when the first
  socket for a session connects or its last socket disconnects.
- Deduplicate by session key, not by display name: multiple tabs for one
  sign-in are one online member, while two visitors may have the same name.
- Remove a member immediately after their final socket disconnects, including
  disconnects caused by logout or session expiry. Reconnection adds them back.
- Keep presence in memory only. It represents connected members, not recent
  activity, online history, friends, or game-room membership.
- Send presence only through the existing authenticated Socket.IO server.
- Do not use the submitted name to grant or deny a request. The required name
  is collected at sign-in; the existing session token remains the access
  credential.

## Homepage presentation

- Place an “Online now” panel beside the existing open-room directory on wide
  screens; stack the sections on narrow screens.
- Show the live count, an online indicator, and an alphabetized list of names.
  Keep the roster scrollable when it grows and expose its count as a polite
  status update for assistive technology.
- Distinguish loading/reconnecting from a successfully loaded empty roster so
  connection failures are not presented as zero members online.
- Match the existing Afterhours theme, keyboard focus treatment, and responsive
  layout. Do not add chat, profile controls, status customization, or
  notifications.

## Failure and privacy behavior

- The username does not change the existing authorization boundary. Invalid
  or missing usernames prevent a new login; unauthorized HTTP and socket
  requests remain rejected.
- Render names as text, not HTML. Since names are public to signed-in club
  members and intentionally unverified, do not imply that they prove identity.
- If Socket.IO is disconnected, show a reconnecting/unavailable state and do
  not present stale presence as current.
- The roster is private to signed-in members and is not exposed to public
  visitors.

## Verification

- Extend access-gate tests for required name validation, arbitrary and duplicate
  names, API identity visibility, persistence, logout, and legacy-session
  reauthentication.
- Add Socket.IO integration coverage for initial/update snapshots, same-session
  multi-tab deduplication, session names in game rooms, final-tab disconnect,
  and logout.
- Run the focused access and Socket.IO tests, then the repository's `npm test`,
  `npm run lint`, and `npm run build`. The client has no component-test
  framework; a successful build is not evidence that gameplay or rendered
  layout works.
- Do not deploy or publish as part of this work.
