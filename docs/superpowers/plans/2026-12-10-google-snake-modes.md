# Google Snake Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the 23 current Google Snake modes listed in the approved design, including a composable Blender selector, in the existing solo Snake game.

**Architecture:** Move Snake rules into a dedicated pure shared engine and a mode registry, leaving Minesweeper in its existing module. The engine owns state transitions and deterministic composition; React selects modes and renders mode-specific state without duplicating game rules.

**Tech Stack:** JavaScript ES modules, React 19, Vite, Node's built-in `node:test`, existing CSS and lint/build scripts. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-10-google-snake-modes-design.md`

## Global Constraints

- Preserve the current 20×20 board, 130 ms tick, 1/3/5 fruit count (default 3), keyboard controls, and direction pad.
- Support the 23 entries: Classic, Wall, Portal, Cheese, Borderless, Twin, Winged, Yin Yang, Key, Sokoban, Poison, Dimension, Minesweeper, Statue, Light, Shield, Arrow, Hotdog, Magnet, Gate, Bridge, Peaceful, Blender.
- Exclude removed Multi and mod-only Chess/Candy.
- Keep Minesweeper rules in `shared/solo-rules.mjs`.
- Use injectable randomness for deterministic rule tests; do not add dependencies.
- Clearly identify interpretations for underspecified Statue, Bridge, and Blender interactions; do not claim verified Google parity for them.
- Do not run a Safari check or use CUA. Do not deploy, push, merge, or commit without a separate owner request.
- Preserve unrelated untracked OpenFront files and the CAH draft.

---

## File map

- Create `shared/snake-rules.mjs`: Snake state factory, deterministic game step, shared grid/spawn helpers, selection validation, collision/win resolution.
- Create `shared/snake-modes.mjs`: the 23 mode metadata entries and mode-specific initializers/effects used by the engine.
- Create `server/snake-rules.test.js`: focused rule tests for the full mode set and representative Blender combinations.
- Modify `server/solo-rules.test.js`: retain Minesweeper tests; move its existing Snake regression coverage into the new Snake test file.
- Modify `shared/solo-rules.mjs`: remove Snake-only functions after no longer used, retaining Minesweeper exports.
- Modify `client/src/games/SoloClassics.jsx`: import the new engine, add mode and Blender controls, persist per-mode best scores, and render mode entities.
- Create `client/src/games/snake.css`: scoped presentation for mode selector, mode entities, alternate dimensions, Light visibility, and responsive controls.
- Modify `RESUME.md` and `IMPLEMENTATION_PROGRESS.md`: record verified implementation, known fidelity limits, commands, failures, and untested gameplay.

## Public rule interfaces

Use these APIs consistently across tasks:

```js
createSnakeState({
  selection: { kind: 'single', mode: 'classic' },
  foodCount: 3,
  size: 20,
  random: Math.random,
})

snakeStep(state, [dx, dy], Math.random)
```

`selection` is either `{ kind: 'single', mode: '<rule-mode-id>' }` or `{ kind: 'blend', modes: ['<mode-id>', ...] }`. Export `SNAKE_RULE_MODE_IDS` for all gameplay rules except Blender, and `SNAKE_BLEND_MODE_IDS` for the 21 blendable rules (all rule modes except Classic and Blender). A blend contains at least two unique `SNAKE_BLEND_MODE_IDS`; `classic` is the base ruleset, not a Blender modifier. `createSnakeState` normalizes the selected mode IDs and rejects unknown modes or invalid blends with `RangeError`.

State retains `size`, `selection`, `activeModes`, `foodCount`, `body` as `[x,y]` coordinates, one layer id per body segment, typed foods with stable IDs and positions, mode entities, mode-specific values, current direction, tick, score, pending growth, `over`, and `won`. Mode entities include only the arrays/records needed by selected rules. `snakeStep` returns a new state and does not mutate its input.

## Task 1: Extract and lock down classic Snake rules

**Files:** Create `shared/snake-rules.mjs` and `server/snake-rules.test.js`; modify `client/src/games/SoloClassics.jsx`, `shared/solo-rules.mjs`, and `server/solo-rules.test.js`.

**Interfaces:** `createSnakeState(options)` and `snakeStep(state, direction, random)` are the public interfaces above. Existing UI and tests are the only current `createSnakeState`/`snakeStep` consumers.

- [ ] **Step 1: Add failing classic regression tests.** Port existing Snake tests from `server/solo-rules.test.js` and add immutability coverage. Use a deterministic setup such as:

