import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSnakeState, normalizeSnakeSelection, snakeBestScoreKey, snakeStep, stepSnakeInput } from '../shared/snake-rules.mjs'
import { isSnakeCellVisible, SNAKE_MODE_IDS, SNAKE_RULE_MODE_IDS, SNAKE_BLEND_MODE_IDS, SNAKE_MODE_META } from '../shared/snake-modes.mjs'

test('registry exposes exactly the approved modes and readable metadata', () => {
  const ids = ['classic', 'wall', 'portal', 'cheese', 'borderless', 'twin', 'winged', 'yin-yang', 'key', 'sokoban', 'poison', 'dimension', 'minesweeper', 'statue', 'light', 'shield', 'arrow', 'hotdog', 'magnet', 'gate', 'bridge', 'peaceful', 'blender']
  assert.deepEqual(SNAKE_MODE_IDS, ids)
  assert.deepEqual(SNAKE_RULE_MODE_IDS, ids.slice(0, -1))
  assert.deepEqual(SNAKE_BLEND_MODE_IDS, ids.slice(1, -1))
  for (const id of ids) {
    assert.ok(SNAKE_MODE_META[id]?.label)
    assert.ok(SNAKE_MODE_META[id]?.description)
  }
  assert.match(SNAKE_MODE_META.gate.description, /line/i)
  assert.match(SNAKE_MODE_META.bridge.description, /tile/i)
})

test('single selections resolve to one active rule', () => {
  for (const mode of SNAKE_RULE_MODE_IDS) {
    const selection = { kind: 'single', mode }
    assert.deepEqual(normalizeSnakeSelection(selection), selection)
    const state = createSnakeState({ selection, random: () => 0 })
    assert.deepEqual(state.selection, selection)
    assert.deepEqual(state.activeModes, [mode])
  }
  assert.deepEqual(createSnakeState({ random: () => 0 }).activeModes, ['classic'])
})

test('blend selections are deduplicated and sorted, including peaceful', () => {
  const selection = { kind: 'blend', modes: ['wall', 'peaceful', 'poison', 'wall'] }
  const expected = { kind: 'blend', modes: ['peaceful', 'poison', 'wall'] }
  assert.deepEqual(normalizeSnakeSelection(selection), expected)
  const state = createSnakeState({ selection, random: () => 0 })
  assert.deepEqual(state.selection, expected)
  assert.deepEqual(state.activeModes, expected.modes)
  assert.deepEqual(selection.modes, ['wall', 'peaceful', 'poison', 'wall'])
})

test('invalid selections and blends throw RangeError', () => {
  for (const selection of [null, {}, { kind: 'other' }, { kind: 'single', mode: 'unknown' }, { kind: 'single', mode: 'blender' }, { kind: 'blend' }, { kind: 'blend', modes: 'wall' }, { kind: 'blend', modes: [] }, { kind: 'blend', modes: ['wall', 'wall'] }, { kind: 'blend', modes: ['wall', 'unknown'] }, { kind: 'blend', modes: ['wall', 'classic'] }, { kind: 'blend', modes: ['wall', 'blender'] }]) {
    assert.throws(() => normalizeSnakeSelection(selection), RangeError)
    assert.throws(() => createSnakeState({ selection }), RangeError)
  }
})

for (const [name, validate] of [
  ['normalizeSnakeSelection', (selection) => normalizeSnakeSelection(selection)],
  ['createSnakeState', (selection) => createSnakeState({ selection })],
]) {
  test(`${name} rejects a sparse blend`, () => {
    const modes = ['wall']
    modes.length = 2
    modes.push('poison')
    assert.throws(() => validate({ kind: 'blend', modes }), RangeError)
  })
}

const fruit = (x, y) => ({ id: `apple-${x}-${y}`, type: 'apple', position: [x, y], layer: 0 })
const seededRandom = (initialSeed) => {
  let seed = initialSeed
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}
const stateFor = (overrides = {}) => ({
  ...createSnakeState({ selection: { kind: 'single', mode: 'classic' }, foodCount: 1, size: 4, random: () => 0 }),
  ...overrides,
})

test('classic starts with three distinct apples outside its body', () => {
  const state = createSnakeState({ selection: { kind: 'single', mode: 'classic' }, foodCount: 3, size: 20, random: () => 0 })
  assert.equal(state.body.length, 3)
  assert.deepEqual(state.body, [[9, 10], [8, 10], [7, 10]])
  assert.equal(state.foodCount, 3)
  assert.deepEqual(state.foods.map((f) => f.position), [[0, 0], [1, 0], [2, 0]])
  assert.equal(new Set(state.foods.map((f) => f.id)).size, 3)
  assert.ok(state.foods.every((f) => f.type === 'apple' && f.layer === 0 && !state.body.some((p) => p[0] === f.position[0] && p[1] === f.position[1])))
  assert.equal(createSnakeState({ foodCount: 5, random: () => 0 }).foods.length, 5)
})

for (const size of [4, 5]) {
  test(`classic factory starts with three distinct in-bounds segments on a ${size}×${size} board`, () => {
    const { body } = createSnakeState({ size, random: () => 0 })
    assert.equal(body.length, 3)
    assert.equal(new Set(body.map((cell) => cell.join(','))).size, 3)
    for (const [x, y] of body) assert.ok(x >= 0 && x < size && y >= 0 && y < size, `segment ${x},${y} is outside ${size}×${size}`)
  })
}

test('eating grows and scores, retains other fruit and refills a free cell without mutating input', () => {
  const state = stateFor({ body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [fruit(2, 1), fruit(3, 3), fruit(2, 3)], foodCount: 3, score: 4 })
  const before = structuredClone(state)
  const next = snakeStep(state, [1, 0], () => 0)
  assert.deepEqual(state, before)
  assert.deepEqual(next.body, [[2, 1], [1, 1], [0, 1]])
  assert.deepEqual(next.bodyLayers, [0, 0, 0])
  assert.equal(next.score, 5)
  assert.deepEqual(next.foods.map((f) => f.position), [[3, 3], [2, 3], [0, 0]])
  assert.deepEqual(next.foods.slice(0, 2), before.foods.slice(1))
  assert.equal(new Set(next.foods.map((f) => f.id)).size, 3)
  assert.ok(next.foods.every((f) => !next.body.some((p) => p[0] === f.position[0] && p[1] === f.position[1])))
})

test('single apple is replaced immediately', () => {
  const next = snakeStep(stateFor({ body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [fruit(2, 1)] }), [1, 0], () => 0)
  assert.deepEqual(next.foods.map((f) => f.position), [[0, 0]])
  assert.equal(next.score, 1)
  assert.equal(next.body.length, 3)
})

test('wall and body collisions end the game without changing score or fruit', () => {
  for (const [body, direction] of [[[[3, 1], [2, 1]], [1, 0]], [[[1, 1], [1, 2], [2, 2], [2, 1], [3, 1]], [1, 0]]]) {
    const state = stateFor({ body, bodyLayers: body.map(() => 0), foods: [fruit(0, 0)], score: 7 })
    const before = structuredClone(state)
    const next = snakeStep(state, direction)
    assert.deepEqual(state, before)
    assert.equal(next.over, true)
    assert.equal(next.score, 7)
    assert.deepEqual(next.foods, before.foods)
  }
})

test('moving into the vacating tail is legal', () => {
  const next = snakeStep(stateFor({ body: [[1, 1], [1, 2], [0, 2], [0, 1]], bodyLayers: [0, 0, 0, 0], foods: [fruit(3, 3)] }), [-1, 0])
  assert.equal(next.over, false)
  assert.deepEqual(next.body[0], [0, 1])
})

test('filling the final free cell wins even when fruit target exceeds available space', () => {
  const body = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [1, 2], [2, 2], [2, 1]]
  const first = snakeStep(stateFor({ body, bodyLayers: body.map(() => 0), foods: [fruit(0, 1)], foodCount: 5, score: 13 }), [0, 1], () => 0)
  assert.equal(first.over, false)
  assert.deepEqual(first.foods.map((f) => f.position), [[1, 1]])
  const final = snakeStep(first, [1, 0], () => 0)
  assert.equal(final.score, 15)
  assert.equal(final.body.length, 16)
  assert.equal(final.over, true)
  assert.equal(final.won, true)
  assert.deepEqual(final.foods, [])
})

const modeState = (mode, overrides = {}) => ({
  ...createSnakeState({ selection: { kind: 'single', mode }, foodCount: 1, size: 5, random: () => 0 }),
  ...overrides,
})

