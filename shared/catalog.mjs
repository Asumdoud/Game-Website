export const multiplayer = [
  { id: 'breakout', name: 'Breakout', min: 2, max: 10, category: 'Arcade', icon: '▤', description: 'Bounce through original image-inspired tiles. Race private boards or share one paddle in co-op.' },
  { id: 'fermi', name: 'Fermi', min: 2, max: 10, category: 'Logic', icon: 'fermi', description: 'Estimate original real-world questions. Play an untimed private race or build a shared answer together.' },
  { id: 'tile-fit', name: 'Block Blast', reference: 'Play Daily Tile Fit', min: 2, max: 10, category: 'Logic', icon: '▦', description: 'Place blocks on an 8×8 board, clear rows and columns, and make room for a smaller large piece every 20 placements. Race privately or share a board.' },
  { id: 'word-hunt', name: 'Word Hunt', reference: 'Play Daily Word Hunt', min: 2, max: 10, category: 'Words', icon: 'Aa', description: 'Two minutes, sixteen letters. Race your own board or find words together, with three same-letter shuffles.' },
  {
    id: 'coin-maze', name: 'Coin Maze', reference: 'Play Daily Coin Maze', min: 2, max: 10,
    icon: '●', category: 'Arcade', description: 'Collect every coin before the chaser catches you. Race your own maze or steer one runner together.',
  },
  {
    id: 'air-hockey', name: 'Tomb of the Mask', reference: 'Play Daily Air Hockey',
    min: 2, max: 10, icon: '◉', category: 'Logic',
    description: 'Slide the puck, collect three keys in order and unlock the exit. Race privately or guide one puck together.',
  },
  {
    id: 'traffic', name: 'Traffic Jam', reference: 'Play Daily Traffic Jam',
    min: 2, max: 10, icon: '↗', category: 'Logic',
    description: 'Slide cars, clear the exit. Three timed puzzles: race your friends or solve one board together.',
  },
  {
    id: 'songless-multiplayer',
    name: 'Songless Live',
    reference: 'Play Daily Guess the Song Multiplayer',
    min: 1,
    max: 50,
    icon: '♪',
    category: 'Music',
    audioFocus: 'exclusive',
    description:
      'Race to name the clip in 20 seconds. Continuous rounds, shorter clips and faster answers score more.',
  },
  {
    id: 'bandle-multiplayer',
    name: 'Bandle',
    reference: 'Bandle.app',
    min: 2,
    max: 10,
    icon: '♫',
    category: 'Music',
    audioFocus: 'exclusive',
    description:
      'Name the song from six instrument stems. Choose a layered mix or one instrument at a time; race or solve together.',
  },
  {
    id: 'cards',
    name: 'Cards Against Humanity',
    reference: 'Cards Against Humanity',
    solo: true,
    min: 1,
    max: 10,
    icon: '✳',
    category: 'Party',
    description:
      'Black cards, white cards, and your funniest answers. All 52 live Xyzzy packs, official printables, original rules, optional bots and practice.',
  },
  {
    id: 'strategy',
    name: 'Frontier',
    reference: 'Original territory game',
    min: 2,
    max: 10,
    icon: '⚑',
    category: 'Strategy',
    description:
      'Grow your army and capture adjacent territories. The original game stays on the shelf.',
  },
  {
    id: 'sketch',
    name: 'Sketch & Guess',
    reference: 'skribbl.io',
    min: 2,
    max: 10,
    icon: '✎',
    category: 'Drawing',
    description:
      'Choose a secret word, draw it live, and race to guess your friends’ drawings.',
  },
  {
    id: 'telephone',
    name: 'Picture Telephone',
    reference: 'Gartic Phone',
    min: 3,
    max: 10,
    icon: '↝',
    category: 'Drawing',
    description:
      'Write, draw, describe. Follow every wonderfully derailed story at the reveal.',
  },
]
export const solo = [
  { id: 'breakout-solo', name: 'Breakout · Solo', category: 'Arcade', icon: '▤', description: 'A polished paddle-and-ball arcade rally with score, lives, levels and instant restart.' },
  {
    id: 'air-hockey-duel', name: 'Air Hockey Duel', category: 'Sports', icon: '◉',
    description: 'Face a quick scripted opponent in a local air hockey match. First to seven goals wins.',
  },
  {
    id: 'fermi-solo',
    name: 'Fermi',
    category: 'Estimation',
    icon: 'fermi-solo',
    description:
      'Estimate real-world quantities from sourced answers, and see how long you can stay within a factor of ten.',
  },
  { id: 'tile-solo', name: 'Block Blast · Solo', category: 'Logic', icon: '▦', description: 'Place blocks on an 8×8 board, clear rows and columns, and chase a new high score in saved endless runs.' },
  { id: 'hunt-solo', name: 'Word Hunt · Solo', category: 'Words', icon: 'Aa', description: 'Trace neighboring letters, chase longer words and shuffle three times. Two-minute runs with saved progress and best scores.' },
  {
    id: 'coin-solo', name: 'Coin Maze · Solo', category: 'Arcade', icon: '●',
    description: 'Slide through three mazes, sweep up the coins, and stay ahead of a real-time pursuer. Saved progress and best times.',
  },
  {
    id: 'air-solo', name: 'Tomb of the Mask · Solo', category: 'Logic', icon: '◉',
    description: 'Three icy mazes. Slide until a wall stops you, collect keys in order, and find the unlocked exit.',
  },
  {
    id: 'traffic-solo', name: 'Traffic Jam · Solo', category: 'Logic', icon: '↗',
    description: 'Free the target car through three sliding-car puzzles. Saved progress, new routes and your best time.',
  },
  {
    id: 'songless',
    name: 'Songless',
    category: 'Music',
    icon: '♪',
    audioFocus: 'exclusive',
    description:
      'Five songs. Start with a tenth of a second, unlock more if you need it, and name that tune.',
  },
  {
    id: 'bandle',
    name: 'Bandle',
    category: 'Music',
    icon: '♫',
    audioFocus: 'exclusive',
    description:
      'Identify the song from drums, bass, guitar, piano, other, and vocals in two quick audio modes.',
  },
  {
    id: 'rhythm-plus',
    name: 'Rhythm Plus',
    category: 'Rhythm',
    icon: '♫',
    audioFocus: 'exclusive',
    description:
      'Four lanes, your favorite songs. Play tap-and-hold charts, or record and share your own.',
  },
  {
    id: 'puzzle',
    name: 'Daily Five',
    category: 'Daily',
    icon: '▦',
    description: 'The original six-guess word puzzle. A new word at midnight UTC.',
  },
  {
    id: 'snake',
    name: 'Snake',
    category: 'Arcade',
    icon: '〰',
    description: 'Eat, grow, and keep clear of the walls and your own tail.',
  },
  {
    id: 'mines',
    name: 'Minesweeper',
    category: 'Logic',
    icon: '✹',
    description: 'Read the numbers, flag the mines, and uncover every safe square.',
  },
  {
    id: 'adarkroom',
    name: 'A Dark Room',
    category: 'Adventure',
    icon: '◈',
    description:
      'Light a fire. Build a village. Explore a strange world. Full licensed game, saved locally.',
  },
]

