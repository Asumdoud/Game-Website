# Main integration — 2026-11-12

Owner instruction: “merge with the main repo.” This authorizes merging/pushing to main, not deployment. Future pushes still require authorization. The full requested game/mode/fidelity scope remains tracked in IMPLEMENTATION_PROGRESS.md.

## Inputs and resolution

- Fetched origin/main:96abf0b16fdff8cce61c274b8d581aabe06935a2, including friend’s merged OpenFront PR #2 /2cf6d8c.
- Feature input:codex/game-club-expansion at64321f8, all stages1–10, latest game implementation18d77a3 (Tile Fit). No feature commits dropped, rebased or rewritten.
- Created local main tracking origin/main and merged the feature history with two parents.
- Resolved README/App/package/server/test conflicts by retaining the expanded authoritative hub, private app/media/socket protection and original Frontier, and retaining the separate OpenFront fork and its commands/launch. OpenFront was named separately to avoid calling the original20-tile Frontier an OpenFront implementation.
- OpenFront tracked files are byte-for-byte unchanged from origin/main96abf0b. Server/shared/functions/private-media/club source remains identical to the feature parent. Both histories/branches remain available; no force push or branch deletion.
- OpenFront launcher supports VITE_OPENFRONT_URL. With no setting it explicitly opens the official service, preserving upstream main’s default behavior; the external link is not counted as local completion. The fork’s separate runtime, server, source-offer and integration limits are documented in README/notices/controls/matrices.

## Verification

- Safari confirmed GitHub Private badge and0open PRs before upload. GitHub connector cannot read this private repository; SSH Git and authenticated Safari worked.
- Full merged hub test suite:76passed,0failed/skipped,43.984s. Includes rule tests, real Socket.IO multi-client gameplay/reconnect/host/lifecycle and production private access/media/Pages tests. Log:/private/tmp/gameclub-main-merge-tests.log.
- Source lint passed. Production hub build passed; existing lazy Word Hunt dictionary warning remains (~479KB gzip), not a new merge error. Logs:/private/tmp/gameclub-main-merge-lint.log and gameclub-main-merge-build.log.
- Integration diff whitespace check against the feature parent passed. Full merge-to-old-main whitespace check reports preexisting upstream A Dark Room formatting; vendored source intentionally preserved.
- OpenFront source archive script succeeded:7,186entries, expected code/license/package/build files present; hub private media, credentials and node_modules not included. The generated archive is ignored by Git. Log:/private/tmp/gameclub-main-merge-source.log.
- Safari: combined Frontier/OpenFront shelf, OpenFront search, theme switching, light desktop view and390px embedded phone layout reviewed. Explicit official destination visible. No physical touch-device or full OpenFront gameplay claim.
- Full OpenFront dependency install/build/gameplay was not run: its package requires Node>=24.15<25/npm>=12.1<13, while this machine has Node26.11.1/npm11.20.0. Root hub build/tests do not validate that separate application. Shared private hosting/theme/media/rooms and remaining reference modes stay open.

## Continuation

Signed merge de4c6ce9eb3e15def9bd74334b0de0f944b7f975 was pushed to origin/main and independently matched with git ls-remote. Both input commits are ancestors; working tree was clean. This documentation follow-up records the completed upload. Check Git for the latest documentation checkpoint. No site deployment, hosting/domain changes, media-original edits or friend-agent messages occurred. Continue the next listed game (/fermi) after this integration unless the owner steers otherwise. The entire collection is not complete.