test('Borderless wraps while retaining body collisions', () => {
  const state = modeState('borderless', { body: [[4, 2], [3, 2]], bodyLayers: [0, 0], foods: [fruit(0, 0)] })
  assert.deepEqual(snakeStep(state, [1, 0]).body[0], [0, 2])
  const collision = modeState('borderless', { body: [[4, 2], [0, 2], [0, 3]], bodyLayers: [0, 0, 0], foods: [fruit(0, 0)] })
  assert.equal(snakeStep(collision, [1, 0]).over, true)
})

test('Peaceful wraps and survives body contact', () => {
  const edge = modeState('peaceful', { body: [[4, 2], [3, 2]], bodyLayers: [0, 0], foods: [fruit(0, 0)] })
  assert.deepEqual(snakeStep(edge, [1, 0]).body[0], [0, 2])
  const body = [[2, 2], [2, 1], [1, 1], [1, 2]]
  const next = snakeStep(modeState('peaceful', { body, bodyLayers: [0, 0, 0, 0], foods: [fruit(4, 4)] }), [0, -1])
  assert.equal(next.over, false)
  assert.deepEqual(next.body[0], [2, 1])
})

for (const [name, state] of [
  ['a Key lock', () => objectState('key', { locks: [{ id: 'lock-1', position: [2, 2], fruit: makeFruit(2, 2) }] }, { activeModes: ['key', 'peaceful'] })],
  ['an impossible Sokoban push', () => objectState('sokoban', {
    crates: [{ id: 'crate-1', position: [2, 2], fruit: makeFruit(2, 2) }], walls: [[3, 2]],
  }, { activeModes: ['sokoban', 'peaceful'] })],
  ['an opposing Arrow', () => objectState('arrow', { arrows: [{ position: [2, 2], direction: [-1, 0] }] }, { activeModes: ['arrow', 'peaceful'] })],
  ['a Hotdog side blocker', () => objectState('hotdog', { hotdogBlockers: [[2, 2]] }, { activeModes: ['hotdog', 'peaceful'] })],
]) {
  test(`Peaceful rejects ${name} contact without ending the run`, () => {
    const initial = state()
    const before = structuredClone(initial)
    const next = stepRight(initial)
    assert.equal(next.over, false)
    assert.equal(next.tick, initial.tick)
    assert.equal(next.score, initial.score)
    assert.deepEqual(next.body, initial.body)
    assert.deepEqual(next.entities, initial.entities)
    assert.deepEqual(initial, before)
  })
}

test('Portal creates two distinct fruit per configured slot', () => {
  const state = createSnakeState({ selection: { kind: 'single', mode: 'portal' }, foodCount: 3, size: 20, random: () => 0.5 })
  assert.equal(state.foods.length, 6)
  const ids = new Set(state.foods.map((f) => f.pairId))
  assert.equal(ids.size, 3)
  for (const id of ids) assert.equal(state.foods.filter((f) => f.pairId === id).length, 2)
  assert.equal(new Set(state.foods.map((f) => f.position.join(','))).size, 6)
})

test('Portal consumes and replaces a pair and transports once', () => {
  const state = modeState('portal', { body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [{ ...fruit(2, 1), pairId: 'pair-1' }, { ...fruit(4, 4), pairId: 'pair-1' }] })
  const before = structuredClone(state)
  const next = snakeStep(state, [1, 0], () => 0)
  assert.deepEqual(state, before)
  assert.deepEqual(next.body[0], [4, 4])
  assert.equal(next.score, 1)
  assert.equal(next.body.length, 3)
  assert.equal(next.foods.length, 2)
  assert.ok(next.foods.every((f) => f.pairId !== 'pair-1'))
  assert.equal(next.foods[0].pairId, next.foods[1].pairId)
})

for (const [mode, key] of [['gate', 'gates'], ['bridge', 'bridges']]) {
  test(`${mode} transforms a crossing once and detects collision at exit`, () => {
    const crossing = mode === 'gate'
      ? { entry: [1, 1], exit: [3, 1], line: { axis: 'x', coordinate: 1.5, lane: 1, position: [1.5, 1], direction: [1, 0] } }
      : { entry: [2, 1], exit: [4, 1] }
    const state = modeState(mode, { body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [fruit(0, 0)], entities: { [key]: [crossing, { entry: [4, 1], exit: [3, 3] }] } })
    assert.deepEqual(snakeStep(state, [1, 0]).body[0], mode === 'gate' ? [3, 1] : [4, 1])
    const blocked = { ...state, body: [[1, 1], [mode === 'gate' ? 3 : 4, 1], [0, 1]], bodyLayers: [0, 0, 0] }
    assert.equal(snakeStep(blocked, [1, 0]).over, true)
  })
  test(`${mode} schedules crossings on alternating fruit counts in free cells`, () => {
    const state = modeState(mode, { body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [fruit(2, 1)] })
    const next = snakeStep(state, [1, 0], () => 0)
    assert.equal(next.entities[key].length, 1)
    if (mode === 'gate') {
      const { entry, exit, line } = next.entities[key][0]
      const direction = [Math.sign(exit[0] - entry[0]), Math.sign(exit[1] - entry[1])]
      const axis = direction[0] ? 'x' : 'y'
      const coordinate = axis === 'x' ? entry[0] + direction[0] / 2 : entry[1] + direction[1] / 2
      const lane = axis === 'x' ? entry[1] : entry[0]
      assert.deepEqual(line, { axis, coordinate, lane,
        position: axis === 'x' ? [coordinate, lane] : [lane, coordinate], direction })
    }
    for (const cell of [next.entities[key][0].entry, next.entities[key][0].exit]) {
      assert.ok(cell.every((n) => n >= 0 && n < next.size))
      assert.ok(!next.body.some((p) => p[0] === cell[0] && p[1] === cell[1]))
      assert.ok(!next.foods.some((f) => f.position[0] === cell[0] && f.position[1] === cell[1]))
    }
    const second = { ...next, body: [[1, 2], [0, 2]], bodyLayers: [0, 0], foods: [fruit(2, 2)] }
    assert.equal(snakeStep(second, [1, 0], () => 0).entities[key].length, 1)
  })
}

test('Gate line transforms a crossing without entering a Bridge endpoint', () => {
  const state = modeState('gate', {
    activeModes: ['gate', 'bridge'], body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [fruit(0, 0)],
    entities: {
      gates: [{ entry: [1, 1], exit: [3, 1], line: { axis: 'x', coordinate: 1.5, lane: 1, position: [1.5, 1], direction: [1, 0] } }],
      bridges: [{ entry: [2, 2], exit: [4, 2] }],
    },
  })
  const next = stepRight(state)
  assert.equal(next.over, false)
  assert.deepEqual(next.body[0], [3, 1])
})

test('Portal final pair leaves an unpaired completion apple and wins only on filling the board', () => {
  const body = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [1, 2], [2, 2], [2, 1]]
  const state = modeState('portal', { size: 4, body, bodyLayers: body.map(() => 0), score: 13, foods: [{ ...fruit(0, 1), pairId: 'last' }, { ...fruit(1, 1), pairId: 'last' }] })
  const afterPair = snakeStep(state, [0, 1], () => 0)
  assert.equal(afterPair.over, false)
  assert.equal(afterPair.won, false)
  assert.equal(afterPair.score, 14)
  assert.deepEqual(afterPair.body[0], [1, 1])
  assert.equal(afterPair.body.length, 15)
  assert.equal(afterPair.foods.length, 1)
  assert.deepEqual(afterPair.foods[0].position, [0, 1])
  assert.equal(afterPair.foods[0].pairId, undefined)
  const final = snakeStep(afterPair, [-1, 0], () => 0)
  assert.deepEqual(final.body[0], [0, 1])
  assert.equal(final.body.length, 16)
  assert.equal(new Set(final.body.map((cell) => cell.join(','))).size, 16)
  assert.equal(final.score, 15)
  assert.equal(final.over, true)
  assert.equal(final.won, true)
  assert.deepEqual(final.foods, [])
})

test('Portal does not create a singleton while other fruit remains', () => {
  const body = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [1, 2]]
  const foods = [{ ...fruit(0, 1), pairId: 'last' }, { ...fruit(1, 1), pairId: 'last' }, { ...fruit(2, 2), pairId: 'other' }, { ...fruit(2, 1), pairId: 'other' }]
  const next = snakeStep(modeState('portal', { size: 4, body, bodyLayers: body.map(() => 0), foodCount: 2, foods }), [0, 1], () => 0)
  assert.equal(next.over, false)
  assert.deepEqual(next.foods, foods.slice(2))
})