```js
const makeFruit = (x, y, type = 'apple') => ({
  id: `${type}-${x}-${y}`,
  type,
  position: [x, y],
  layer: 0,
})
const stateFor = (mode, overrides = {}) => ({
  ...createSnakeState({
    selection: { kind: 'single', mode },
    foodCount: 1,
    size: 5,
    random: () => 0,
  }),
  ...overrides,
})
const stateForBlend = (modes, overrides = {}) => ({
  ...createSnakeState({
    selection: { kind: 'blend', modes },
    foodCount: 1,
    size: 5,
    random: () => 0,
  }),
  ...overrides,
})

test('classic creates a three-segment snake and three non-overlapping apples', () => {
  const state = createSnakeState({
    selection: { kind: 'single', mode: 'classic' },
    foodCount: 3,
    size: 20,
    random: () => 0,
  })
  assert.equal(state.body.length, 3)
  assert.equal(state.foodCount, 3)
  assert.equal(state.foods.length, 3)
  for (const food of state.foods) assert.ok(!state.body.some(([x, y]) => x === food.position[0] && y === food.position[1]))
})
```

Keep the existing assertions for fruit removal/refill, +1 score and segment, wall/body collision, moving into a vacating tail, and full-board win.

- [ ] **Step 2: Run the new test before implementation.** Run `node --test server/snake-rules.test.js`. Expected: failure because `shared/snake-rules.mjs` does not exist.
- [ ] **Step 3: Implement the classic state factory and pure step.** Create the module with the public signatures, free-cell sampling that excludes body/other fruit, normal growth/scoring, collision checks, tail-vacating behavior, and full-board victory. Define internal `sameCell(a, b)` and `isFatalMove(state, direction)` helpers for shared object/collision logic. Store blocking entities as records with `position: [x,y]` and `layer`; store body coordinates as arrays with a parallel `bodyLayers` array. Move Snake call sites to this module; remove only Snake-specific helpers from `solo-rules.mjs` after all imports migrate. Leave Minesweeper code and tests intact.
- [ ] **Step 4: Run focused regressions.** Run `node --test server/snake-rules.test.js server/solo-rules.test.js`. Expected: all classic Snake and Minesweeper tests pass, with no shared state mutation.

## Task 2: Add the mode registry and selection validation

**Files:** Modify `shared/snake-modes.mjs` and `shared/snake-rules.mjs`; test in `server/snake-rules.test.js`.

**Interfaces:** Export `SNAKE_MODE_IDS`, `SNAKE_RULE_MODE_IDS`, `SNAKE_BLEND_MODE_IDS`, and `SNAKE_MODE_META` from `snake-modes.mjs`; export `normalizeSnakeSelection(selection)` from `snake-rules.mjs`.

- [ ] **Step 1: Add failing registry and validation tests.** Assert the exact approved list, a single selection resolving to one active mode, blend IDs deduplicated and sorted, and `RangeError` for an unknown ID or a blend with fewer than two modifiers.

```js
test('registry exposes the 23 approved modes and exactly 21 blendable rules', () => {
  assert.deepEqual(SNAKE_MODE_IDS, [
    'classic', 'wall', 'portal', 'cheese', 'borderless', 'twin', 'winged',
    'yin-yang', 'key', 'sokoban', 'poison', 'dimension', 'minesweeper',
    'statue', 'light', 'shield', 'arrow', 'hotdog', 'magnet', 'gate',
    'bridge', 'peaceful', 'blender',
  ])
  assert.equal(SNAKE_BLEND_MODE_IDS.length, 21)
  assert.deepEqual(
    normalizeSnakeSelection({ kind: 'blend', modes: ['wall', 'poison', 'wall'] }).modes,
    ['poison', 'wall'],
  )
  assert.throws(() => normalizeSnakeSelection({ kind: 'blend', modes: ['wall'] }), RangeError)
})
```

- [ ] **Step 2: Run `node --test server/snake-rules.test.js` and confirm the registry/selection tests fail.**
- [ ] **Step 3: Implement metadata and normalization.** Add readable labels/descriptions for all 23 UI entries; define `SNAKE_RULE_MODE_IDS` as the 22 gameplay rules excluding Blender, and `SNAKE_BLEND_MODE_IDS` as the 21 blendable rules excluding Classic and Blender. Make `blender` the meta selector and prohibit it inside `selection.modes`; reject Classic inside a blend; allow Peaceful as a blend modifier. Sort unique blend IDs so best-score keys and game setup are stable.
- [ ] **Step 4: Run the focused test file and verify every mode ID and validation case passes.**