export const openFrontGame = {
  id: 'openfront',
  name: 'OpenFront',
  multi: true,
  solo: true,
  category: 'Strategy',
  icon: 'flag',
  description: 'Build a nation, expand across the map, and outplay your rivals. OpenFront runs its own game server.',
}

export const gameShelfSections = [
  {
    id: 'solo',
    title: 'Solo',
    games: solo.filter(({ id }) => !['bandle', 'rhythm-plus', 'adarkroom'].includes(id)),
  },
  {
    id: 'multiplayer',
    title: 'Multiplayer',
    games: multiplayer
      .filter(({ id }) => id !== 'bandle-multiplayer')
      .map((game) => ({ ...game, multi: true })),
  },
  {
    id: 'special',
    title: 'Special',
    games: [
      ...solo.filter(({ id }) => id === 'bandle'),
      ...multiplayer
        .filter(({ id }) => id === 'bandle-multiplayer')
        .map((game) => ({ ...game, multi: true })),
      openFrontGame,
      ...solo.filter(({ id }) => ['rhythm-plus', 'adarkroom'].includes(id)),
    ],
  },
]

export function filterShelfSections({ section = 'all', query = '' } = {}) {
  const needle = query.trim().toLowerCase()
  return gameShelfSections
    .filter((item) => section === 'all' || item.id === section)
    .map((item) => ({
      ...item,
      games: item.games.filter((game) =>
        `${game.name} ${game.description} ${game.reference || ''}`
          .toLowerCase()
          .includes(needle),
      ),
    }))
    .filter((item) => item.games.length > 0)
}

export const roomTypes = Object.fromEntries(multiplayer.map((g) => [g.id, g]))
