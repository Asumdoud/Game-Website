# Shared work with the owner's friend and their agent

The owner has a friend contributing to this same project, with a more available agent and higher usage limit. That agent is a useful partner for external setup and large tasks. Its identity, branch, and coordination channel have not been specified. Do not infer who it is or send it messages without the owner's instruction. No subagents were spawned for this task.

## Coordination contract
- Current work is on `codex/game-club-expansion`; do not edit/rewrite the friend's branch or force-push.
- Before integration, fetch and compare origin/main and open branches/PRs. Initial main was 59c2286. Preserve concurrent work and verify conflicts against both implementations.
- Work can be shared through committed requirements, this handoff, game modules, and PRs if requested. Keep external credentials/media out of Git.
- Read RESUME.md for the latest actual state. IMPLEMENTATION_PROGRESS.md is the game checklist; docs/requirements.md has the clarified scope/reference evidence.

## Good independent areas for the friend's agent
These are **suggested handoff tasks**, not assignments that have been sent:
1. Inventory all official interactive Google Doodles and Google Search games into a finite dated manifest; inspect reference mechanics and license status. Do not replace that collection with three examples.
2. Inspect and integrate full OpenFront under its AGPL/source-offer and asset rules, on a separate branch. Current Frontier is deliberately independent and must remain available.
3. Configure a private Jellyfin read-only API connection for the game server (server env only), identify permitted recordings and whether actual separate instrument stems exist. Do not modify library files or upload them to Git.
4. Prepare hosting options (private Umbrel vs cloud Node/WebSocket host), account/domain setup and production media connectivity; no deployment until owner requests it.
5. Research Rhythm Plus (https://rhythm-plus.com/ and its official wiki), isolate licensed source if useful, preserve note timing/holds/scoring/editing. A universal music-player audio-focus contract already reserves `rhythm-plus` as exclusive.

## Interfaces to avoid collisions
- Core integration: shared/catalog.mjs, client/src/App.jsx, client/src/club/, server/index.js are being changed in this branch. Coordinate merges deliberately.
- New independent game rules can live in shared/<game>-rules.mjs, server/games/<game>.js, client/src/games/<Game>.jsx with tests. Suggest integration patch rather than editing App.jsx simultaneously.
- Every new game uses the shared Afterhours theme. Audio-clue/rhythm games declare `audioFocus: 'exclusive'` and a canonical id; `useGameAudioFocus` hides/pauses the persistent player. No background music during Songless, Bandle/Layered, Rhythm Plus, or equivalent games.