## Task 3: Implement board transforms and safety modes

**Files:** Modify `shared/snake-modes.mjs`, `shared/snake-rules.mjs`, and `server/snake-rules.test.js`.

**Modes:** Borderless, Peaceful, Portal, Gate, Bridge.

- [ ] **Step 1: Add failing tests** for edge wrap in Borderless, no fatal collision and edge wrap in Peaceful, paired Portal fruit transport/replacement, Gate line traversal, and Bridge-cell traversal to its opposite exit. Keep deterministic placement through the injected RNG.

```js
test('Borderless wraps and Peaceful survives a body collision', () => {
  const borderless = stateFor('borderless', {
    body: [[4, 2], [3, 2]],
    bodyLayers: [0, 0],
    foods: [makeFruit(0, 0)],
  })
  assert.deepEqual(snakeStep(borderless, [1, 0]).body[0], [0, 2])

  const peaceful = stateFor('peaceful', {
    body: [[2, 2], [2, 1], [1, 1], [1, 2]],
    bodyLayers: [0, 0, 0, 0],
    foods: [makeFruit(4, 4)],
  })
  assert.equal(snakeStep(peaceful, [0, -1]).over, false)
})
```

Add these deterministic Portal count and traversal assertions in the same test file:

```js
test('Portal creates two fruit for each configured fruit slot', () => {
  const portal = createSnakeState({
    selection: { kind: 'single', mode: 'portal' },
    foodCount: 3,
    size: 20,
    random: () => 0.5,
  })
  assert.equal(portal.foods.length, 6)
  const pairIds = new Set(portal.foods.map((fruit) => fruit.pairId))
  assert.equal(pairIds.size, 3)
  for (const pairId of pairIds)
    assert.equal(portal.foods.filter((fruit) => fruit.pairId === pairId).length, 2)
})

test('Portal, Gate, and Bridge transform the entered cell once', () => {
  const portal = stateFor('portal', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [
      { ...makeFruit(2, 1), pairId: 'pair-1' },
      { ...makeFruit(4, 4), pairId: 'pair-1' },
    ],
  })
  const afterPortal = snakeStep(portal, [1, 0], () => 0)
  assert.equal(afterPortal.score, 1)
  assert.deepEqual(afterPortal.body[0], [4, 4])
  assert.ok(!afterPortal.foods.some((fruit) => fruit.pairId === 'pair-1'))

  const gate = stateFor('gate', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [makeFruit(0, 0)],
    entities: { ...stateFor('gate').entities, gates: [{ entry: [2, 1], exit: [4, 1] }] },
  })
  assert.deepEqual(snakeStep(gate, [1, 0]).body[0], [4, 1])

  const bridge = stateFor('bridge', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [makeFruit(0, 0)],
    entities: { ...stateFor('bridge').entities, bridges: [{ entry: [2, 1], exit: [4, 1] }] },
  })
  assert.deepEqual(snakeStep(bridge, [1, 0]).body[0], [4, 1])
})
```

- [ ] **Step 2: Run the focused file and confirm each behavior fails before implementation.**
- [ ] **Step 3: Implement transforms in the common move pipeline.** Apply edge mapping before collision checks. In Portal, make each configured fruit slot a pair, score/grow on entry, exit at its partner, and replace the pair. In Gate and Bridge, represent crossings as explicit board transforms; spawn only on legal unoccupied cells, with Gate and Bridge obstacles scheduled on alternating fruit counts. Peaceful suppresses fatal outcomes while retaining mode transforms. Return collision-free game-over only for completion, not collision.

```js
function mapEdge([x, y], size, wraps) {
  if (!wraps) return [x, y]
  return [((x % size) + size) % size, ((y % size) + size) % size]
}
```

- [ ] **Step 4: Re-run focused tests** and verify Classic still has fatal edge/body collisions while Borderless wraps and Peaceful survives fatal contacts.

## Task 4: Implement wall and body-shape modes

**Files:** Modify `shared/snake-modes.mjs`, `shared/snake-rules.mjs`, and `server/snake-rules.test.js`.

**Modes:** Wall, Cheese, Twin, Yin Yang, Hotdog.

