import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { renderWavExcerpt } from './games/audio-render.js'
import { BANDLE_ROLES, BANDLE_EXCERPT_SECONDS } from '../shared/bandle-rules.mjs'

function wavInfo(buffer) {
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF')
  assert.equal(buffer.toString('ascii', 8, 12), 'WAVE')
  let format
  let dataBytes
  for (let cursor = 12; cursor + 8 <= buffer.length;) {
    const id = buffer.toString('ascii', cursor, cursor + 4)
    const size = buffer.readUInt32LE(cursor + 4)
    if (id === 'fmt ') {
      format = {
        channels: buffer.readUInt16LE(cursor + 10),
        sampleRate: buffer.readUInt32LE(cursor + 12),
        bitsPerSample: buffer.readUInt16LE(cursor + 22),
      }
    }
    if (id === 'data') dataBytes = size
    cursor += 8 + size + (size % 2)
  }
  return { ...format, dataBytes }
}

test('real Bandle stems render the same fixed excerpt on one output sample format', {
  skip: !process.env.GAME_ARCHIVE_ROOT,
}, async () => {
  const root = path.resolve(process.env.GAME_ARCHIVE_ROOT)
  const manifest = JSON.parse(await readFile(path.join(root, 'bandle-manifest.json'), 'utf8'))
  const track = manifest.tracks[0]
  assert.ok(track)
  assert.deepEqual(Object.keys(track.roles), BANDLE_ROLES)
  assert.equal(track.timeline.startTimeSpreadSeconds, 0)
  assert.equal(track.timeline.durationSpreadSeconds, 0)

  const output = await Promise.all(BANDLE_ROLES.map(async (role) => {
    const filename = path.join(root, track.roles[role].file)
    const buffer = await renderWavExcerpt(filename, BANDLE_EXCERPT_SECONDS, 12.345, 48_000)
    return wavInfo(buffer)
  }))
  assert.deepEqual(output, BANDLE_ROLES.map(() => ({
    channels: 1,
    sampleRate: 48_000,
    bitsPerSample: 16,
    dataBytes: BANDLE_EXCERPT_SECONDS * 48_000 * 2,
  })))
})
