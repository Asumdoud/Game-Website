import { SNAKE_BLEND_MODE_IDS, SNAKE_RULE_MODE_IDS } from './snake-modes.mjs'

const LIGHT_BASE_RADIUS = 3
const LIGHT_EAT_RADIUS = 6

export function normalizeSnakeSelection(selection) {
  if (selection?.kind === 'single' && SNAKE_RULE_MODE_IDS.includes(selection.mode)) {
    return { kind: 'single', mode: selection.mode }
  }
  if (selection?.kind === 'blend' && Array.isArray(selection.modes) &&
      [...selection.modes].every((mode) => SNAKE_BLEND_MODE_IDS.includes(mode))) {
    const modes = [...new Set(selection.modes)].sort()
    if (modes.length >= 2) return { kind: 'blend', modes }
  }
  throw new RangeError('Invalid Snake mode selection')
}

export function snakeBestScoreKey(selection) {
  const normalized = normalizeSnakeSelection(selection)
  if (normalized.kind === 'blend') return `snake-best:blend:${normalized.modes.join('+')}`
  return normalized.mode === 'classic' ? 'snake-best' : `snake-best:${normalized.mode}`
}

export function stepSnakeInput(state, queued, random) {
  const heading = state.direction
  const reversing = queued && queued[0] === -heading[0] && queued[1] === -heading[1]
  return snakeStep(state, !queued || reversing ? heading : queued, random)
}

function sameCell(a, b) {
  return a[0] === b[0] && a[1] === b[1]
}

function gateLine({ entry, exit, line }) {
  if (line) return line
  const dx = exit[0] - entry[0], dy = exit[1] - entry[1]
  if (Math.abs(dx) + Math.abs(dy) !== 2 || (dx !== 0 && dy !== 0)) return null
  const direction = [Math.sign(dx), Math.sign(dy)]
  const axis = dx ? 'x' : 'y'
  const coordinate = axis === 'x' ? entry[0] + direction[0] / 2 : entry[1] + direction[1] / 2
  const lane = axis === 'x' ? entry[1] : entry[0]
  return { axis, coordinate, lane, position: axis === 'x' ? [coordinate, lane] : [lane, coordinate], direction }
}

function crossingCells(state, include = () => true) {
  const gates = (state.entities?.gates ?? []).filter(include)
  const bridges = (state.entities?.bridges ?? []).filter(include)
  return [
    ...gates.flatMap(({ entry, exit }) => [entry, exit]),
    ...bridges.flatMap(({ entry, exit }) => [entry, exit]),
  ]
}

const entityCell = (entity) => entity.position ?? entity
const inLayer = (state, { layer = 0 }) => state.activeDimension == null || layer === state.activeDimension
const activeEntities = (state, key) => (state.entities?.[key] ?? []).filter((entity) => inLayer(state, entity))
// Preserve the existing record/array shapes outside Dimension blends.
const withLayer = (state, entity) => state.activeDimension == null ? entity : { ...entity, layer: state.activeDimension }
const cellDistance = ([x, y], [hx, hy]) => Math.abs(x - hx) + Math.abs(y - hy)

const atCell = (entities, cell) => entities.find((entity) => sameCell(entityCell(entity), cell))
function coveredCells(state, activeOnly = false) {
  const include = (entity) => !activeOnly || inLayer(state, entity)
  const segments = (body, layers) => body.filter((_, i) => include({ layer: layers?.[i] }))
  return [
    ...segments(state.body, state.bodyLayers), ...segments(state.mirrorBody ?? [], state.mirrorBodyLayers),
    ...crossingCells(state, include),
    ...['keys', 'locks', 'crates', 'targets', 'shields', 'mines', 'statues', 'walls', 'hotdogBlockers']
      .flatMap((key) => (state.entities?.[key] ?? []).filter(include).map(entityCell)),
  ]
}

function layeredCoveredCells(state) {
  const segments = (body, layers) => body.map((position, index) => ({ position, layer: layers?.[index] ?? 0 }))
  const gates = state.entities?.gates ?? []
  const bridges = state.entities?.bridges ?? []
  return [
    ...segments(state.body, state.bodyLayers), ...segments(state.mirrorBody ?? [], state.mirrorBodyLayers),
    ...gates.flatMap(({ entry, exit, layer = 0 }) => [entry, exit].map((position) => ({ position, layer }))),
    ...bridges.flatMap(({ entry, exit, layer = 0 }) => [entry, exit].map((position) => ({ position, layer }))),
    ...['keys', 'locks', 'crates', 'targets', 'shields', 'mines', 'statues', 'walls', 'hotdogBlockers']
      .flatMap((key) => (state.entities?.[key] ?? []).map((entity) => ({ position: entityCell(entity), layer: entity.layer ?? 0 }))),
  ]
}