- [ ] **Step 1: Add failing tests.** Cover the first Wall spawn and alternating schedule, spawn exclusion radius/occupied cells, Cheese alternating passable segments and two growth units per normal fruit, Twin head/tail reversal with its one-step input buffer, Yin Yang mirrored movement and collision, and Hotdog's adjacent-turn wall restriction.

```js
test('Wall appears after the first fruit and Cheese grows by two cells', () => {
  const wall = stateFor('wall', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [makeFruit(2, 1)], score: 0,
  })
  const afterWallFruit = snakeStep(wall, [1, 0], () => 0)
  assert.equal(afterWallFruit.score, 1)
  assert.equal(afterWallFruit.entities.walls.length, 1)

  const cheese = stateFor('cheese', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [makeFruit(2, 1)],
  })
  assert.equal(snakeStep(cheese, [1, 0]).body.length, 4)
})
```

Add direct state assertions for Twin reversal, Yin Yang's mirrored snake, and Hotdog's blocked immediate turn.

- [ ] **Step 2: Run the focused file and confirm the new mode tests fail.**
- [ ] **Step 3: Implement each state transition.** Store Cheese solidity per segment and use the documented growth counter; reverse Twin's body traversal on fruit consumption and honor the one-tile steering buffer; move Yin Yang's mirrored body from the same tick event and include it in collision/food resolution; add Wall obstacles on the first and every other fruit thereafter; have Hotdog place blocking cells that prevent consecutive immediate turns. All random placements use the injected RNG and reject occupied/unsafe cells.

```js
function advanceBody(body, head, pendingGrowth) {
  return pendingGrowth > 0 ? [head, ...body] : [head, ...body.slice(0, -1)]
}
```

- [ ] **Step 4: Run focused tests** for each individual mode, then run existing classic tests to catch collision/growth regressions.

## Task 5: Implement moving and poison fruit

**Files:** Modify `shared/snake-modes.mjs`, `shared/snake-rules.mjs`, and `server/snake-rules.test.js`.

**Modes:** Winged, Magnet, Poison.

- [ ] **Step 1: Add failing tests.** Verify Winged fruit advances and bounces off an edge/body/object without overlapping blockers; Magnet fruit advances toward the head when an unobstructed cell exists and stops at blockers; Poison keeps scoring fruit and non-scoring poison fruit, then chooses a safe steering direction for `Math.max(8, Math.floor(length * 2 / 3))` ticks after poison is eaten.

```js
test('Poison scores no points and sets duration from snake length', () => {
  const poison = stateFor('poison', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [makeFruit(2, 1, 'poison')], score: 3,
  })
  const next = snakeStep(poison, [1, 0], () => 0)
  assert.equal(next.score, 3)
  assert.equal(next.modeState.poisonTicks, 8)
})
```

Add explicit Winged and Magnet movement assertions:

```js
test('Winged fruit bounces from an edge and blocker while Magnet fruit approaches the head', () => {
  const winged = stateFor('winged', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [{ ...makeFruit(4, 2), velocity: [1, 0] }],
  })
  assert.deepEqual(snakeStep(winged, [0, 1]).foods[0].position, [3, 2])

  const blockedWinged = stateFor('winged', {
    body: [[0, 0], [0, 1]], bodyLayers: [0, 0],
    foods: [{ ...makeFruit(2, 2), velocity: [1, 0] }],
    entities: {
      ...stateFor('winged').entities,
      walls: [{ position: [3, 2], layer: 0 }],
    },
  })
  const bounced = snakeStep(blockedWinged, [0, 1], () => 0)
  assert.deepEqual(bounced.foods[0].position, [1, 2])
  assert.deepEqual(bounced.foods[0].velocity, [-1, 0])

  const magnet = stateFor('magnet', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [makeFruit(4, 1)],
  })
  assert.deepEqual(snakeStep(magnet, [0, 1]).foods[0].position, [3, 1])
})
```

- [ ] **Step 2: Run the focused file and confirm these tests fail.**
- [ ] **Step 3: Implement entity movement and poison control.** Advance moving fruit once per game tick, bounce Winged fruit away from blocked next cells, move Magnet fruit one legal cell closer on a deterministic tie-break, and use injected randomness among safe poison directions. Keep poison from increasing score/growth and do not steer into fatal cells when any safe direction exists.

```js
function safeDirections(state, directions) {
  return directions.filter((direction) => !isFatalMove(state, direction))
}
```

- [ ] **Step 4: Re-run focused tests** for both unobstructed and blocked movement, poison duration boundaries, and no-safe-direction behavior.

## Task 6: Implement keys, crates, shields, and arrows

