export const multiplayer = [
  {
    id: 'cards',
    name: 'Wild Cards',
    reference: 'Cards Against Humanity',
    min: 3,
    max: 10,
    icon: '✳',
    category: 'Party',
    description: 'Fill the blanks. A rotating judge picks the funniest answer.',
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
    description: 'Choose a secret word, draw it live, and race to guess your friends’ drawings.',
  },
  {
    id: 'telephone',
    name: 'Picture Telephone',
    reference: 'Gartic Phone',
    min: 3,
    max: 10,
    icon: '↝',
    category: 'Drawing',
    description: 'Write, draw, describe. Follow every wonderfully derailed story at the reveal.',
  },
]
export const solo = [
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
export const roomTypes = Object.fromEntries(multiplayer.map((g) => [g.id, g]))
