import assert from 'node:assert/strict'
import test from 'node:test'
import {
  clampSonglessUnlockTarget,
  shouldAutoplaySonglessTransition,
  songlessPlayIntent,
  songlessPositionToSeconds,
} from './songless-scrub.mjs'

test('a correct reveal autoplays after the guess click primes audio', () => {
  assert.equal(
    shouldAutoplaySonglessTransition({
      audioEnabled: false,
      audioPrimed: true,
      correctReveal: true,
      hasClip: true,
      hidden: false,
    }),
    true,
  )
})

test('a remote correct reveal waits for a local audio gesture when audio is unprimed', () => {
  assert.equal(
    shouldAutoplaySonglessTransition({
      audioEnabled: false,
      audioPrimed: false,
      correctReveal: true,
      hasClip: true,
      hidden: false,
    }),
    false,
  )
})

test('a reveal does not autoplay after a skip or timeout unless audio was enabled', () => {
  assert.equal(
    shouldAutoplaySonglessTransition({
      audioEnabled: false,
      audioPrimed: false,
      correctReveal: false,
      hasClip: true,
      hidden: false,
    }),
    false,
  )
})

test('an audio-enabled reveal keeps its existing autoplay behavior', () => {
  assert.equal(
    shouldAutoplaySonglessTransition({
      audioEnabled: true,
      audioPrimed: false,
      correctReveal: false,
      hasClip: true,
      hidden: false,
    }),
    true,
  )
})

test('Songless never autoplays without a clip or while the tab is hidden', () => {
  for (const state of [
    { audioEnabled: false, audioPrimed: true, correctReveal: true, hasClip: false, hidden: false },
    { audioEnabled: false, audioPrimed: true, correctReveal: true, hasClip: true, hidden: true },
  ]) {
    assert.equal(shouldAutoplaySonglessTransition(state), false)
  }
})

test('forward scrubbing records an exact pending unlock that Play commits', () => {
  const target = clampSonglessUnlockTarget(4.375, 3)

  assert.equal(target, 4.375)
  assert.deepEqual(
    songlessPlayIntent({ playing: false, selectedSeconds: target, unlockedSeconds: 3 }),
    { type: 'unlock-and-play', seconds: 4.375 },
  )
})

test('scrubbing within unlocked audio stays at its boundary and does not unlock', () => {
  const target = clampSonglessUnlockTarget(1.5, 3)

  assert.equal(target, 3)
  assert.deepEqual(
    songlessPlayIntent({ playing: false, selectedSeconds: target, unlockedSeconds: 3 }),
    { type: 'play' },
  )
})

test('floating-point noise at the unlocked boundary does not create an unlock', () => {
  assert.deepEqual(
    songlessPlayIntent({
      playing: false,
      selectedSeconds: 3.0000001,
      unlockedSeconds: 3,
    }),
    { type: 'play' },
  )
})

test('the pending target is capped at the end of the clip', () => {
  assert.equal(clampSonglessUnlockTarget(35, 3), 30)
})

test('a pending target does not change the active Play/Pause action', () => {
  assert.deepEqual(
    songlessPlayIntent({ playing: true, selectedSeconds: 5, unlockedSeconds: 3 }),
    { type: 'pause' },
  )
})

test('scrub positions preserve sub-tenth clip lengths', () => {
  assert.ok(Math.abs(songlessPositionToSeconds(0.5) - 1.73205) < 0.00001)
})

test('pending targets use the server millisecond precision, including round-down', () => {
  const target = clampSonglessUnlockTarget(4.3754, 3)

  assert.equal(target, 4.375)
  assert.deepEqual(
    songlessPlayIntent({ playing: false, selectedSeconds: target, unlockedSeconds: 3 }),
    { type: 'unlock-and-play', seconds: 4.375 },
  )
})
