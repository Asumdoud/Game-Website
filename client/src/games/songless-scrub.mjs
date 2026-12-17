import { clipLength } from '../../../shared/songless-rules.mjs'

const MIN_CLIP_SECONDS = 0.1
const MAX_CLIP_SECONDS = 30
const TARGET_EPSILON = 1e-6

export function shouldAutoplaySonglessTransition({
  audioEnabled,
  audioPrimed,
  correctReveal,
  hasClip,
  hidden,
}) {
  return Boolean(hasClip && !hidden && (audioEnabled || (correctReveal && audioPrimed)))
}

function normalizeUnlockedSeconds(seconds) {
  const bounded = Number.isFinite(seconds)
    ? Math.min(MAX_CLIP_SECONDS, Math.max(MIN_CLIP_SECONDS, seconds))
    : MIN_CLIP_SECONDS
  return clipLength(bounded)
}

export function songlessPositionToSeconds(position) {
  const normalized = Number.isFinite(position) ? Math.min(1, Math.max(0, position)) : 0
  return MIN_CLIP_SECONDS * Math.pow(MAX_CLIP_SECONDS / MIN_CLIP_SECONDS, normalized)
}

export function clampSonglessUnlockTarget(requestedSeconds, unlockedSeconds) {
  const unlocked = normalizeUnlockedSeconds(unlockedSeconds)
  const requested = Number.isFinite(requestedSeconds) ? requestedSeconds : unlocked
  return clipLength(Math.min(MAX_CLIP_SECONDS, Math.max(unlocked, requested)))
}

export function songlessPlayIntent({ playing, selectedSeconds, unlockedSeconds }) {
  if (playing) return { type: 'pause' }

  const unlocked = normalizeUnlockedSeconds(unlockedSeconds)
  const target = clampSonglessUnlockTarget(selectedSeconds, unlocked)
  return target - unlocked > TARGET_EPSILON
    ? { type: 'unlock-and-play', seconds: target }
    : { type: 'play' }
}