function freeCells(state, foods = state.foods ?? [], allowArrows = false) {
  const occupied = new Set([...coveredCells(state, true),
    ...foods.filter((food) => inLayer(state, food)).map(entityCell)].map(String))
  if (!allowArrows) for (const arrow of activeEntities(state, 'arrows')) occupied.add(String(arrow.position))
  const empty = []
  for (let y = 0; y < state.size; y++)
    for (let x = 0; x < state.size; x++)
      if (!occupied.has(String([x, y]))) empty.push([x, y])
  return empty
}

function takeRandom(cells, random) {
  const index = Math.max(0, Math.min(cells.length - 1, Math.floor(random() * cells.length)))
  return cells.splice(index, 1)[0]
}

function fillFoods(state, foods, random) {
  const next = foods.slice(), empty = freeCells(state, foods, true)
  let nextFruitId = state.nextFruitId
  const portal = state.activeModes.includes('portal')
  const target = state.foodCount * (portal ? 2 : 1)
  const winged = state.activeModes.includes('winged')
  const makeFood = (id, type, position, pairId) => ({ id, type, position, layer: state.activeDimension ?? 0,
    ...(pairId == null ? {} : { pairId }),
    ...(winged ? { velocity: [...takeRandom([...HEADINGS], random)] } : {}),
  })
  let apples = next.filter(({ type }) => type === 'apple').length +
    (state.entities?.locks?.length ?? 0) + (state.entities?.crates?.length ?? 0)
  while (apples < target && empty.length >= (portal ? 2 : 1)) {
    const position = takeRandom(empty, random)
    let partner
    if (portal) {
      const nearby = empty.filter((cell) => Math.abs(cell[0] - position[0]) + Math.abs(cell[1] - position[1]) <= 3)
      partner = nearby.length ? takeRandom(nearby, random) : takeRandom(empty, random)
      const index = empty.findIndex((cell) => sameCell(cell, partner))
      if (index !== -1) empty.splice(index, 1)
    }
    let id
    do id = `apple-${nextFruitId++}`
    while (next.some((food) => food.id === id || food.pairId === id))
    next.push(makeFood(id, 'apple', position, portal ? id : undefined))
    apples++
    if (portal) {
      let partnerId
      do partnerId = `apple-${nextFruitId++}`
      while (next.some((food) => food.id === partnerId || food.pairId === partnerId))
      next.push(makeFood(partnerId, 'apple', partner, id))
      apples++
    }
  }
  if (portal && apples === 0 && empty.length === 1) {
    next.push(makeFood(`apple-${nextFruitId++}`, 'apple', empty.pop()))
  }
  if (state.activeModes.includes('poison') && empty.length && !next.some(({ type }) => type === 'poison')) {
    let id
    do id = `poison-${nextFruitId++}`
    while (next.some((food) => food.id === id))
    next.push(makeFood(id, 'poison', takeRandom(empty, random)))
  }
  // Fruit can replace an Arrow marker; other objects use the stricter free-cell pool.
  const spawned = placeFoodObjects({ ...state, foods: next }, next.slice(foods.length), random)
  return { ...spawned, nextFruitId }
}

export function createSnakeState({ selection = { kind: 'single', mode: 'classic' }, foodCount = 3, size = 20, random = Math.random } = {}) {
  const normalizedSelection = normalizeSnakeSelection(selection)
  const activeModes = normalizedSelection.kind === 'single' ? [normalizedSelection.mode] : [...normalizedSelection.modes]
  const mirrored = activeModes.includes('yin-yang')
  const x = Math.max(2, Math.floor(size / 2) - 1)
  const y = mirrored ? Math.floor((size - 2) / 2) : Math.floor(size / 2)
  const body = [[x, y], [x - 1, y], [x - 2, y]]
  const state = {
    size, selection: normalizedSelection, activeModes, foodCount: Math.max(1, Math.floor(foodCount)),
    body, bodyLayers: [0, 0, 0],
    ...(activeModes.includes('dimension') ? { activeDimension: 0 } : {}),
    ...(mirrored ? { mirrorBody: body.map(([x, y]) => [x, size - 1 - y]) } : {}),
    ...(activeModes.includes('cheese') ? {
      bodySolid: initialSolidity(body),
      ...(mirrored ? { mirrorBodySolid: initialSolidity(body) } : {}),
    } : {}),
    ...(activeModes.some((mode) => mode === 'light' || mode === 'poison') ? { modeState: {
      ...(activeModes.includes('poison') ? { poisonTicks: 0 } : {}),
      ...(activeModes.includes('light') ? { lightRadius: LIGHT_BASE_RADIUS } : {}),
    } } : {}),
    entities: {
      gates: [], bridges: [], walls: [], hotdogBlockers: [],
      ...(activeModes.includes('minesweeper') ? { mines: [] } : {}),
      ...(activeModes.includes('statue') ? { statues: [] } : {}),
      ...(activeModes.includes('key') ? { keys: [], locks: [] } : {}),
      ...(activeModes.includes('sokoban') ? { crates: [], targets: [] } : {}),
      ...(activeModes.includes('shield') ? { shields: [] } : {}),
      ...(activeModes.includes('arrow') ? { arrows: [] } : {}),
    },
    direction: [1, 0], tick: 0, score: 0, pendingGrowth: 0, over: false, won: false, nextFruitId: 0,
  }
  const next = { ...state, ...fillFoods(state, [], random) }
  if (activeModes.includes('minesweeper')) {
    const empty = freeCells(next)
    if (empty.length) next.entities = { ...next.entities, mines: [{
      position: takeRandom(empty, random), layer: 0, radius: 1, remainingTicks: null,
    }] }
  }
  return next
}