for (const [mode, key] of [['gate', 'gates'], ['bridge', 'bridges']]) {
  test(`${mode} wins when body and persistent reserved endpoints cover the board`, () => {
    const body = [[0, 0], [1, 0], [2, 0], [3, 1], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [1, 2], [2, 2], [2, 1], [1, 1]]
    const crossing = { entry: [3, 0], exit: [3, 2] }
    const state = modeState(mode, { size: 4, body, bodyLayers: body.map(() => 0), foods: [fruit(0, 1)], entities: { gates: [], bridges: [], [key]: [crossing] } })
    const next = snakeStep(state, [0, 1], () => 0)
    assert.equal(next.score, 1)
    assert.equal(next.body.length, body.length + 1)
    assert.deepEqual(next.entities[key], [crossing])
    assert.equal(next.won, true)
    assert.equal(next.over, true)
  })

  test(`portal with ${mode} reserves endpoints and wins only after the last open cell`, () => {
    const body = [[0, 0], [1, 0], [2, 0], [3, 1], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [1, 2], [2, 2], [2, 1]]
    const crossing = { entry: [3, 0], exit: [3, 2] }
    const state = {
      ...modeState(mode, { size: 4, body, bodyLayers: body.map(() => 0), foods: [{ ...fruit(0, 1), pairId: 'last' }, { ...fruit(1, 1), pairId: 'last' }], entities: { gates: [], bridges: [], [key]: [crossing] } }),
      activeModes: ['portal', mode], score: 1,
    }
    const afterPair = snakeStep(state, [0, 1], () => 0)
    assert.equal(afterPair.over, false)
    assert.equal(afterPair.won, false)
    assert.equal(afterPair.body.length, body.length + 1)
    assert.deepEqual(afterPair.foods.map((f) => f.position), [[0, 1]])
    assert.equal(afterPair.foods[0].pairId, undefined)
    assert.deepEqual(afterPair.entities[key], [crossing])
    const final = snakeStep(afterPair, [-1, 0], () => 0)
    assert.deepEqual(final.body[0], [0, 1])
    assert.equal(final.body.length, body.length + 2)
    assert.equal(final.score, 3)
    assert.equal(final.won, true)
    assert.equal(final.over, true)
    assert.deepEqual(final.entities[key], [crossing])
    assert.deepEqual(final.foods, [])
  })
}

test('Wall spawns on fruit one and three outside occupied cells and the head radius', () => {
  let state = modeState('wall', { entities: { walls: [[0, 0]], gates: [{ entry: [1, 0], exit: [3, 0] }] }, foodCount: 2 })
  for (const [score, wallCount] of [[1, 2], [2, 2], [3, 3]]) {
    state = snakeStep({ ...state, body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [fruit(2, 1), fruit(4, 0)] }, [1, 0], () => 0)
    assert.equal(state.score, score)
    assert.equal(state.entities.walls.length, wallCount)
    assert.ok(state.entities.walls.every(([x, y]) => Math.abs(x - 2) + Math.abs(y - 1) > 1))
    const occupied = [...state.body, ...state.foods.map(({ position }) => position), [1, 0], [3, 0]]
    assert.equal(new Set([...occupied, ...state.entities.walls].map(String)).size, occupied.length + wallCount)
  }
  assert.equal(snakeStep({ ...state, body: [[0, 1], [1, 1]], bodyLayers: [0, 0] }, [0, -1]).over, true)
})

test('Wall skips an unsafe last vacancy and counts permanent blockers toward victory', () => {
  const body = [[1, 1], [0, 1]], walls = [[0, 0], [2, 0], [0, 2], [1, 2], [2, 2]]
  const next = snakeStep(modeState('wall', { size: 3, body, bodyLayers: [0, 0], entities: { walls }, foods: [fruit(1, 0)] }), [0, -1], () => 0)
  // The only vacancy is (2,1), diagonal from the head, so it can become a wall.
  assert.deepEqual(next.entities.walls, [...walls, [2, 1]])
  assert.equal(next.won, true)
  const unsafe = snakeStep(modeState('wall', { size: 3, body, bodyLayers: [0, 0], entities: { walls: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2]] }, foods: [fruit(2, 1)] }), [1, 0], () => 0)
  assert.equal(unsafe.entities.walls.length, 5)
  assert.deepEqual(unsafe.foods.map(({ position }) => position), [[2, 2]])
})

test('Cheese starts solid then passable, carries solidity, and adds two segments for one apple', () => {
  const start = modeState('cheese')
  assert.deepEqual(start.bodySolid?.slice(1), [true, false])
  const body = [[1, 1], [1, 0], [2, 1], [2, 0]]
  const state = { ...start, body, bodyLayers: [0, 0, 0, 0], bodySolid: [false, true, false, true], foods: [fruit(4, 4)] }
  assert.equal(snakeStep(state, [0, -1]).over, true)
  const next = snakeStep(state, [1, 0])
  assert.equal(next.over, false)
  assert.deepEqual(next.bodySolid.slice(1), state.bodySolid.slice(0, -1))
  const grown = snakeStep({ ...start, body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [fruit(2, 1)] }, [1, 0], () => 0)
  assert.equal(grown.body.length, 4)
  assert.equal(snakeStep(grown, [1, 0], () => 0).body.length, 4)
})

test('Twin swaps traversal and delays a perpendicular input exactly one tick', () => {
  const state = modeState('twin', { body: [[2, 2], [2, 3], [3, 3]], bodyLayers: [0, 0, 0], foods: [fruit(2, 1)] })
  const swapped = snakeStep(state, [0, -1], () => 0)
  assert.deepEqual(swapped.body, [[3, 3], [2, 3], [2, 2], [2, 1]])
  assert.deepEqual(swapped.direction, [1, 0])
  const buffered = snakeStep(swapped, [0, -1])
  assert.deepEqual(buffered.body[0], [4, 3])
  assert.deepEqual(snakeStep(buffered, [1, 0]).body[0], [4, 2])
  assert.deepEqual(snakeStep(swapped, [-1, 0]).body[0], [4, 3])
})

test('Yin Yang mirrors steering, shares companion fruit growth, and detects cross-snake collision', () => {
  const state = modeState('yin-yang')
  const mirror = (body) => body.map(([x, y]) => [x, state.size - 1 - y])
  assert.deepEqual(state.mirrorBody, mirror(state.body))
  assert.notEqual(state.body[0][1], state.mirrorBody[0][1])
  const [x, y] = state.body[0]
  const next = snakeStep({ ...state, foods: [fruit(x, state.size - y)] }, [0, -1], () => 0)
  assert.equal(next.score, 1)
  assert.equal(next.body.length, state.body.length + 1)
  assert.deepEqual(next.mirrorBody, mirror(next.body))
  assert.ok(next.foods.every(({ position }) => !next.mirrorBody.map(String).includes(String(position))))
  assert.equal(snakeStep(state, [0, 1]).over, true)
})

test('Yin Yang counts both bodies on the final shared growth tick', () => {
  const state = modeState('yin-yang', { size: 4, body: [[2, 0], [1, 0], [0, 0], [0, 1], [1, 1], [2, 1], [3, 1]], mirrorBody: [[2, 3], [1, 3], [0, 3], [0, 2], [1, 2], [2, 2], [3, 2]], bodyLayers: Array(7).fill(0), foods: [fruit(3, 3)] })
  const next = snakeStep(state, [1, 0], () => 0)
  assert.equal(next.won, true)
  assert.deepEqual(next.foods, [])
})

test('Hotdog reserves next-turn side cells then expires after one straight move, even with Peaceful', () => {
  const state = modeState('hotdog', { activeModes: ['hotdog', 'peaceful'], body: [[1, 2], [0, 2]], bodyLayers: [0, 0], foods: [fruit(1, 1)] })
  const turned = snakeStep(state, [0, -1], () => 0.2)
  assert.deepEqual(turned.entities.hotdogBlockers, [[0, 1], [2, 1]])
  assert.ok(turned.foods.every(({ position }) => !turned.entities.hotdogBlockers.map(String).includes(String(position))))
  const rejectedTurn = snakeStep(turned, [1, 0])
  assert.equal(rejectedTurn.over, false)
  assert.deepEqual(rejectedTurn.body, turned.body)
  assert.equal(rejectedTurn.tick, turned.tick)
  const straight = snakeStep(turned, [0, -1])
  assert.deepEqual(straight.entities.hotdogBlockers, [])
  assert.equal(snakeStep(straight, [1, 0]).over, false)
})