**Files:** Modify `shared/snake-modes.mjs`, `shared/snake-rules.mjs`, and `server/snake-rules.test.js`.

**Modes:** Key, Sokoban, Shield, Arrow.

- [ ] **Step 1: Add failing tests.** Test that collecting a Key unlocks its matching blocked food cell; a Sokoban push moves one crate into a free cell and onto a target releases its fruit; stepping on a Shield removes one shield while the protected fruit remains until unshielded; and Arrow revisits force its recorded turn while entering against it is fatal.

```js
test('Sokoban pushes a crate onto its target and releases the stored fruit', () => {
  const sokoban = stateFor('sokoban', {
    body: [[1, 2], [0, 2]], bodyLayers: [0, 0],
    entities: {
      ...stateFor('sokoban').entities,
      crates: [{ id: 'crate-1', position: [2, 2], fruit: makeFruit(2, 2) }],
      targets: [[3, 2]],
    },
  })
  const next = snakeStep(sokoban, [1, 0], () => 0)
  assert.deepEqual(next.entities.crates, [])
  assert.ok(next.foods.some((fruit) => fruit.position[0] === 3 && fruit.position[1] === 2))
})
```

Add direct assertions for Key unlocking, Shield depletion, and Arrow replay/invalid-direction collision.

- [ ] **Step 2: Run the focused file and confirm these tests fail.**
- [ ] **Step 3: Implement the four object systems.** Keep keys/locks and crates/targets as typed entities. Reject crate pushes into walls, body, or another crate. Decrement shared shield state on contact and expose the food only at zero. Record the turn at each Arrow cell and apply it on revisit, unless fruit clears that arrow. Use per-mode spawn constraints to avoid objects on occupied cells.

```js
function canPushCrate(state, destination) {
  return !state.entities.walls.some((wall) => sameCell(wall.position, destination)) &&
    !state.entities.crates.some((crate) => sameCell(crate.position, destination)) &&
    !state.body.some((cell) => sameCell(cell, destination))
}
```

- [ ] **Step 4: Re-run focused tests** including blocked crate pushes, shared shield removal, and both forced and fatal Arrow entry.

## Task 7: Implement alternate dimensions, mines, and statues

**Files:** Modify `shared/snake-modes.mjs`, `shared/snake-rules.mjs`, and `server/snake-rules.test.js`.

**Modes:** Dimension, Minesweeper, Statue.

- [ ] **Step 1: Add failing tests.** Verify Dimension food switches active layer and only same-layer blockers collide; Minesweeper center contact is immediately fatal and entering the danger radius starts a four-tick countdown; eating in Statue creates solid cells from body segments and a statue with one remaining durability breaks on the next fruit.

```js
test('Dimension ignores an obstacle in the inactive layer', () => {
  const dimension = stateFor('dimension', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0], activeDimension: 0,
    foods: [makeFruit(2, 1)],
    entities: { ...stateFor('dimension').entities, walls: [{ position: [2, 1], layer: 1 }] },
  })
  assert.equal(snakeStep(dimension, [1, 0]).over, false)
})
```

Add assertions for a mine warning reaching tick four, immediate mine-center death, and a cracked Statue breaking on fruit consumption.

- [ ] **Step 2: Run the focused file and confirm these tests fail.**
- [ ] **Step 3: Implement layer-aware collision and hazard state.** Track layer per body segment/entity; toggle the active dimension on the appropriate food and keep inactive objects non-colliding. Track each mine's remaining trigger ticks and resolve the center hit before ordinary pickup. Create Statue obstacles from the snake body (excluding the head), with deterministic seeded durability of at least two and a visible cracked state at one; document this as an approximation of the wiki’s unspecified degradation rule.

```js
function isBlockingEntity(state, entity) {
  return !state.activeModes.includes('dimension') || entity.layer === state.activeDimension
}
```

- [ ] **Step 4: Re-run focused tests** for active/inactive layer collisions, the exact mine countdown boundary, and statue durability transitions.

## Task 8: Implement Light rendering and mode controls

**Files:** Modify `client/src/games/SoloClassics.jsx`; create `client/src/games/snake.css`; modify `shared/snake-modes.mjs` and `server/snake-rules.test.js` for the pure visibility helper.

**Modes and UI:** Light, all individual mode selectors, Blender selection, entity rendering, mode help, and per-configuration best scores.