function mapEdge([x, y], size, wraps) {
  if (!wraps) return [x, y]
  return [((x % size) + size) % size, ((y % size) + size) % size]
}

function cross(head, crossings) {
  const crossing = crossings.find(({ entry }) => sameCell(entry, head))
  return crossing ? [...crossing.exit] : head
}

function crossGate(start, end, gates, direction) {
  const crossing = gates.find((gate) => {
    const line = gateLine(gate)
    if (!line || !sameCell(line.direction, direction)) return false
    const axis = line.axis === 'x' ? 0 : 1
    const lane = axis === 0 ? 1 : 0
    if (start[lane] !== line.lane || end[lane] !== line.lane) return false
    return line.direction[axis] > 0
      ? start[axis] < line.coordinate && end[axis] >= line.coordinate
      : start[axis] >= line.coordinate && end[axis] < line.coordinate
  })
  return crossing ? [...crossing.exit] : end
}

function addCrossing(state, key, random) {
  const empty = freeCells(state)
  const candidates = []
  for (const entry of empty) {
    for (const exit of empty) {
      if (Math.abs(entry[0] - exit[0]) + Math.abs(entry[1] - exit[1]) === 2 &&
          (entry[0] === exit[0] || entry[1] === exit[1])) {
        const crossing = { entry, exit }
        candidates.push(key === 'gates' ? { ...crossing, line: gateLine(crossing) } : crossing)
      }
    }
  }
  if (!candidates.length) return state
  const crossing = withLayer(state, takeRandom(candidates, random))
  return { ...state, entities: { ...state.entities, [key]: [...(state.entities[key] ?? []), crossing] } }
}

const initialSolidity = (body) => body.map((_, index) => index % 2 === 1)
const offset = ([x, y], [dx, dy]) => [x + dx, y + dy]
const perpendicular = ([x, y], [dx, dy]) =>
  (dx === y && dy === -x) || (dx === -y && dy === x)
const inBounds = (cell, size) => cell.every((n) => n >= 0 && n < size)

function clearFoodArrows(state, entities, foods) {
  if (!entities?.arrows?.length) return entities
  return { ...entities, arrows: entities.arrows.filter((arrow) => !foods.some((food) => sameCell(arrow.position, food.position) &&
    (state.activeDimension == null || (arrow.layer ?? 0) === (food.layer ?? 0)))) }
}

function protectFoods(state, foods, random) {
  if (!state.activeModes.includes('shield')) return state.entities
  let shields = state.entities.shields ?? []
  for (const food of foods) {
    if (food.type !== 'apple') continue
    const nearby = HEADINGS.map((heading) => offset(food.position, heading))
    const shared = shields.find((shield) => inLayer(state, shield) && atCell(nearby, shield.position))
    if (shared) {
      shields = shields.map((shield) => shield === shared ? {
        ...shield, fruitIds: [...shield.fruitIds, food.id],
      } : shield)
      continue
    }
    const cells = freeCells({ ...state, entities: { ...state.entities, shields } })
      .filter((cell) => atCell(nearby, cell))
    const count = cells.length ? Math.min(takeRandom([1, 2, 3], random), cells.length) : 0
    for (let index = 0; index < count; index++) {
      shields = [...shields, withLayer(state, { position: takeRandom(cells, random), fruitIds: [food.id] })]
    }
  }
  return { ...state.entities, shields }
}

