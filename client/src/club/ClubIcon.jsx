import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Asterisk,
  Bomb,
  CalendarDays,
  CarFront,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  CircleDot,
  Calculator,
  DoorOpen,
  Flag,
  Flame,
  Grid3X3,
  Layers3,
  LogOut,
  Moon,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat2,
  Shuffle,
  Send,
  SkipBack,
  SkipForward,
  Smile,
  Sun,
  Type,
  UsersRound,
  Volume2,
  Waves,
  X,
} from 'lucide-react'

const icons = {
  'club-mark': Asterisk,
  smile: Smile,
  sun: Sun,
  moon: Moon,
  music: Music2,
  'log-out': LogOut,
  'arrow-right': ArrowRight,
  'arrow-left': ArrowLeft,
  'arrow-up-right': ArrowUpRight,
  users: UsersRound,
  'door-open': DoorOpen,
  cards: Layers3,
  fermi: Calculator,
  'fermi-solo': Calculator,
  openfront: Flag,
  flag: Flag,
  strategy: Flag,
  'tile-fit': Grid3X3,
  'tile-solo': Grid3X3,
  'word-hunt': Type,
  'hunt-solo': Type,
  'coin-maze': CircleDollarSign,
  'coin-solo': CircleDollarSign,
  'air-hockey': CircleDot,
  'air-solo': CircleDot,
  traffic: CarFront,
  'traffic-solo': CarFront,
  songless: Music2,
  'songless-multiplayer': Music2,
  bandle: Music2,
  'bandle-multiplayer': Music2,
  'rhythm-plus': AudioLines,
  puzzle: CalendarDays,
  snake: Waves,
  mines: Bomb,
  bomb: Bomb,
  adarkroom: Flame,
  sketch: Pencil,
  telephone: AudioLines,
  play: Play,
  pause: Pause,
  'skip-back': SkipBack,
  'skip-forward': SkipForward,
  send: Send,
  repeat: Repeat2,
  shuffle: Shuffle,
  plus: Plus,
  close: X,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  volume: Volume2,
}

export function ClubIcon({ name = 'club-mark', size = 18, strokeWidth = 1.75, className, ...props }) {
  const Icon = icons[name] || Asterisk
  const classes = ['club-icon', className].filter(Boolean).join(' ')

  return (
    <Icon
      aria-hidden="true"
      focusable="false"
      className={classes}
      size={size}
      strokeWidth={strokeWidth}
      {...props}
    />
  )
}