test('Hotdog blockers cover the last open cells on a completion turn', () => {
  const body = [[1, 1], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1]]
  const next = snakeStep(modeState('hotdog', { size: 3, body, bodyLayers: Array(6).fill(0), foods: [fruit(1, 0)] }), [0, -1], () => 0)
  assert.equal(next.won, true)
  assert.deepEqual(next.foods, [])
})

test('Wall excludes cells adjacent to the Yin Yang companion head', () => {
  const state = modeState('yin-yang', { activeModes: ['wall', 'yin-yang'], foods: [fruit(3, 1)] })
  const next = snakeStep(state, [1, 0], () => 0.999)
  assert.deepEqual(next.entities.walls, [[4, 4]])
  // Use a bottom-row companion so the last row-major vacancies inside its radius are filtered.
  const bottom = { ...state, body: [[2, 0], [1, 0], [0, 0]], mirrorBody: [[2, 4], [1, 4], [0, 4]], foods: [fruit(3, 0)] }
  assert.deepEqual(snakeStep(bottom, [1, 0], () => 0.999).entities.walls, [[4, 3]])
})

const cheeseYinYang = (overrides = {}) => ({
  ...createSnakeState({ selection: { kind: 'blend', modes: ['cheese', 'yin-yang'] }, size: 5, random: () => 0 }),
  body: [[2, 1], [1, 1], [0, 1]], mirrorBody: [[2, 2], [2, 3], [1, 3]],
  bodySolid: [false, true, false], mirrorBodySolid: [true, false, true], foods: [fruit(4, 4)],
  ...overrides,
})

test('Cheese companion self-contact uses its own solidity and carries it forward', () => {
  const state = cheeseYinYang()
  const next = snakeStep(state, [0, -1], () => 0)
  assert.equal(next.over, false)
  assert.deepEqual(next.mirrorBody[0], [2, 3])
  assert.deepEqual(next.mirrorBodySolid, [false, true, false])
  assert.deepEqual(next.bodySolid, [true, false, true])
  assert.equal(snakeStep({ ...state, bodySolid: [true, false, true], mirrorBodySolid: [false, true, false] }, [0, -1], () => 0).over, true)
})

test('Cheese does not waive cross-snake contact with a passable segment', () => {
  const state = cheeseYinYang({ mirrorBody: [[2, 2], [2, 0], [1, 0]] })
  assert.equal(snakeStep(state, [0, -1], () => 0).over, true)
})

const makeFruit = (x, y, type = 'apple') => ({ ...fruit(x, y), type })
const taskFiveState = (mode, overrides = {}) => ({
  ...createSnakeState({ selection: { kind: 'single', mode }, size: 5, foodCount: 1, random: () => 0 }),
  ...overrides,
})

test('Winged fruit bounces from an edge', () => {
  const winged = taskFiveState('winged', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [{ ...makeFruit(4, 2), velocity: [1, 0] }],
  })
  assert.deepEqual(snakeStep(winged, [0, 1]).foods[0].position, [3, 2])
})

test('Winged fruit bounces away from a wall object', () => {
  const winged = taskFiveState('winged', {
    body: [[0, 0], [0, 1]], bodyLayers: [0, 0],
    foods: [{ ...makeFruit(2, 2), velocity: [1, 0] }],
    entities: { ...taskFiveState('winged').entities, walls: [{ position: [3, 2], layer: 0 }] },
  })
  const bounced = snakeStep(winged, [0, 1], () => 0)
  assert.deepEqual(bounced.foods[0].position, [1, 2])
  assert.deepEqual(bounced.foods[0].velocity, [-1, 0])
})

test('Winged fruit stays put when body and other fruit block both directions', () => {
  const state = taskFiveState('winged', {
    body: [[3, 2], [3, 3]], bodyLayers: [0, 0],
    foods: [{ ...makeFruit(2, 2), velocity: [1, 0] }, { ...makeFruit(1, 2), velocity: [-1, 0] }],
  })
  const before = structuredClone(state)
  const next = snakeStep(state, [0, -1], () => 0)
  assert.deepEqual(next.foods[0].position, [2, 2])
  assert.deepEqual(next.foods[0].velocity, [-1, 0])
  assert.deepEqual(state, before)
})

test('Magnet moves one cell toward the head, choosing horizontal first on a tie', () => {
  const magnet = taskFiveState('magnet', {
    body: [[1, 2], [0, 2]], bodyLayers: [0, 0], foods: [makeFruit(4, 1)],
  })
  assert.deepEqual(snakeStep(magnet, [0, 1]).foods[0].position, [3, 1])
})

test('Magnet takes the other closer cell if the first is blocked, then stops if both are blocked', () => {
  const magnet = taskFiveState('magnet', {
    body: [[1, 2], [0, 2]], bodyLayers: [0, 0], foods: [makeFruit(4, 1)],
    entities: { ...taskFiveState('magnet').entities, walls: [[3, 1]] },
  })
  assert.deepEqual(snakeStep(magnet, [0, 1]).foods[0].position, [4, 2])
  const blocked = { ...magnet, entities: { ...magnet.entities, walls: [[3, 1], [4, 2]] } }
  assert.deepEqual(snakeStep(blocked, [0, 1]).foods[0].position, [4, 1])
})

test('Poison scores no points and sets duration from snake length', () => {
  const poison = taskFiveState('poison', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [makeFruit(2, 1, 'poison')], score: 3,
  })
  const next = snakeStep(poison, [1, 0], () => 0)
  assert.equal(next.score, 3)
  assert.equal(next.modeState.poisonTicks, 8)
  assert.equal(next.body.length, 2)
  assert.deepEqual(next.foods.map(({ type }) => type), ['apple', 'poison'])
})

for (const [length, ticks] of [[13, 8], [14, 9]]) {
  test(`Poison floors duration at length ${length} to ${ticks} ticks`, () => {
    const body = Array.from({ length }, (_, i) => [length - 1 - i, 1])
    const state = taskFiveState('poison', {
      size: 20, body, bodyLayers: body.map(() => 0), foods: [makeFruit(length, 1, 'poison')],
    })
    assert.equal(snakeStep(state, [1, 0], () => 0).modeState.poisonTicks, ticks)
  })
}

test('Poison uses safe steering on the last active tick, then returns control', () => {
  const poison = taskFiveState('poison', {
    body: [[4, 2], [3, 2]], bodyLayers: [0, 0], foods: [makeFruit(0, 0)],
    modeState: { poisonTicks: 1 },
  })
  const next = snakeStep(poison, [1, 0], () => 0.99)
  assert.equal(next.over, false)
  assert.deepEqual(next.body[0], [4, 1])
  assert.equal(next.modeState.poisonTicks, 0)
  assert.deepEqual(snakeStep(next, [-1, 0], () => 0.99).body[0], [3, 1])
})

test('Poison falls through to normal collision if no steering direction is safe', () => {
  const poison = taskFiveState('poison', {
    body: [[4, 0], [3, 0], [2, 0]], bodyLayers: [0, 0, 0], foods: [makeFruit(0, 0)],
    entities: { ...taskFiveState('poison').entities, walls: [[4, 1]] }, modeState: { poisonTicks: 1 },
  })
  const next = snakeStep(poison, [1, 0], () => assert.fail('No safe direction to sample'))
  assert.equal(next.over, true)
  assert.equal(next.tick, poison.tick)
})

test('Poison and Portal keep scoring pairs separate from unpaired poison', () => {
  const initial = createSnakeState({ selection: { kind: 'blend', modes: ['poison', 'portal'] }, size: 5, foodCount: 1, random: () => 0 })
  assert.deepEqual(initial.foods.map(({ type }) => type), ['apple', 'apple', 'poison'])
  const [a, b, poison] = initial.foods
  assert.equal(a.pairId, b.pairId)
  assert.equal(poison.pairId, undefined)
  const state = { ...initial, body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [{ ...a, position: [2, 1] }, { ...b, position: [3, 2] }, { ...poison, position: [4, 4] }] }
  const next = snakeStep(state, [1, 0], () => 0)
  assert.equal(next.score, 1)
  assert.equal(next.body.length, 3)
  assert.equal(next.modeState.poisonTicks, 0)
  assert.equal(next.foods.find(({ type }) => type === 'poison'), state.foods[2])
  assert.equal(next.foods.filter(({ type }) => type === 'apple').length, 2)
})