function placeFoodObjects(state, added, random) {
  const key = state.activeModes.includes('key'), sokoban = state.activeModes.includes('sokoban')
  let { foods, entities, modeState } = state
  let preferCrate = modeState?.preferCrate ?? false
  const exposed = []
  // Leave a free approach behind each generated crate as well as a free target in front.
  const approaches = []
  for (const food of added) {
    if (food.type !== 'apple' || (!key && !sokoban)) {
      exposed.push(food)
      continue
    }
    const free = freeCells({ ...state, foods, entities }).filter((cell) => !atCell(approaches, cell))
    const placeKey = () => {
      if (!key || !free.length || atCell(activeEntities({ ...state, entities }, 'arrows'), food.position)) return false
      const id = `lock-${food.id}`
      entities = { ...entities,
        locks: [...(entities.locks ?? []), withLayer(state, { id, position: food.position, fruit: food })],
        keys: [...(entities.keys ?? []), withLayer(state, { id: `key-${food.id}`, lockId: id, position: takeRandom(free, random) })],
      }
      preferCrate = true
      return true
    }
    const placeCrate = () => {
      if (!sokoban) return false
      const vacancies = new Set(free.map(String))
      if (!atCell(activeEntities({ ...state, entities }, 'arrows'), food.position)) vacancies.add(String(food.position))
      const candidates = [food.position, ...free].filter((cell) => vacancies.has(String(cell))).flatMap((position) =>
        HEADINGS.flatMap((heading) => {
          const target = offset(position, heading), approach = offset(position, opposite(heading))
          return vacancies.has(String(target)) && vacancies.has(String(approach)) ? [{ position, target, approach }] : []
        }))
      if (!candidates.length) return false
      const { position, target, approach } = takeRandom(candidates, random)
      entities = { ...entities,
        crates: [...(entities.crates ?? []), withLayer(state, { id: `crate-${food.id}`, position, fruit: food })],
        targets: [...(entities.targets ?? []), state.activeDimension == null ? target : withLayer(state, { position: target })],
      }
      approaches.push(approach)
      preferCrate = false
      return true
    }
    if (preferCrate ? placeCrate() || placeKey() : placeKey() || placeCrate()) {
      foods = foods.filter((other) => other !== food)
    } else exposed.push(food)
  }
  if (key && sokoban) modeState = { ...modeState, preferCrate }
  entities = protectFoods({ ...state, foods, entities: clearFoodArrows(state, entities, foods) }, exposed, random)
  return { foods, entities, ...(modeState ? { modeState } : {}) }
}

const isProtected = (state, food) => state.entities?.shields?.some(({ fruitIds }) => fruitIds.includes(food.id))

function arrive(state, start, direction, wraps) {
  const attempted = offset(start, direction)
  let head = mapEdge(attempted, state.size, wraps)
  const entry = head
  const wrapped = !sameCell(attempted, entry)
  const fruitIndex = state.foods.findIndex((food, index) => sameCell(food.position, head) && inLayer(state, food) &&
    !isProtected(state, food) && (!state.activeModes.includes('portal') || food.pairId == null ||
      state.foods.some((other, otherIndex) => otherIndex !== index && other.pairId === food.pairId &&
        inLayer(state, other) && !isProtected(state, other))))
  const food = state.foods[fruitIndex]
  const partner = state.activeModes.includes('portal') && food?.pairId != null &&
    state.foods.find((other, index) => index !== fruitIndex && other.pairId === food.pairId && inLayer(state, other) && !isProtected(state, other))
  if (partner) head = [...partner.position]
  if (state.activeModes.includes('gate')) head = crossGate(start, head, activeEntities(state, 'gates'), direction)
  if (state.activeModes.includes('bridge')) head = cross(head, activeEntities(state, 'bridges'))
  return { head, entry, wrapped, fruitIndex, pairId: partner ? food.pairId : undefined }
}

const HEADINGS = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const opposite = (direction) => direction.map((n) => n === 0 ? 0 : -n)

function moveFoods(state, wraps) {
  const magnet = state.activeModes.includes('magnet')
  if (!magnet && !state.activeModes.includes('winged')) return state.foods
  const layered = state.activeDimension != null
  const key = (position, layer = 0) => layered ? `${layer}:${String(position)}` : String(position)
  const covered = layered ? layeredCoveredCells(state).map(({ position, layer }) => key(position, layer)) : coveredCells(state).map(String)
  const occupied = new Set([...covered, ...state.foods.map((food) => key(food.position, food.layer ?? 0))])
  const legal = (cell, layer) => inBounds(cell, state.size) && !occupied.has(key(cell, layer))
  const [hx, hy] = state.body[0]
  const distance = ([x, y]) => {
    const dx = Math.abs(x - hx), dy = Math.abs(y - hy)
    return wraps ? Math.min(dx, state.size - dx) + Math.min(dy, state.size - dy) : dx + dy
  }
  return state.foods.map((food) => {
    if (isProtected(state, food)) return food
    let velocity = food.velocity
    const candidate = (step) => mapEdge(offset(food.position, step), state.size, wraps)
    const foodLayer = food.layer ?? 0
    const canMoveTo = (cell) => legal(cell, foodLayer)
    let position
    if (magnet) {
      // Magnet owns the trajectory in blends with Winged; horizontal steps win ties.
      const current = distance(food.position)
      position = HEADINGS.map(candidate).find((cell) => canMoveTo(cell) && distance(cell) < current)
    } else {
      velocity ??= HEADINGS[0]
      position = candidate(velocity)
      if (!canMoveTo(position)) {
        velocity = opposite(velocity)
        position = candidate(velocity)
        if (!canMoveTo(position)) position = undefined
      }
    }
    if (position) {
      occupied.delete(key(food.position, foodLayer))
      occupied.add(key(position, foodLayer))
      return { ...food, position, ...(velocity ? { velocity } : {}) }
    }
    return velocity === food.velocity ? food : { ...food, velocity }
  })
}

