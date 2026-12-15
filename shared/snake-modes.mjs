export const SNAKE_MODE_META = {
  classic: { label: 'Classic', description: 'Eat fruit and avoid walls and your own body.' },
  wall: { label: 'Wall', description: 'Permanent walls appear after the first fruit and every other fruit thereafter, away from active heads (project interpretation).' },
  portal: { label: 'Portal', description: 'Eat paired fruit to travel between them; a final unpaired apple may appear to complete the board.' },
  cheese: { label: 'Cheese', description: 'Alternating body segments are passable; each apple adds two segments.' },
  borderless: { label: 'Borderless', description: 'Wrap around the edges of the board.' },
  twin: { label: 'Twin', description: 'Eating swaps the head and tail; a perpendicular turn can be buffered for one tick.' },
  winged: { label: 'Winged', description: 'Fruit moves each tick and bounces off blockers and closed edges.' },
  'yin-yang': { label: 'Yin Yang', description: 'Steer a mirrored companion that shares score and growth. Both snakes can collide.' },
  key: { label: 'Key', description: 'Collect keys to release matching fruit; locked cells block movement. Keys and their locks share a number marker.' },
  sokoban: { label: 'Sokoban', description: 'Push crates onto targets to release their fruit.' },
  poison: { label: 'Poison', description: 'Gray fruit temporarily takes over steering without adding score or length.' },
  dimension: { label: 'Dimension', description: 'Eat fruit to switch layers; only the active layer can be touched. Winning requires filling both layers separately (project interpretation).' },
  minesweeper: { label: 'Minesweeper', description: 'Touching a mine is fatal. Entering its danger radius starts a four-tick fuse.' },
  statue: { label: 'Statue', description: 'Fruit turns the body into solid statues. Statues last 2–4 fruit and crack before breaking (seeded project approximation, not verified Google behavior).' },
  light: { label: 'Light', description: 'Only cells near the head are visible. Eating briefly expands the light.' },
  shield: { label: 'Shield', description: 'Fruit may have one to three breakable shields; one shield can protect several fruit.' },
  arrow: { label: 'Arrow', description: 'Revisit a turn to replay it; entering against its arrow is fatal unless fruit clears it.' },
  hotdog: { label: 'Hotdog', description: 'Temporary side walls require one straight move between turns, even in Peaceful.' },
  magnet: { label: 'Magnet', description: 'Fruit moves one free cell toward the head each tick when possible.' },
  gate: { label: 'Gate', description: 'Cross a one-way gate line in its marked direction to shift to its paired exit. Its reserved endpoints count as occupied (project interpretation, not verified Google parity).' },
  bridge: { label: 'Bridge', description: 'Enter a paired bridge tile to exit at its partner. Reserved endpoints count as occupied for completion. Bridge behavior is a project interpretation, not verified Google parity.' },
  peaceful: { label: 'Peaceful', description: 'Play without fatal collisions.' },
  blender: { label: 'Blender', description: 'Combine at least two modifiers using project-defined interactions.' },
}

export const SNAKE_MODE_IDS = Object.keys(SNAKE_MODE_META)
export const SNAKE_RULE_MODE_IDS = SNAKE_MODE_IDS.filter((id) => id !== 'blender')
export const SNAKE_BLEND_MODE_IDS = SNAKE_RULE_MODE_IDS.filter((id) => id !== 'classic')

export function isSnakeCellVisible(state, [x, y], layer = 0) {
  if (!state.activeModes.includes('light')) return true
  const [headX, headY] = state.body[0]
  return layer === (state.activeDimension ?? 0) &&
    Math.hypot(x - headX, y - headY) <= state.modeState.lightRadius
}