test('Poison preserves Twin reaction movement without letting player input steer the next tick', () => {
  const initial = createSnakeState({ selection: { kind: 'blend', modes: ['poison', 'twin'] }, size: 6, foodCount: 1, random: () => 0 })
  const state = { ...initial, body: [[3, 2], [2, 2], [1, 2]],
    foods: [makeFruit(4, 2), makeFruit(5, 5, 'poison')], modeState: { poisonTicks: 3 } }
  const swapped = snakeStep(state, [0, 1], () => 0)
  assert.equal(swapped.score, 1)
  assert.equal(swapped.twinReaction, true)
  assert.deepEqual(swapped.body[0], [1, 2])

  const reacted = snakeStep(swapped, [0, 1], () => 0)
  assert.deepEqual(reacted.body[0], [0, 2])
  assert.equal(reacted.modeState.poisonTicks, 1)

  const steered = snakeStep(reacted, [0, 1], () => 0.99)
  assert.deepEqual(steered.body[0], [0, 1])
  assert.equal(steered.modeState.poisonTicks, 0)
})

test('Poison ignores a Twin turn buffered on the same tick that starts takeover', () => {
  const initial = createSnakeState({ selection: { kind: 'blend', modes: ['poison', 'twin'] }, size: 6, foodCount: 1, random: () => 0 })
  const state = { ...initial, body: [[1, 2], [2, 2], [3, 2]], direction: [-1, 0], twinReaction: true,
    foods: [makeFruit(5, 5), makeFruit(0, 2, 'poison')] }
  const poisoned = snakeStep(state, [0, 1], () => 0)
  assert.deepEqual(poisoned.body[0], [0, 2])
  assert.equal(poisoned.modeState.poisonTicks, 8)
  assert.deepEqual(snakeStep(poisoned, [0, 1], () => 0.99).body[0], [0, 1])
})

test('Winged advances before arrival so fruit cannot be eaten at its old cell', () => {
  const moving = { ...makeFruit(2, 1), velocity: [1, 0] }
  const state = taskFiveState('winged', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0], foods: [moving],
  })
  const next = snakeStep(state, [1, 0], () => 0)
  assert.deepEqual(next.body, [[2, 1], [1, 1]])
  assert.equal(next.score, 0)
  assert.deepEqual(next.foods, [{ ...moving, position: [3, 1] }])
})

test('Winged fruit can move into an arrival cell and its replacement waits until the next tick', () => {
  const state = taskFiveState('winged', {
    body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
    foods: [{ ...makeFruit(3, 1), velocity: [-1, 0] }],
  })
  const next = snakeStep(state, [1, 0], () => 0)
  assert.equal(next.score, 1)
  assert.equal(next.body.length, 3)
  assert.deepEqual(next.foods.map(({ position }) => position), [[0, 0]])
})

test('Poison steering previews the advanced positions of Winged fruit', () => {
  const stateWith = (position, velocity) => ({
    ...taskFiveState('poison', {
      activeModes: ['poison', 'winged'], body: [[1, 1], [0, 1]], bodyLayers: [0, 0],
      modeState: { poisonTicks: 2 }, direction: [1, 0],
      foods: [{ id: 'moving-poison', type: 'poison', position, velocity, layer: 0 }],
    }),
  })
  const movedAway = snakeStep(stateWith([2, 1], [1, 0]), [1, 0], () => 0)
  assert.deepEqual(movedAway.body[0], [2, 1])
  assert.deepEqual(movedAway.foods.find(({ id }) => id === 'moving-poison').position, [3, 1])
  assert.equal(movedAway.modeState.poisonTicks, 1)
  const movedIn = snakeStep(stateWith([3, 1], [-1, 0]), [1, 0], () => 0)
  assert.deepEqual(movedIn.body[0], [2, 1])
  assert.equal(movedIn.score, 0)
  assert.equal(movedIn.modeState.poisonTicks, 8)
  assert.ok(movedIn.foods.every(({ id }) => id !== 'moving-poison'))
})

const objectState = (mode, entities, overrides = {}) => {
  const state = taskFiveState(mode)
  return { ...state, body: [[1, 2], [0, 2]], bodyLayers: [0, 0], foods: [],
    ...overrides, entities: { ...state.entities, ...entities } }
}

const stepRight = (state) => snakeStep(state, [1, 0], () => 0)

test('Key collection releases only the matching locked fruit', () => {
  const lock = { id: 'lock-1', position: [3, 2], fruit: makeFruit(3, 2) }
  const other = { id: 'lock-2', position: [4, 3], fruit: makeFruit(4, 3) }
  const state = objectState('key', { keys: [{ id: 'key-1', lockId: lock.id, position: [2, 2] }], locks: [lock, other] })
  const next = stepRight(state)
  assert.deepEqual(next.entities.keys, [])
  assert.deepEqual(next.entities.locks, [other])
  assert.deepEqual(next.foods, [lock.fruit])
  assert.equal(next.score, 0)
  assert.equal(state.entities.locks.length, 2)
  assert.equal(stepRight(objectState('key', { locks: [{ ...lock, position: [2, 2] }] })).over, true)
})

test('Portal and Key keep a paired apple unavailable until its locked partner is released', () => {
  const pairId = 'locked-pair'
  const exposed = { ...makeFruit(2, 2), pairId }
  const lock = { id: 'lock-partner', position: [4, 2], fruit: { ...makeFruit(4, 2), pairId } }
  const state = objectState('portal', {
    keys: [{ id: 'key-partner', lockId: lock.id, position: [2, 3] }], locks: [lock],
  }, {
    activeModes: ['portal', 'key'], foodCount: 1,
    body: [[1, 2], [0, 2]], bodyLayers: [0, 0], foods: [exposed],
  })
  const blocked = stepRight(state)
  assert.equal(blocked.score, 0)
  assert.deepEqual(blocked.foods, [exposed])
  assert.deepEqual(blocked.entities.locks, [lock])
  assert.equal(blocked.foods.length + blocked.entities.locks.length, 2)
  const unlocked = snakeStep(blocked, [0, 1], () => 0)
  assert.equal(unlocked.score, 0)
  assert.deepEqual(unlocked.entities.locks, [])
  assert.equal(unlocked.foods.length, 2)
  assert.ok(unlocked.foods.every((food) => food.pairId === pairId))
  const returned = [
    snakeStep(unlocked, [-1, 0], () => 0),
  ].reduce((current, next) => next, unlocked)
  const aboveApple = snakeStep(returned, [0, -1], () => 0)
  const collected = stepRight(aboveApple)
  assert.equal(collected.score, 1)
  assert.deepEqual(collected.body[0], [4, 2])
  const slots = [...collected.foods, ...collected.entities.locks.map(({ fruit }) => fruit)]
  assert.equal(slots.length, 2)
  assert.equal(new Set(slots.map(({ pairId: id }) => id)).size, 1)
})

test('Sokoban pushes a crate onto its target and releases the stored fruit', () => {
  const sokoban = objectState('sokoban', {
    crates: [{ id: 'crate-1', position: [2, 2], fruit: makeFruit(2, 2) }],
    targets: [[3, 2]],
  })
  const next = snakeStep(sokoban, [1, 0], () => 0)
  assert.deepEqual(next.entities.crates, [])
  assert.deepEqual(next.entities.targets, [])
  assert.ok(next.foods.some((fruit) => fruit.position[0] === 3 && fruit.position[1] === 2))
})

test('Sokoban moves a crate into a free cell without exposing its fruit', () => {
  const crate = { id: 'crate-1', position: [2, 2], fruit: makeFruit(2, 2) }
  const next = stepRight(objectState('sokoban', { crates: [crate], targets: [[4, 2]] }))
  assert.deepEqual(next.entities.crates, [{ ...crate, position: [3, 2] }])
  assert.deepEqual(next.foods, [])
  assert.deepEqual(crate.position, [2, 2])
})

