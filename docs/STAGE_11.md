# Stage 11 — Fermi estimation

## Scope delivered

Fermi now has an untimed solo loop with validated local recovery and best-streak tracking, plus private synchronous competitive and cooperative rooms for 2–10 human players. Competitive players keep independent streaks and are eliminated after an estimate falls outside a factor of ten. Cooperative rooms combine active estimates with the geometric mean and share one streak.

The original question bank contains 30 source-backed questions, ten each for easy, medium and hard. Private matches use a server-seeded 12-question sequence: three easy, five medium and four hard. The server owns submissions, the hidden-until-ready reveal barrier, scoring, departures, standings and match completion. Calculator expression history and scratchpad notes remain local. The question bank is public, so rooms are casual rather than cheat-proof.

The room UI supports host-controlled mode selection, submitted/waiting status, answer/source/derivation reveal, cooperative contributions, eliminations and final standings. Fermi rooms cannot be listed publicly.

The room client is committed locally as `d48d952`; the room state machine and Socket.IO integration are `db41161` and `d64398c`. No push, merge or deployment was made.

## Verification

Commands were run from the repository root, with Homebrew Node added to `PATH` where needed:

- `/opt/homebrew/bin/node --test server/fermi-rules.test.js server/fermi-questions.test.js server/fermi.test.js server/fermi.integration.test.js` — 20 passed.
- `PATH=/opt/homebrew/bin:$PATH /opt/homebrew/bin/node --test --test-concurrency=1 client/src/games/Fermi.test.js client/src/games/FermiCalculator.test.js client/src/games/fermi-run.test.js client/src/games/fermi-storage.test.js client/src/club/LobbyVisibilitySetting.test.js` — 28 passed.
- `PATH=/opt/homebrew/bin:$PATH npm test` — latest run: 279 passed, 0 failed, 2 skipped. An earlier closeout run passed 270 and had nine non-Fermi Socket.IO integrations report polling/connection-refused errors; the full serial rerun then passed. The earlier parallel failures' cause is not established.
- `PATH=/opt/homebrew/bin:$PATH npm run lint` — passed without warnings.
- `PATH=/opt/homebrew/bin:$PATH npm run build` — passed; Vite reported the existing Word Hunt chunk-size advisory.
- `git diff --check` — passed.

The deterministic ordering check now covers reproducibility and the expected IDs in the second hard-tier shuffle cycle.

The final whole-range review found no Critical or Important issues. Its two minor findings were addressed: tied/zero solo streaks no longer claim a new best, and the room live region announces a concise verdict without wrapping the detailed player results, answer, derivation, or sources.

## Not verified

No browser gameplay, hosted session, or physical-device behavior was exercised. In particular, solo progression, room creation/join/reconnect, multi-client reveal timing, and narrow-screen interaction remain unverified in a running UI. The owner waived browser-specific QA; automated tests and a passing build are not gameplay proof.

No push, merge, deployment, or Jellyfin/media change was made.
