# Google Snake modes — design

**Date:** 2026-12-10
**Status:** Approved by owner on 2026-12-10; implementation plan saved.
**Implementation status:** Completed; see `IMPLEMENTATION_PROGRESS.md` for implementation details and verification.

## Goal

Extend the existing solo Snake game from its classic fruit loop to support every current mode listed by the Google Snake Game Wiki, including Blender combinations. Keep the current control and fruit-count choices, preserve classic gameplay, and implement the modes as real rule changes rather than labels or cosmetic-only toggles.

## Research and scope

The community-maintained Fandom [Game Modes](https://google-snake.fandom.com/wiki/Game_Modes) page lists 23 current entries. It separately marks Multi as removed/replaced and Chess and Candy as mod modes. The separate [Google Snake](https://google-snake.fandom.com/wiki/Google_Snake) page also reports 23 game modes. The 23-entry scope is:

1. Classic
2. Wall
3. Portal
4. Cheese
5. Borderless
6. Twin
7. Winged
8. Yin Yang
9. Key
10. Sokoban
11. Poison
12. Dimension
13. Minesweeper
14. Statue
15. Light
16. Shield
17. Arrow
18. Hotdog
19. Magnet
20. Gate
21. Bridge
22. Peaceful
23. Blender

Exclude removed Multi and mod-only Chess/Candy. Blender is a meta-mode that composes multiple rule modes; it is not itself a gameplay modifier. The user approved this scope.

The user-provided [NeuraPulse mode guide](https://neuraplus-ai.github.io/blog/google-snake-game-tricks.html) lists 17 modes and explicitly says Google does not publish an official list. It omits Shield, Arrow, Hotdog, Magnet, Gate, and Bridge. The Fandom pages provide more detailed, mode-specific descriptions, but they are community-maintained rather than an authoritative Google specification. This implementation must not claim exact Google parity for undocumented or ambiguous behavior.

Key reviewed descriptions include:

- [Classic](https://google-snake.fandom.com/wiki/Classic_Mode): one fruit at a time, replace it on a free cell, grow and score on collection.
- [Wall](https://google-snake.fandom.com/wiki/Wall_Mode): 1×1 walls spawn on alternating fruit counts, beginning with the first; walls block and are fatal.
- [Portal](https://google-snake.fandom.com/wiki/Portal_Mode): paired fruit; eating one transports the head to the other, and a new pair appears. The documented spawn radius is taxicab distance three.
- [Cheese](https://google-snake.fandom.com/wiki/Cheese_Mode): alternating body segments are passable; each fruit adds two growth units.
- [Borderless](https://google-snake.fandom.com/wiki/Borderless_Mode): board edges wrap; ordinary self-collision remains fatal.
- [Twin](https://google-snake.fandom.com/wiki/Twin_Mode): eating swaps the head and tail ends, reverses travel orientation, and gives a one-tile reaction buffer.
- [Winged](https://google-snake.fandom.com/wiki/Winged_Mode): fruit moves and bounces against the board, snake, and other objects.
- [Yin Yang](https://google-snake.fandom.com/wiki/Yin_Yang_Mode): a mirrored second snake moves alongside the player snake and can also collect fruit; collisions can end the run.
- [Key](https://google-snake.fandom.com/wiki/Key_Mode): collect keys to unlock food; locked cells block movement.
- [Sokoban](https://google-snake.fandom.com/wiki/Sokoban_Mode): push crates onto target/key cells to uncover or release fruit; crates block movement.
- [Poison](https://google-snake.fandom.com/wiki/Poison_Mode): normal and gray fruit coexist; gray fruit does not score and temporarily takes over steering. The wiki documents the duration as `max(8, floor(length * 2 / 3))` movement ticks.
- [Dimension](https://google-snake.fandom.com/wiki/Dimension_Mode): fruit exists in two layers; eating switches the active dimension and changes which snake segments and objects are active/visible.
- [Minesweeper](https://google-snake.fandom.com/wiki/Minesweeper_Mode): mines have danger radii; entering a radius starts a four-tick warning, while entering the mine center is immediately fatal.
- [Statue](https://google-snake.fandom.com/wiki/Statue_Mode): eating turns the body (except the head) into solid statue cells. The page says statue cracking depends on board size, snake length, and randomness, and is not fully understood.
- [Light](https://google-snake.fandom.com/wiki/Light_Mode): visibility is masked outside a radius around the head; eating temporarily expands the light and then it shrinks.
- [Shield](https://google-snake.fandom.com/wiki/Shield_Mode): fruit may be surrounded by one to three breakable shields; adjacent fruit can share a shield.
- [Arrow](https://google-snake.fandom.com/wiki/Arrow_Mode): revisiting marked cells forces the same turn previously made there; fruit can clear an arrow, and entering against an arrow can be fatal.
- [Hotdog](https://google-snake.fandom.com/wiki/Hotdog_Mode): added walls constrain immediate consecutive turns.
- [Magnet](https://google-snake.fandom.com/wiki/Magnet_Mode): fruit moves toward the head until blocked by the snake or another object.
- [Gate](https://google-snake.fandom.com/wiki/Gate_Mode): alternating fruit counts add a gate line; crossing shifts the snake to the other side.
- [Bridge](https://google-snake.fandom.com/wiki/Bridge_Mode): alternating fruit counts add a dotted tile; crossing exits on its opposite side.
- [Peaceful](https://google-snake.fandom.com/wiki/Peaceful_Mode): the snake cannot die and wraps across edges; the game ends when the board is completed.
- [Blender](https://google-snake.fandom.com/wiki/Blender_Mode): combine two or more modes. The wiki describes interactions among selected modifiers but does not specify every possible combination.

## Current implementation context

`client/src/games/SoloClassics.jsx` hosts Snake and Minesweeper. Snake currently uses the classic single-step path from `shared/solo-rules.mjs`, starts on a 20×20 grid with a three-segment body, runs at a 130 ms interval, and supports 1/3/5 apples with a default of 3. The fruit behavior was recently updated to remove eaten apples, grow and score, and refill free cells. `server/solo-rules.test.js` contains the focused Snake/Minesweeper tests. The tracked working tree was clean when this design began; pre-existing untracked OpenFront files and the CAH draft must remain untouched.

## Proposed architecture

Use a composable pure rules engine, not a monolithic set of mode branches or separate duplicated games.

- Add a dedicated `shared/snake-rules.mjs` for Snake state creation, the common movement/step pipeline, grid and spawning helpers, and engine exports. Keep Minesweeper rules in `shared/solo-rules.mjs`.
- Add a mode registry/module, `shared/snake-modes.mjs`, containing metadata and mode-specific initialization/step hooks. Mode rules contribute state and behavior to the shared engine rather than reimplementing movement.
- Update `client/src/games/SoloClassics.jsx` to use the Snake engine and render its state. Keep current play/pause behavior, arrow/WASD controls, direction pad, 20×20 board, 130 ms tick, and selectable 1/3/5 fruit count (default 3).
- Represent common board state once: body/head direction, ordinary and special fruit, obstacles, and mode-specific entities. Keep mode-only values in explicit state fields (for example poison ticks, active dimension, mines, portals, gates, crates, and a mirrored snake) rather than embedding rules in React state/render code.
- Keep randomness injectable so tests can seed placements and verify mode transitions deterministically.

The shared step pipeline will resolve a move in a stable order: advance moving entities and timers; resolve player/forced steering; compute the head move and board transforms (wrap, portal, gate, bridge); update body/growth; resolve collisions and hazards with Peaceful safety rules; process fruit, keys, crates, arrows, and shields; apply post-consumption mode changes and spawn eligible replacement objects; then determine win/loss. The exact ordering will be encoded in tests. Visual-only effects such as Light masking must not change collision or scoring rules.

## Mode selection and rendering

- A single-mode selector will expose Classic, Peaceful, and each individual rule mode.
- Choosing Blender will expose checkboxes for composing two or more modes, including Peaceful. A changed mode configuration starts a fresh round.
- Show concise rules/help for the active selection and render the associated board entities: obstacles, gates/bridges/portals, shields, mines, crates/targets, arrows, alternate-layer segments, and the second snake. Light affects visibility only.
- Keep the existing fruit-count selector and direction-pad controls.
- Store high scores separately by mode/configuration. Preserve the existing Classic best-score value rather than discarding it.

## Fidelity boundary and interaction policy

Implement the described individual-mode mechanics as closely as the available references allow. Use a consistent deterministic rule order for Blender, and test each mode on its own plus selected combinations that exercise overlapping systems. Peaceful suppresses fatal collision outcomes; other selected modifiers still run unless a documented interaction requires otherwise.

Some source descriptions are incomplete. In particular, Statue’s exact degradation timing is expressly uncertain; Bridge’s page does not specify all crossing edge cases; and many Blender combinations lack a documented interaction contract. Implement coherent, seeded behavior for these cases, describe it as this project’s interpretation in the in-game help/progress record, and do not claim those details are a verified reproduction of Google’s implementation.

## Testing and validation

- Add focused tests in `server/snake-rules.test.js` for state initialization, classic regressions, fruit scoring/growth/refill, each individual mode’s signature behavior, collision and win conditions, injected-random placement, and mode changes.
- Add targeted Blender tests for representative interactions, including Peaceful with a hazard, Borderless with body collision, Portal/Gate/Bridge transformations, Cheese with growth/collision, and dimension-specific entities. Include a deterministic smoke matrix for supported mode pairs so composition errors are caught without claiming exhaustive gameplay equivalence.
- Run the focused Node tests, `npm test`, `npm run lint`, and `npm run build`; record failures and untested gameplay in `RESUME.md` and `IMPLEMENTATION_PROGRESS.md`.
- Do not perform a Safari check or use CUA; the owner explicitly removed the Safari check and forbids CUA. No deployment, push, merge, or commit is part of this request.

## Out of scope

Google board-size and speed presets, cosmetic menus, sound toggle, game-over/restart shortcuts, additional input methods, multiplayer modes, Google Search/Doodle discovery, and exact unreleased/private Google implementation details are not included in this Snake mode change.