for (const [name, entities, overrides] of [
  ['wall tuple', { walls: [[3, 2]] }, {}],
  ['wall object', { walls: [{ position: [3, 2] }] }, {}],
  ['body', {}, { body: [[1, 2], [3, 2]], bodyLayers: [0, 0] }],
  ['mirrored body', {}, { mirrorBody: [[1, 3], [3, 2]] }],
  ['crate', {}, {}],
  ['fruit', {}, { foods: [makeFruit(3, 2)] }],
  ['crossing endpoint', { gates: [{ entry: [3, 2], exit: [4, 2] }] }, {}],
]) {
  test(`Sokoban rejects a push into a ${name}`, () => {
    const crate = { id: 'crate-1', position: [2, 2], fruit: makeFruit(2, 2) }
    const crates = name === 'crate' ? [crate, { ...crate, id: 'crate-2', position: [3, 2] }] : [crate]
    const state = objectState('sokoban', { ...entities, crates }, overrides)
    const next = stepRight(state)
    assert.equal(next.over, true)
    assert.deepEqual(next.entities.crates, crates)
  })
}

test('Shield places one to three distinct seeded neighbors, caps at vacancies, and remains protective after one breaks', () => {
  const create = (seed) => createSnakeState({
    selection: { kind: 'single', mode: 'shield' }, foodCount: 1, size: 7, random: seededRandom(seed),
  })
  const initial = create(688)
  const [apple] = initial.foods
  const shields = initial.entities.shields.filter(({ fruitIds }) => fruitIds.includes(apple.id))
  assert.equal(shields.length, 3)
  assert.equal(new Set(shields.map(({ position }) => String(position))).size, 3)
  assert.ok(shields.some(({ position }) => String(position) === '5,2'))
  const approaching = { ...initial, body: [[4, 2], [3, 2], [2, 2]], bodyLayers: [0, 0, 0] }
  const firstBroken = stepRight(approaching)
  assert.equal(firstBroken.over, false)
  assert.equal(firstBroken.score, 0)
  assert.deepEqual(firstBroken.foods, [apple])
  assert.equal(firstBroken.entities.shields.length, 2)
  assert.ok(firstBroken.entities.shields.every(({ fruitIds }) => fruitIds.includes(apple.id)))

  const corner = create(1978)
  const cornerApple = corner.foods[0]
  const cornerShields = corner.entities.shields.filter(({ fruitIds }) => fruitIds.includes(cornerApple.id))
  assert.deepEqual(cornerApple.position, [0, 0])
  assert.equal(cornerShields.length, 2)
  assert.equal(new Set(cornerShields.map(({ position }) => String(position))).size, 2)
})

test('contact removes one shared shield without consuming either protected fruit', () => {
  const apples = [makeFruit(2, 1), makeFruit(3, 2)]
  const shields = [{ position: [2, 2], fruitIds: apples.map(({ id }) => id) },
    { position: [3, 1], fruitIds: [apples[1].id] }]
  const state = objectState('shield', { shields }, { foods: apples })
  const next = stepRight(state)
  assert.deepEqual(next.entities.shields, [shields[1]])
  assert.deepEqual(next.foods, apples)
  assert.equal(next.score, 0)
  assert.equal(stepRight(next).score, 0)
  assert.equal(snakeStep(next, [0, -1], () => 0).score, 1)
  const cleared = snakeStep(snakeStep(next, [0, -1], () => 0), [1, 0], () => 0)
  assert.equal(cleared.entities.shields.some(({ fruitIds }) => fruitIds.includes(apples[1].id)), false)
  assert.equal(snakeStep(cleared, [0, 1], () => 0).score, 2)
  assert.equal(state.entities.shields.length, 2)
})

test('Arrow records a turn and forces departure on a revisit', () => {
  const state = objectState('arrow', {})
  const marked = snakeStep(state, [0, 1], () => 0)
  assert.deepEqual(marked.entities.arrows, [{ position: [1, 2], direction: [0, 1] }])
  const replay = stepRight({ ...marked, body: [[1, 2], [0, 2]], direction: [1, 0] })
  assert.deepEqual(replay.body[0], [1, 3])
  assert.deepEqual(replay.direction, [0, 1])
})

test('Arrow replays a turn off an empty Sokoban target in Blender', () => {
  const target = [2, 2]
  const state = objectState('sokoban', {
    targets: [target], crates: [{ id: 'crate-1', position: [3, 2], fruit: makeFruit(3, 2) }],
  }, { selection: { kind: 'blend', modes: ['arrow', 'sokoban'] }, activeModes: ['arrow', 'sokoban'] })
  const step = (current, direction) => snakeStep(current, direction, () => 0)
  const entered = stepRight(state)
  assert.deepEqual(entered.body[0], target)
  const turned = step(entered, [0, 1])
  assert.deepEqual(turned.body[0], [2, 3])
  const revisited = [[0, 1], [-1, 0], [0, -1], [0, -1], [1, 0]].reduce(step, turned)
  assert.equal(revisited.over, false)
  assert.deepEqual(revisited.body[0], target)
  const replayed = stepRight(revisited)
  assert.equal(replayed.over, false)
  assert.deepEqual(replayed.body[0], [2, 3])

  const solved = [[1, 0], [1, 0], [0, -1], [-1, 0]].reduce(step, replayed)
  assert.equal(solved.over, false)
  assert.deepEqual(solved.entities.targets, [])
  assert.ok(solved.foods.some(({ position }) => position[0] === 2 && position[1] === 2))
  assert.ok(!solved.entities.arrows.some(({ position }) => position[0] === 2 && position[1] === 2))
})

test('Arrow entry against its direction is fatal unless fruit clears it', () => {
  const arrow = { position: [2, 2], direction: [-1, 0] }
  const state = objectState('arrow', { arrows: [arrow] })
  assert.equal(stepRight(state).over, true)
  const next = stepRight({ ...state, foods: [makeFruit(2, 2)] })
  assert.equal(next.over, false)
  assert.equal(next.score, 1)
  assert.deepEqual(next.entities.arrows, [])
})

for (const mode of ['key', 'sokoban', 'shield']) {
  test(`${mode} spawns its objects deterministically outside occupied cells`, () => {
    const create = () => createSnakeState({ selection: { kind: 'single', mode }, size: 8, foodCount: 3, random: () => 0 })
    const state = create()
    const groups = mode === 'key' ? ['keys', 'locks'] : mode === 'sokoban' ? ['crates', 'targets'] : ['shields']
    assert.deepEqual(state, create())
    const objects = groups.flatMap((group) => {
      assert.ok(state.entities[group]?.length)
      return state.entities[group].map((entity) => entity.position ?? entity)
    })
    const cells = [...state.body, ...state.foods.map(({ position }) => position), ...objects]
    assert.equal(new Set(cells.map(String)).size, cells.length)
  })
}

test('Poison preview skips a blocked crate push without changing the crate', () => {
  const crate = { id: 'crate-1', position: [2, 2], fruit: makeFruit(2, 2) }
  const state = objectState('sokoban', { crates: [crate], walls: [[3, 2]] }, {
    activeModes: ['poison', 'sokoban'], modeState: { poisonTicks: 1 },
  })
  const next = stepRight(state)
  assert.deepEqual(next.body[0], [1, 3])
  assert.deepEqual(next.entities.crates, [crate])
  assert.equal(next.modeState.poisonTicks, 0)
})

test('Winged fruit avoids a lock before the key releases its contents', () => {
  const lock = { id: 'lock-1', position: [3, 2], fruit: makeFruit(3, 2) }
  const state = objectState('key', { locks: [lock], keys: [{ lockId: lock.id, position: [2, 2] }] }, {
    activeModes: ['key', 'winged'], foods: [{ ...makeFruit(3, 1), velocity: [0, 1] }],
  })
  const next = stepRight(state)
  assert.deepEqual(next.foods.map(({ position }) => position), [[3, 0], [3, 2]])
  assert.equal(next.score, 0)
})

test('a board covered by walls and a still-locked apple does not count as complete', () => {
  const lock = { id: 'lock-1', position: [2, 0], fruit: makeFruit(2, 0) }
  const state = objectState('key', { locks: [lock], walls: [[1, 1], [2, 1], [0, 2], [1, 2], [2, 2]] }, {
    size: 3, body: [[0, 0], [0, 1]], pendingGrowth: 1,
  })
  const next = stepRight(state)
  assert.equal(next.won, false)
  assert.equal(next.over, false)
})

test('Dimension consumes active fruit before switching layers and retains old segment layers', () => {
  const wall = { position: [2, 2], layer: 1 }
  const state = objectState('dimension', { walls: [wall] }, { foods: [makeFruit(2, 2)] })
  const next = stepRight(state)
  assert.equal(next.over, false)
  assert.equal(next.score, 1)
  assert.equal(next.activeDimension, 1)
  assert.deepEqual(next.bodyLayers, [1, 0, 0])
  assert.equal(next.foods[0].layer, 1)
  assert.equal(stepRight({ ...state, entities: { walls: [{ ...wall, layer: 0 }] } }).over, true)
})