function reverseHeading(body, direction, size, wraps) {
  const neck = body.find((cell) => !sameCell(cell, body[0]))
  return HEADINGS.find((step) => neck && sameCell(mapEdge(offset(neck, step), size, wraps), body[0]))
    ?? opposite(direction)
}

function placeHotdogBlockers(state, heads, direction, wraps) {
  const side = [Math.abs(direction[1]), Math.abs(direction[0])]
  const free = new Set(freeCells(state).map(String))
  const blockers = []
  for (const head of heads) {
    for (const delta of [side.map((n) => -n), side]) {
      const cell = mapEdge(offset(head, delta), state.size, wraps)
      if (free.delete(String(cell))) blockers.push(cell)
    }
  }
  return blockers
}

function previewPushes(state, heads, headings, wraps) {
  const [crates, locks, targets, arrows] = ['crates', 'locks', 'targets', 'arrows'].map((key) => activeEntities(state, key))
  const pushes = []
  if (heads.some((head) => atCell(locks, head))) return null
  if (!crates.length) return pushes
  const occupied = [...coveredCells({ ...state, entities: { ...state.entities, targets: [] } }, true),
    ...state.foods.filter((food) => inLayer(state, food)).map(({ position }) => position), ...heads]
  for (const [index, head] of heads.entries()) {
    const crate = atCell(crates, head)
    if (!crate) continue
    const destination = mapEdge(offset(head, headings[index]), state.size, wraps)
    const target = atCell(targets, destination)
    // Solving a target releases fruit that clears any arrow there.
    if (!inBounds(destination, state.size) || atCell(occupied, destination) ||
        (!target && atCell(arrows, destination)) ||
        pushes.some((push) => push.crate === crate || sameCell(push.destination, destination))) return null
    pushes.push({ crate, destination, target })
  }
  return pushes
}

function resolveObjects(state, remaining, heads, headings, previous, pushes) {
  let entities = clearFoodArrows(state, state.entities, state.foods)
  const released = []
  const contacted = (entity) => inLayer(state, entity) && atCell(heads, entity.position)
  if (entities?.keys?.some(contacted)) {
    const unlocked = new Set(entities.keys.filter(contacted).map(({ lockId }) => lockId))
    for (const lock of entities.locks ?? []) {
      if (unlocked.has(lock.id)) released.push({ ...lock.fruit, position: lock.position })
    }
    entities = { ...entities, keys: entities.keys.filter((entity) => !contacted(entity)),
      locks: (entities.locks ?? []).filter(({ id }) => !unlocked.has(id)) }
  }
  if (pushes.length) {
    const solved = new Set(pushes.map(({ target }) => target).filter(Boolean))
    entities = { ...entities,
      crates: entities.crates.flatMap((crate) => {
        const push = pushes.find((move) => move.crate === crate)
        if (!push) return [crate]
        if (!push.target) return [{ ...crate, position: push.destination }]
        released.push({ ...crate.fruit, position: push.destination })
        return []
      }),
      targets: (entities.targets ?? []).filter((target) => !solved.has(target)),
    }
  }
  if (entities?.shields?.some(contacted)) {
    entities = { ...entities, shields: entities.shields.filter((entity) => !contacted(entity)) }
  }
  if (state.activeModes.includes('arrow')) {
    const arrows = [...(entities?.arrows ?? [])]
    const starts = [state.body[0], ...(state.mirrorBody ? [state.mirrorBody[0]] : [])]
    for (const [index, position] of starts.entries()) {
      if (!sameCell(headings[index], previous[index]) && !arrows.some((arrow) => inLayer(state, arrow) && sameCell(arrow.position, position)) &&
          !state.foods.some((food) => inLayer(state, food) && sameCell(food.position, position)) &&
          !atCell(crossingCells(state, (entity) => inLayer(state, entity)), position)) arrows.push(withLayer(state, { position, direction: [...headings[index]] }))
    }
    entities = { ...entities, arrows }
  }
  const foods = [...remaining, ...released]
  return { foods, released, entities: clearFoodArrows(state, entities, foods) }
}

