# Stage6 — Air Hockey

Sequence executed: play reference in Safari and verify ordered keys/exit/stage/reset; generate original BFS-solvable mazes; share stage/save/timer/room lifecycle with Traffic Jam; implement solo/race/co-op and animated controls; verify rules, real clients and Safari desktop/390px; checkpoint.

Core:13×13 ice/walls, full-axis slides, three ordered keys/unlocked exit, three timed stages.12 original mazes (four/tier),64 routes. Keyboard/WASD/buttons/swipe, active-key/status/exit indicators, animated puck and reduced-motion CSS. Solo saved event replay, local best/splits/reset with clock preserved. Multiplayer2–10 with private board races or one shared puck, authoritative clocks/revisions/results and lifecycle. Rooms keep state in memory; no deployment.

Shared refactor: shared/staged-run.mjs handles route selection/history/validation/stages/splits; each game retains its own pure board engine. server/games/staged-room.js handles start/private views/co-op/race timing/leave. TimedRoute.jsx handles common timer/status UI. Traffic public APIs and existing save shape retained; browser reopened previous Traffic result2:25.59/41moves successfully.

Validation:46-test suite passes, lint/build/diff clean.5new pure Air rule cases plus parameterized real-client race/co-op integration for both games. All12 solutions executed. Ordered future keys, walls/locked exit, reset/replay/corruption, authoritative private boards/timing, false completion, stale match/revision, simultaneous co-op actions, host/rejoin/leave/restart covered. No current failures.

Safari: reference stage1 completed into stage2, timer continuation/reset observed. App solo stage1 via keyboard/button; stage2 recovered after navigation/reload to390px fixture; real swipe moved puck; completed stage2/3,52slides/1:45.04 with results/best. Two clients shared moves/key progression→stage2; Alice left→Bob host and same progress/13slide crew total. Rooms left/extra tab closed/dark hub restored. Screenshot /private/tmp/gameclub-air-mobile.png. Physical touch/reduced-motion runtime/hosted HTTPS flow and exact reference stage3/final presentation not verified. Minor post-QA CSS adds visible pad-button surfaces.

Next: implement Coin Maze using verified reference materials for chaser, movement/death/retry/coin/level/time rules, then build original boards and solo, competitive and cooperative modes. Do not guess continuous vs grid movement/chaser behavior. Full remaining matrix and Doodle/Search manifest remain in scope.