test('Dimension ignores inactive fruit and body segments at the destination', () => {
  const state = objectState('dimension', {}, {
    activeDimension: 1, body: [[1, 2], [2, 2], [2, 3]], bodyLayers: [1, 0, 0],
    foods: [makeFruit(2, 2)],
  })
  const next = stepRight(state)
  assert.equal(next.over, false)
  assert.equal(next.score, 0)
  assert.deepEqual(next.foods, state.foods)
  assert.equal(stepRight({ ...state, bodyLayers: [1, 1, 0] }).over, true)
})

const dimensionMover = (mode, blocker, blockerLayer) => {
  const state = taskFiveState(mode)
  const movingFruit = mode === 'magnet'
    ? makeFruit(4, 2)
    : { ...makeFruit(2, 2), velocity: [1, 0] }
  const body = blocker === 'body' ? [[0, 2], [0, 1], [3, 2]] : [[0, 2], [0, 1]]
  const bodyLayers = blocker === 'body' ? [0, 0, blockerLayer] : [0, 0]
  const foods = [{ ...movingFruit, layer: 0 }]
  if (blocker === 'fruit') foods.push({ ...makeFruit(3, 2), layer: blockerLayer, velocity: [-1, 0] })
  const entities = blocker === 'wall'
    ? { ...state.entities, walls: [{ position: [3, 2], layer: blockerLayer }] }
    : state.entities
  return { ...state, activeModes: ['dimension', mode], activeDimension: 0, body, bodyLayers, foods, entities }
}

for (const mode of ['winged', 'magnet']) {
  for (const blocker of ['body', 'wall', 'fruit']) {
    test(`Dimension ${mode} fruit respects a same-layer ${blocker} blocker`, () => {
      const next = snakeStep(dimensionMover(mode, blocker, 0), [0, 1], () => 0)
      assert.notDeepEqual(next.foods[0].position, [3, 2])
    })
    test(`Dimension ${mode} fruit ignores an inactive-layer ${blocker} blocker`, () => {
      const next = snakeStep(dimensionMover(mode, blocker, 1), [0, 1], () => 0)
      assert.deepEqual(next.foods[0].position, [3, 2])
    })
  }
}

test('Moving fruit keeps global occupancy outside Dimension', () => {
  const state = taskFiveState('winged', {
    body: [[0, 2], [0, 1]], bodyLayers: [0, 0],
    foods: [{ ...makeFruit(2, 2), velocity: [1, 0] }],
    entities: { ...taskFiveState('winged').entities, walls: [{ position: [3, 2], layer: 1 }] },
  })
  const next = snakeStep(state, [0, 1], () => 0)
  assert.deepEqual(next.foods[0].position, [1, 2])
  assert.deepEqual(next.foods[0].velocity, [-1, 0])
})

test('Snake Minesweeper generates a mine off the body and food', () => {
  const state = taskFiveState('minesweeper')
  const [mine] = state.entities.mines ?? []
  assert.ok(mine)
  assert.equal(mine.remainingTicks, null)
  assert.ok(![...state.body, ...state.foods.map(({ position }) => position)]
    .some((cell) => String(cell) === String(mine.position)))
})

test('Snake Minesweeper center contact kills before scoring fruit there', () => {
  const state = objectState('minesweeper', { mines: [{ position: [2, 2], radius: 1, remainingTicks: null }] },
    { foods: [makeFruit(2, 2)] })
  const next = stepRight(state)
  assert.equal(next.over, true)
  assert.equal(next.score, 0)
  assert.deepEqual(next.foods, state.foods)
})

test('Snake Minesweeper warning expires four ticks after triggering even after leaving the radius', () => {
  const mine = Object.freeze({ position: [2, 3], radius: 1, remainingTicks: null })
  const initial = objectState('minesweeper', { mines: [mine] }, { size: 8, foods: [makeFruit(6, 6)] })
  let state = initial
  for (const remaining of [4, 3, 2, 1, 0]) {
    state = stepRight(state)
    assert.equal(state.entities.mines[0].remainingTicks, remaining)
    assert.equal(state.over, remaining === 0)
    assert.equal(state.tick, 5 - remaining)
  }
  assert.equal(mine.remainingTicks, null)
})

test('Statue converts the body excluding the head to solid cells with seeded durability', () => {
  const state = objectState('statue', {}, { foods: [makeFruit(2, 2)] })
  const next = stepRight(state)
  assert.deepEqual(next.body, [[2, 2]])
  assert.deepEqual(next.entities.statues.map(({ position }) => position), state.body)
  assert.ok(next.entities.statues.every(({ durability, cracked }) => durability >= 2 && !cracked))
  assert.deepEqual(stepRight(state), next)
  assert.equal(snakeStep(next, [-1, 0]).over, true)
})

test('Statue fruit cracks durability two and removes formerly cracked cells without mutating them', () => {
  const cracked = Object.freeze({ position: [4, 4], layer: 0, durability: 1, cracked: true })
  const solid = Object.freeze({ position: [4, 3], layer: 0, durability: 2, cracked: false })
  const state = objectState('statue', { statues: [cracked, solid] }, { foods: [makeFruit(2, 2)] })
  const next = stepRight(state)
  assert.ok(!next.entities.statues.some(({ position }) => String(position) === '4,4'))
  assert.deepEqual(next.entities.statues.find(({ position }) => String(position) === '4,3'),
    { ...solid, durability: 1, cracked: true })
})

test('Dimension permits an active crate push past an inactive wall', () => {
  const state = objectState('dimension', {
    crates: [{ position: [2, 2], layer: 0 }], walls: [{ position: [3, 2], layer: 1 }],
  }, { activeModes: ['dimension', 'sokoban'] })
  const next = stepRight(state)
  assert.equal(next.over, false)
  assert.deepEqual(next.entities.crates[0].position, [3, 2])
})

test('Dimension only lets fruit clear arrows on its own layer', () => {
  const arrow = { position: [2, 2], layer: 0, direction: [-1, 0] }
  const state = objectState('dimension', { arrows: [arrow] }, {
    activeModes: ['arrow', 'dimension'], foods: [{ ...makeFruit(2, 2), layer: 1 }],
  })
  assert.equal(stepRight(state).over, true)
  const next = snakeStep(state, [0, 1], () => 0)
  assert.ok(next.entities.arrows.includes(arrow))
})

const dimensionBoard = Array.from({ length: 9 }, (_, i) => [i % 3, Math.floor(i / 3)])

for (const occupant of ['wall', 'fruit']) {
  test(`Dimension refills the only new-layer vacancy shared with an inactive ${occupant}`, () => {
    const walls = dimensionBoard.filter(([x, y]) => y !== 2 || x !== 2)
      .filter(([x, y]) => x !== 0 || y !== 0).map((position) => ({ position, layer: 1 }))
    if (occupant === 'wall') walls.push({ position: [0, 0], layer: 0 })
    const foods = [makeFruit(2, 2), ...(occupant === 'fruit' ? [makeFruit(0, 0)] : [])]
    const next = stepRight(objectState('dimension', { walls }, { size: 3, foodCount: foods.length, foods }))
    assert.equal(next.activeDimension, 1)
    assert.equal(next.won, false)
    assert.deepEqual(next.foods.filter(({ layer }) => layer === 1).map(({ position }) => position), [[0, 0]])
    assert.equal(next.foods.length, foods.length)
  })
}

test('Dimension waits for both layers to be full, even when the active layer is full', () => {
  const activeWalls = dimensionBoard.filter(([x, y]) => x !== 2 || y !== 2)
    .map((position) => ({ position, layer: 0 }))
  const inactiveWalls = dimensionBoard.map((position) => ({ position, layer: 1 }))
  for (const full of [true, false]) {
    const walls = [...activeWalls, ...(full ? inactiveWalls : inactiveWalls.slice(1))]
    const next = stepRight(objectState('dimension', { walls }, { size: 3 }))
    assert.equal(next.won, full)
    assert.equal(next.over, full)
  }
})

test('Light uses a circular radius and only the effective active layer', () => {
  const lit = modeState('light', { body: [[2, 2]], modeState: { lightRadius: 1 } })
  assert.equal(isSnakeCellVisible(lit, [3, 2]), true)
  assert.equal(isSnakeCellVisible(lit, [3, 3]), false)
  assert.equal(isSnakeCellVisible(lit, [4, 2]), false)
  assert.equal(isSnakeCellVisible(lit, [2, 2], 1), false)
  const shifted = { ...lit, activeDimension: 1 }
  assert.equal(isSnakeCellVisible(shifted, [2, 2]), false)
  assert.equal(isSnakeCellVisible(shifted, [2, 2], 1), true)
  assert.equal(isSnakeCellVisible(stateFor(), [4, 4], 1), true)
})

