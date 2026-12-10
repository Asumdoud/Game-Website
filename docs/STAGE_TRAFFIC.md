# Traffic Jam board and controls update — 2026-12-09

## Changes

- Added 6×6, 7×7 and 8×8 board selection in solo setup and the multiplayer host lobby. New sizes extend the twelve base layouts with two or four extra vehicles in the added lanes; the classic 6×6 layout remains available. The chosen size is kept in solo saves and carried into race/co-op runs.
- Reworked the board as a top-down parking lot with clearer lane markings, striped fixed blockers, a visible exit, distinct vehicle colors, glass/roof details and a selected-lane highlight. Vehicle slides use eased position transitions; stage boards animate in. Reduced-motion preferences disable these effects.
- Added three input choices: drag plus arrow keys, tap directional buttons, and WASD plus arrow buttons. Selecting a car focuses the board so keyboard movement can continue without relying on a browser's pointer-focus behavior. The “Free target” button remains available.
- Updated run-best-time IDs by board size while retaining the existing classic-board key for old 6×6 records.

## Solvability and verification

- `node --test server/traffic-rules.test.js`: 8/8 pass. Every generated size/layout variant replays its stored solution; a breadth-first search finds solutions for a representative layout in every difficulty tier at all three sizes. Save/restore, race and co-op size propagation are also covered.
- `node --test --test-name-pattern='real traffic' traffic.integration.test.js` from `server/`: real Socket.IO race and co-op flow passes, including reconnect/host transfer and stale-action checks.
- `npm run lint` and `npm run build` pass. The build retains the existing large Word Hunt chunk warning.
- Safari local playtest selected an 8×8 board, confirmed the redesigned board and input selector, moved a car with the arrow button, and solved the first two stages. The shared Safari tab switched to another in-progress task before stage three. The rules test replays all three stages for every generated layout, but a full three-stage Safari run, reduced-motion runtime, physical touch hardware and a post-focus-fix WASD keypress were not verified.
- The full server suite previously showed Socket.IO XHR polling connection errors across multiple games while other project work was active. The focused Traffic Jam integration test passes; the full suite was not confirmed green in this checkpoint.

## Files

- `shared/traffic-rules.mjs`
- `client/src/games/TrafficJam.jsx` and `client/src/games/traffic.css`
- `server/games/traffic.js`, `server/games/staged-room.js`, `server/index.js`
- `server/traffic-rules.test.js`
- `README.md`, `docs/game-controls.md`, `docs/REFERENCE_FIDELITY.md`

No deployment was performed.