- [ ] **Step 1: Add failing visibility tests.** Export `isSnakeCellVisible(state, position, layer = 0)`; assert cells inside the Light radius are visible, cells outside it are hidden, and all cells are visible when Light is inactive. Assert eating expands the visibility radius and it decays toward the base radius on subsequent ticks.

```js
test('Light visibility is limited to the head radius and is disabled outside Light mode', () => {
  const lit = stateFor('light', {
    body: [[2, 2], [1, 2]], bodyLayers: [0, 0],
    modeState: { lightRadius: 1 },
  })
  assert.equal(isSnakeCellVisible(lit, [3, 2]), true)
  assert.equal(isSnakeCellVisible(lit, [4, 2]), false)
  assert.equal(isSnakeCellVisible(stateFor('classic'), [4, 4]), true)
})
```

- [ ] **Step 2: Run the focused file and confirm visibility tests fail.**
- [ ] **Step 3: Implement Light state and pure visibility.** Keep visibility out of collision/spawn calculations. Render an overlay or per-cell visibility class that masks cells outside the calculated radius and let fruit have a short spawn glow.

```js
export function isSnakeCellVisible(state, [x, y], layer = 0) {
  if (!state.activeModes.includes('light')) return true
  const [headX, headY] = state.body[0]
  return layer === state.activeDimension &&
    Math.hypot(x - headX, y - headY) <= state.modeState.lightRadius
}
```
- [ ] **Step 4: Add the single-mode selector and Blender checklist.** Populate from `SNAKE_MODE_META`; allow one selected mode or at least two distinct Blender modifiers; start a new game on a valid configuration change; retain 1/3/5 fruit count and existing controls.
- [ ] **Step 5: Render typed foods, walls, portals, Gate/Bridge cells, keys/locks, crates/targets, mines/radii, shields, arrows, statues, dimensions, and the Yin Yang snake.** Add scoped styles in `snake.css`; use accessible labels for the selector, mode instructions, and direction buttons.
- [ ] **Step 6: Keep best scores by normalized mode/configuration.** Read the existing `snake-best` key for Classic, continue writing the Classic best there, and use a key such as `snake-best:blend:wall+poison` for sorted Blender selections. Confirm reset/config changes do not reuse the prior mode's active game state.
- [ ] **Step 7: Run `npm run lint` and `npm run build`.** Expected: no lint errors and a successful Vite build; do not add a UI-testing dependency.

## Task 9: Verify Blender composition and close out project notes

**Files:** Modify `server/snake-rules.test.js`, `RESUME.md`, and `IMPLEMENTATION_PROGRESS.md`.

- [ ] **Step 1: Add failing Blender interaction tests.** Cover Peaceful plus Minesweeper (no fatal outcome), Borderless plus Wall (edge wraps but Wall still blocks), Portal plus Gate (each transform runs once in the defined order), Cheese plus self-contact, and Dimension plus layer-specific hazards. Add a seeded smoke test for every pair in `SNAKE_BLEND_MODE_IDS` without throwing or mutating the source state.

```js
test('Blender wraps before resolving a Wall collision and preserves its source state', () => {
  const initial = stateForBlend(['borderless', 'wall'], {
    body: [[4, 2], [3, 2]], bodyLayers: [0, 0],
    foods: [makeFruit(0, 0)],
    entities: { walls: [{ position: [0, 2], layer: 0 }] },
  })
  const before = JSON.stringify(initial)
  const next = snakeStep(initial, [1, 0], () => 0)
  assert.deepEqual(next.body[0], [0, 2])
  assert.equal(next.over, true)
  assert.equal(JSON.stringify(initial), before)
})
```
- [ ] **Step 2: Run `node --test server/snake-rules.test.js` and confirm the new composition checks fail before final integration.**
- [ ] **Step 3: Implement the smallest deterministic interaction fixes** in the shared engine/registry; keep collision precedence and active-mode ordering consistent with the design.
- [ ] **Step 4: Run `node --test server/snake-rules.test.js server/solo-rules.test.js`, then `npm test`, `npm run lint`, and `npm run build`.** Expected: focused and full Node suites pass, lint passes, build succeeds. Report any pre-existing or unavoidable failures without changing unrelated code.
- [ ] **Step 5: Update `RESUME.md` and the Google Snake row in `IMPLEMENTATION_PROGRESS.md`.** Record exact implemented modes, any approximation (especially Statue/Bridge/Blender interactions), passing commands, failures, untested gameplay, and remaining work. Keep the matrix honest that a successful build does not prove live gameplay.