test('Light expands on eating, then decays to its base radius', () => {
  let state = createSnakeState({ selection: { kind: 'single', mode: 'light' }, foodCount: 1, random: () => 0 })
  const base = state.modeState?.lightRadius
  assert.ok(base > 0)
  const [x, y] = state.body[0]
  state = snakeStep({ ...state, foods: [fruit(x + 1, y)] }, [1, 0], () => 0)
  assert.ok(state.modeState.lightRadius > base)
  assert.equal(isSnakeCellVisible(state, [x + 1, y + base + 1]), true)
  const expanded = state.modeState.lightRadius
  state = snakeStep(state, [1, 0], () => 0)
  assert.ok(state.modeState.lightRadius < expanded)
  for (let i = 0; i < 7; i++) state = snakeStep(state, [1, 0], () => 0)
  assert.equal(state.modeState.lightRadius, base)
  assert.equal(isSnakeCellVisible(state, [state.body[0][0], y + base + 1]), false)
})

test('Light expands on consuming poison fruit without awarding points', () => {
  const state = createSnakeState({ selection: { kind: 'blend', modes: ['light', 'poison'] }, foodCount: 1, random: () => 0 })
  const [x, y] = state.body[0]
  const poison = { ...fruit(x + 1, y), id: 'test-poison', type: 'poison' }
  const next = snakeStep({ ...state, foods: [fruit(0, 0), poison], score: 4 }, [1, 0], () => 0)
  assert.ok(!next.foods.some(({ id }) => id === poison.id))
  assert.equal(next.score, 4)
  assert.ok(next.modeState.lightRadius > state.modeState.lightRadius)
})

test('solo controls use the post-swap heading and consume the buffered Twin turn', () => {
  const state = modeState('twin', { body: [[2, 2], [2, 3], [3, 3]], bodyLayers: [0, 0, 0], foods: [fruit(2, 1)] })
  const swapped = stepSnakeInput(state, [0, -1], () => 0)
  assert.deepEqual(stepSnakeInput(swapped, null).body[0], [4, 3])
  const buffered = stepSnakeInput(swapped, [0, 1])
  assert.deepEqual(buffered.body[0], [4, 3])
  assert.deepEqual(stepSnakeInput(buffered, null).body[0], [4, 4])
  assert.deepEqual(stepSnakeInput(buffered, [-1, 0]).body[0], [4, 4])
  assert.deepEqual(stepSnakeInput(stateFor(), [-1, 0]).direction, [1, 0])
})

test('best score keys preserve Classic and canonicalize Blender selections', () => {
  assert.equal(snakeBestScoreKey({ kind: 'single', mode: 'classic' }), 'snake-best')
  assert.equal(snakeBestScoreKey({ kind: 'single', mode: 'poison' }), 'snake-best:poison')
  assert.equal(snakeBestScoreKey({ kind: 'blend', modes: ['wall', 'poison', 'wall'] }), 'snake-best:blend:poison+wall')
  assert.equal(snakeBestScoreKey({ kind: 'blend', modes: ['poison', 'wall'] }), 'snake-best:blend:poison+wall')
})

const stateForBlend = (modes, overrides = {}) => ({
  ...createSnakeState({ selection: { kind: 'blend', modes }, size: 5, foodCount: 1, random: () => 0 }),
  body: [[1, 2], [0, 2]], bodyLayers: [0, 0],
  ...overrides,
})

test('Blender Peaceful survives a mine center and lets its fuse run to expiry', () => {
  let state = stateForBlend(['peaceful', 'minesweeper'], {
    foods: [makeFruit(4, 4)],
    entities: { mines: [{ position: [2, 2], layer: 0, radius: 1, remainingTicks: null }] },
  })
  for (const remaining of [4, 3, 2, 1, 0]) {
    const before = structuredClone(state)
    const next = stepRight(state)
    assert.equal(next.over, false)
    assert.equal(next.tick, state.tick + 1)
    assert.equal(next.entities.mines[0].remainingTicks, remaining)
    assert.deepEqual(state, before)
    state = next
  }
})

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
  assert.equal(next.body.length, initial.body.length)
  assert.equal(next.bodyLayers.length, next.body.length)
  assert.deepEqual(next.bodyLayers, initial.bodyLayers)
  assert.equal(next.score, initial.score)
  assert.deepEqual(next.foods, initial.foods)
  assert.deepEqual(next.entities, initial.entities)
  assert.equal(JSON.stringify(initial), before)
})

test('Blender applies Portal before Gate without chaining either transform', () => {
  const pair = (id, a, b) => [a, b].map(([x, y]) => ({ ...makeFruit(x, y), pairId: id }))
  const otherPair = pair('other', [4, 4], [0, 4])
  const state = stateForBlend(['portal', 'gate'], {
    foods: [...pair('arrival', [2, 2], [3, 2]), ...otherPair],
    entities: { gates: [
      { entry: [2, 2], exit: [4, 2], line: { axis: 'x', coordinate: 2.5, lane: 2, position: [2.5, 2], direction: [1, 0] } },
      { entry: [3, 2], exit: [5, 2], line: { axis: 'x', coordinate: 3.5, lane: 2, position: [3.5, 2], direction: [1, 0] } },
      { entry: [4, 2], exit: [6, 2], line: { axis: 'x', coordinate: 4.5, lane: 2, position: [4.5, 2], direction: [1, 0] } },
    ] },
  })
  const before = structuredClone(state)
  const next = stepRight(state)
  assert.equal(next.over, false)
  assert.deepEqual(next.body[0], [4, 2])
  assert.equal(next.score, 1)
  assert.deepEqual(next.foods, otherPair)
  assert.deepEqual(state, before)
})

test('Blender Cheese permits passable self-contact but keeps solid self-contact fatal', () => {
  const state = stateForBlend(['cheese', 'borderless'], {
    body: [[4, 2], [4, 1], [0, 2], [0, 1]], bodyLayers: [0, 0, 0, 0],
    bodySolid: [false, true, false, true], foods: [makeFruit(3, 3)],
  })
  const before = structuredClone(state)
  const next = stepRight(state)
  assert.equal(next.over, false)
  assert.deepEqual(next.body[0], [0, 2])
  assert.equal(stepRight({ ...state, bodySolid: [false, true, true, false] }).over, true)
  assert.deepEqual(state, before)
})

test('Blender Dimension collides with mines only on the active layer', () => {
  const state = stateForBlend(['dimension', 'minesweeper'], {
    foods: [makeFruit(3, 2)],
    entities: { mines: [
      { position: [2, 2], layer: 1, radius: 0, remainingTicks: null },
      { position: [4, 2], layer: 1, radius: 0, remainingTicks: null },
    ] },
  })
  const before = structuredClone(state)
  const safe = stepRight(state)
  assert.equal(safe.over, false)
  assert.equal(safe.entities.mines[0].remainingTicks, null)
  const switched = stepRight(safe)
  assert.equal(switched.score, 1)
  assert.equal(switched.activeDimension, 1)
  assert.equal(stepRight(switched).over, true)
  assert.deepEqual(state, before)
})

test('Blender seeded smoke steps every unordered pair without mutating the source', () => {
  for (const [i, first] of SNAKE_BLEND_MODE_IDS.entries()) {
    for (const [j, second] of SNAKE_BLEND_MODE_IDS.entries()) {
      if (j <= i) continue
      const label = `${first} + ${second}`
      let seed = (i + 1) * SNAKE_BLEND_MODE_IDS.length + j
      const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 2 ** 32
      }
      const selection = { kind: 'blend', modes: [second, first] }
      let state = createSnakeState({ selection, foodCount: 3, random })
      assert.deepEqual(state.selection, normalizeSnakeSelection(selection), label)
      for (const direction of [[1, 0], [1, 0], [0, -1], [0, -1], [-1, 0], [-1, 0], [0, 1], [0, 1]]) {
        const before = structuredClone(state)
        let next
        assert.doesNotThrow(() => { next = snakeStep(state, direction, random) }, label)
        assert.deepEqual(state, before, label)
        state = next
        if (state.over || state.won) break
      }
    }
  }
})