function advanceMines(mines, state, arrivals) {
  return mines.map((mine) => {
    if (mine.remainingTicks != null) {
      return mine.remainingTicks > 0 ? { ...mine, remainingTicks: mine.remainingTicks - 1 } : mine
    }
    if (inLayer(state, mine) && arrivals.some(({ entry, head }) => [entry, head]
      .some((cell) => cellDistance(mine.position, cell) <= mine.radius))) {
      return { ...mine, remainingTicks: 4 }
    }
    return mine
  })
}

function convertStatues(state, bodies, layers, random) {
  // Seeded project approximation: each fruit ages old cells once; new cells last 2–4 fruit.
  const statues = (state.entities.statues ?? []).filter(({ durability }) => durability > 1)
    .map((statue) => ({ ...statue, durability: statue.durability - 1, cracked: statue.durability === 2 }))
  const key = (cell, layer) => `${cell}:${layer}`
  const occupied = new Set(statues.map(({ position, layer = 0 }) => key(position, layer)))
  bodies.forEach(([head], i) => occupied.add(key(head, layers[i][0])))
  bodies.forEach((body, i) => body.slice(1).forEach((position, j) => {
    const layer = layers[i][j + 1]
    const id = key(position, layer)
    if (occupied.has(id)) return
    occupied.add(id)
    statues.push({ position, layer, durability: takeRandom([2, 3, 4], random), cracked: false })
  }))
  return { ...state, entities: { ...state.entities, statues },
    body: state.body.slice(0, 1), bodyLayers: state.bodyLayers.slice(0, 1), pendingGrowth: 0,
    ...(state.mirrorBody ? { mirrorBody: state.mirrorBody.slice(0, 1) } : {}),
    ...(state.mirrorBodyLayers ? { mirrorBodyLayers: state.mirrorBodyLayers.slice(0, 1) } : {}),
    ...(state.bodySolid ? { bodySolid: state.bodySolid.slice(0, 1) } : {}),
    ...(state.mirrorBodySolid ? { mirrorBodySolid: state.mirrorBodySolid.slice(0, 1) } : {}),
  }
}

export function snakeStep(state, direction, random = Math.random) {
  if (state.over) return { ...state }
  const modes = state.activeModes
  const peaceful = modes.includes('peaceful')
  const wraps = peaceful || modes.includes('borderless')
  const foods = moveFoods(state, wraps)
  const arrivalState = foods === state.foods ? state : { ...state, foods }
  const twin = modes.includes('twin'), hotdog = modes.includes('hotdog')
  const poison = modes.includes('poison'), light = modes.includes('light')
  const poisonTicks = poison ? state.modeState?.poisonTicks ?? 0 : 0
  let twinBuffer = null
  if (twin && state.twinReaction) {
    if (poisonTicks === 0 && perpendicular(direction, state.direction)) twinBuffer = [...direction]
    direction = state.direction
  } else if (twin && poisonTicks === 0 && state.twinBuffer) {
    direction = state.twinBuffer
  } else if (twin && direction.every((n, i) => n === -state.direction[i])) {
    direction = state.direction
  }

  const bodies = state.mirrorBody ? [state.body, state.mirrorBody] : [state.body]
  const cheese = modes.includes('cheese')
  const solidity = cheese ? bodies.map((body, index) => {
    const flags = index === 0 ? state.bodySolid : state.mirrorBodySolid
    return flags?.length === body.length ? flags : initialSolidity(body)
  }) : []
  const layer = state.activeDimension ?? 0
  const solidObstacles = [...activeEntities(state, 'walls'), ...activeEntities(state, 'statues')]
  const mines = modes.includes('minesweeper') ? state.entities?.mines ?? [] : []
  const layers = [state.bodyLayers, state.mirrorBodyLayers ?? state.mirrorBody?.map(() => 0)]
  const blockers = state.entities?.hotdogBlockers ?? []
  const arrow = modes.includes('arrow')
  const arrows = arrow ? activeEntities(state, 'arrows') : []
  const activeFoods = foods.filter((food) => inLayer(state, food))
  const arrowAt = (cell) => atCell(activeFoods, cell) ? undefined : atCell(arrows, cell)
  const mirrorHeading = ([x, y]) => [x, y === 0 ? 0 : -y]
  const previous = [state.direction, state.modeState?.mirrorArrowHeading ?? mirrorHeading(state.direction)]
  const preview = (heading) => {
    const headings = bodies.map(([start], index) => arrowAt(start)?.direction ?? (index ? mirrorHeading(heading) : heading))
    const turned = headings.some((step, index) => !sameCell(step, previous[index]))
    const arrivals = bodies.map(([start], index) => arrive(arrivalState, start, headings[index], wraps))
    const heads = arrivals.map(({ head }) => head)
    const hits = arrivals.filter(({ fruitIndex }) => fruitIndex !== -1)
    const poisoned = hits.some(({ fruitIndex }) => foods[fruitIndex].type === 'poison')
    const eaten = new Set(hits.filter(({ fruitIndex }) => foods[fruitIndex].type !== 'poison')
      .map(({ fruitIndex, pairId }) => pairId ?? fruitIndex)).size
    const growth = state.pendingGrowth + eaten * (cheese ? 2 : 1)
    const retained = bodies.map((body) => growth > 0 ? body : body.slice(0, -1))
    const pushes = previewPushes(arrivalState, heads, headings, wraps)
    const againstArrow = arrivals.some(({ entry, head }, index) => [entry, head].some((cell) => {
      const marker = arrowAt(cell)
      return marker && sameCell(marker.direction, opposite(headings[index]))
    }))
    const centerHit = !peaceful && arrivals.some(({ entry, head }) => mines.some((mine) =>
      inLayer(state, mine) && (sameCell(mine.position, entry) || sameCell(mine.position, head))))
    const blocked = pushes === null || againstArrow || (hotdog && state.hotdogLocked && turned) ||
      heads.some((head) => blockers.some((cell) => inLayer(state, cell) && sameCell(entityCell(cell), head)))
    const fatal = !peaceful && (centerHit || blocked || heads.some((head, index) => !inBounds(head, state.size) ||
      solidObstacles.some((cell) => sameCell(entityCell(cell), head)) ||
      heads.some((other, j) => j !== index && sameCell(head, other)) ||
      retained.some((body, j) => body.some((cell, segment) => sameCell(cell, head) &&
        (state.activeDimension == null || (layers[j][segment] ?? 0) === layer) &&
        (index !== j || !solidity[j] || segment === 0 || solidity[j][segment])))))
    return { turned, heads, headings, pushes, hits, poisoned, eaten, growth, blocked, fatal, arrivals }
  }
  let move
  if (poisonTicks > 0) {
    // Keep Twin's forced reaction heading, but never use a player-buffered turn.
    const headings = twin && state.twinReaction ? [direction] :
      HEADINGS.filter((heading) => !sameCell(heading, opposite(state.direction)))
    const safe = headings.map((heading) => ({ heading, move: preview(heading) }))
      .filter(({ move }) => !move.fatal && (!peaceful || !move.blocked))
    if (safe.length) {
      const chosen = takeRandom(safe, random)
      direction = chosen.heading
      move = chosen.move
    }
  }
  move ??= preview(direction)
  if (peaceful && move.blocked) return state
  const { turned, heads, headings, pushes, hits, poisoned, eaten, growth, fatal, arrivals } = move
  if (fatal) {
    const wrappedWallHit = !peaceful && modes.includes('wall') && arrivals.some(({ wrapped, head }) =>
      wrapped && atCell(activeEntities(state, 'walls'), head))
    if (!wrappedWallHit) return { ...state, over: true }

    // Show the wrapped impact without committing growth, scoring, or object effects.
    const advance = (values, value) => [value, ...values.slice(0, -1)]
    return { ...state, over: true, direction: [...headings[0]], tick: state.tick + 1,
      body: advance(state.body, heads[0]), bodyLayers: advance(layers[0], layer),
      ...(state.mirrorBody ? {
        mirrorBody: advance(state.mirrorBody, heads[1]), mirrorBodyLayers: advance(layers[1], layer),
      } : {}),
      ...(cheese ? { bodySolid: advance(solidity[0], !solidity[0][0]),
        ...(state.mirrorBody ? { mirrorBodySolid: advance(solidity[1], !solidity[1][0]) } : {}),
      } : {}),
    }
  }
  const advancedMines = advanceMines(mines, state, arrivals)
  if (!peaceful && mines.some(({ remainingTicks }) => remainingTicks === 1)) {
    return { ...state, tick: state.tick + 1, over: true, entities: { ...state.entities, mines: advancedMines } }
  }
  direction = headings[0]

  // Extra Cheese growth is represented at the tail until those segments spread out on later moves.
  const units = cheese && eaten ? Math.min(growth, 2) : Math.min(growth, 1)
  const advance = (values, value, extra = values.at(-1)) => [value,
    ...(units > 0 ? values : values.slice(0, -1)), ...(units > 1 ? [extra] : [])]
  let body = advance(state.body, heads[0])
  let mirrorBody = state.mirrorBody && advance(state.mirrorBody, heads[1])
  const activeDimension = state.activeDimension == null ? undefined : eaten ? 1 - layer : layer
  const bodyLayers = advance(state.bodyLayers, activeDimension ?? 0)
  const mirrorBodyLayers = mirrorBody && advance(layers[1], activeDimension ?? 0)
  const [bodySolid, mirrorBodySolid] = solidity.map((flags) => advance(flags, !flags[0], !flags.at(-1)))
  const swapped = twin && eaten > 0
  if (swapped) {
    body = body.reverse()
    mirrorBody?.reverse()
    bodyLayers.reverse()
    mirrorBodyLayers?.reverse()
    if (activeDimension != null) {
      bodyLayers[0] = activeDimension
      if (mirrorBodyLayers) mirrorBodyLayers[0] = activeDimension
    }
    bodySolid?.reverse()
    mirrorBodySolid?.reverse()
    direction = reverseHeading(body, direction, state.size, wraps)
    twinBuffer = null
  }

  const remaining = foods.filter((food, index) => !hits.some(({ fruitIndex, pairId }) =>
    pairId != null ? food.pairId === pairId : index === fruitIndex))
  const objects = resolveObjects(arrivalState, remaining, heads, headings, previous, pushes)
  let next = { ...state, body, bodyLayers, foods: objects.foods, entities: objects.entities, direction: [...direction],
    tick: state.tick + 1, score: state.score + eaten, pendingGrowth: growth - units,
    ...(activeDimension != null ? { activeDimension, ...(mirrorBodyLayers ? { mirrorBodyLayers } : {}) } : {}),
    ...(mirrorBody ? { mirrorBody } : {}), ...(bodySolid ? { bodySolid } : {}),
    ...(mirrorBodySolid ? { mirrorBodySolid } : {}),
    ...(poison || light || (arrow && mirrorBody) ? { modeState: { ...state.modeState,
      ...(light ? { lightRadius: hits.length > 0 ? LIGHT_EAT_RADIUS : Math.max(LIGHT_BASE_RADIUS, state.modeState.lightRadius - 0.5) } : {}),
      ...(poison ? { poisonTicks: poisoned ? Math.max(8, Math.floor(body.length * 2 / 3)) : Math.max(0, poisonTicks - 1) } : {}),
      ...(arrow && mirrorBody ? { mirrorArrowHeading: swapped
        ? reverseHeading(mirrorBody, headings[1], state.size, wraps) : [...headings[1]] } : {}),
    } } : {}),
    ...(twin ? { twinReaction: swapped, twinBuffer } : {}),
  }
  if (mines.length) next.entities = { ...next.entities, mines: advancedMines }
  if (objects.released.length) next.entities = protectFoods({ ...next, activeDimension: state.activeDimension }, objects.released, random)
  if (eaten && modes.includes('statue')) next = convertStatues(next,
    mirrorBody ? [body, mirrorBody] : [body], [bodyLayers, mirrorBodyLayers], random)
  const activeHeads = mirrorBody ? [body[0], mirrorBody[0]] : [body[0]]
  if (hotdog) {
    next = { ...next, hotdogLocked: turned, entities: { ...next.entities, hotdogBlockers: [] } }
    if (turned) next.entities.hotdogBlockers = placeHotdogBlockers(next, activeHeads, direction, wraps)
      .map((position) => next.activeDimension == null ? position : withLayer(next, { position }))
  }
  const scheduled = eaten > 0 && (state.score % 2 === 0 || eaten > 1)
  if (scheduled && modes.includes('wall')) {
    const safe = freeCells(next).filter(([x, y]) => activeHeads.every(([hx, hy]) => Math.abs(x - hx) + Math.abs(y - hy) > 1))
    if (safe.length) {
      const position = takeRandom(safe, random)
      const wall = next.activeDimension == null ? position : withLayer(next, { position })
      next = { ...next, entities: { ...next.entities, walls: [...(next.entities.walls ?? []), wall] } }
    }
  }
  if (hits.length || (hotdog && blockers.length && !turned)) next = { ...next, ...fillFoods(next, next.foods, random) }
  if (scheduled) {
    if (modes.includes('gate')) next = addCrossing(next, 'gates', random)
    if (modes.includes('bridge')) next = addCrossing(next, 'bridges', random)
  }
  const protectedFruit = next.entities?.locks?.length || next.entities?.crates?.length ||
    next.foods.some((food) => isProtected(next, food))
  const fullBoard = (board) => new Set(coveredCells(board, true).map(String)).size === state.size * state.size
  const won = !protectedFruit && (next.activeDimension == null ? fullBoard(next) :
    [0, 1].every((activeDimension) => fullBoard({ ...next, activeDimension })))
  return { ...next, won, over: won }
}
