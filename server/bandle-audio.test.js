import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { BandleAudioEngine, resolveBandleClipUrls } from '../client/src/games/bandle-audio.js'

class FakeSource {
  constructor(context) {
    this.context = context
    this.stopped = false
    this.gainValue = null
  }
  connect(node) { this.connectedTo = node }
  disconnect() { this.disconnected = true }
  start(when, offset) {
    this.when = when
    this.offset = offset
    this.context.sources.push(this)
  }
  stop() { this.stopped = true }
}

class FakeContext {
  constructor() {
    this.currentTime = 0
    this.state = 'running'
    this.destination = {}
    this.sources = []
  }
  async resume() { this.state = 'running' }
  async close() { this.state = 'closed' }
  async decodeAudioData(data) {
    const role = new TextDecoder().decode(data)
    const channel = new Float32Array(12 * 48000)
    const markerFrame = 19_200
    channel[markerFrame] = 0.9
    return {
      role,
      duration: 12,
      sampleRate: 48_000,
      markerFrame,
      getChannelData: () => channel,
    }
  }
  createBuffer(channelCount, frameCount, sampleRate) {
    const channels = Array.from({ length: channelCount }, () => new Float32Array(frameCount))
    return {
      numberOfChannels: channelCount,
      length: frameCount,
      sampleRate,
      duration: frameCount / sampleRate,
      getChannelData: (channel) => channels[channel],
    }
  }
  createBufferSource() { return new FakeSource(this) }
  createGain() {
    return { gain: { value: 1 }, connect() {}, disconnect() {} }
  }
}

const markerTime = (source) => source.when + source.buffer.markerFrame / source.buffer.sampleRate - source.offset

test('relative Bandle clips resolve against the configured game server', () => {
  assert.deepEqual(
    resolveBandleClipUrls({ drums: '/api/bandle/clip/secret' }, 'http://localhost:3001'),
    { drums: 'http://localhost:3001/api/bandle/clip/secret' },
  )
})

function pcm16Wav(samples, sampleRate = 8000) {
  const bytes = Buffer.alloc(44 + samples.length * 2)
  bytes.write('RIFF', 0)
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(sampleRate, 24)
  bytes.writeUInt32LE(sampleRate * 2, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((sample, index) => bytes.writeInt16LE(sample, 44 + index * 2))
  return bytes
}

test('default fetch keeps the browser global receiver when loading a private excerpt', async () => {
  const originalFetch = globalThis.fetch
  const receivers = []
  globalThis.fetch = function fetchStub(url) {
    receivers.push(this)
    return Promise.resolve({
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode(url.split('/').at(-1)).buffer,
    })
  }
  const context = new FakeContext()
  const engine = new BandleAudioEngine({ contextFactory: () => context })
  engine.urls = { drums: '/clip/drums' }
  try {
    const buffer = await engine._buffer('drums')
    assert.equal(buffer.role, 'drums')
    assert.deepEqual(receivers, [globalThis])
  } finally {
    globalThis.fetch = originalFetch
    await engine.close()
  }
})

test('PCM WAV fallback decodes samples when a browser rejects decodeAudioData', async () => {
  const context = new FakeContext()
  context.decodeAudioData = async () => { throw Error('Decoding failed') }
  const wav = pcm16Wav([-32768, 16384, 32767])
  const sourceBytes = wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength)
  const crossRealmBytes = runInNewContext(`(() => {
    const copy = new ArrayBuffer(source.byteLength)
    new Uint8Array(copy).set(new Uint8Array(source))
    return copy
  })()`, { source: sourceBytes })
  assert.equal(crossRealmBytes instanceof ArrayBuffer, false)
  const engine = new BandleAudioEngine({
    contextFactory: () => context,
    fetcher: async () => ({
      ok: true,
      arrayBuffer: async () => crossRealmBytes,
    }),
  })
  engine.urls = { drums: '/clip/drums' }
  try {
    const buffer = await engine._buffer('drums')
    assert.equal(buffer.sampleRate, 8000)
    assert.equal(buffer.length, 3)
    assert.deepEqual([...buffer.getChannelData(0)], [-1, 0.5, 32767 / 32768])
  } finally {
    await engine.close()
  }
})

test('layered stems share one sample timeline across reveal, pause, resume and seek', async () => {
  const context = new FakeContext()
  const urls = Object.fromEntries(['drums', 'bass', 'guitar', 'piano'].map((role) => [role, `/clip/${role}`]))
  const engine = new BandleAudioEngine({
    contextFactory: () => context,
    fetcher: async (url) => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(url.split('/').at(-1)).buffer }),
  })
  await engine.updateSources(urls, ['drums'], 'layered')
  await engine.start(['drums'], 0)
  const drums = engine.sources.get('drums')
  assert.ok(Math.abs(drums.buffer.getChannelData(0)[drums.buffer.markerFrame] - 0.9) < 1e-6)
  assert.equal(drums._bandleGain.gain.value, 0.12)

  context.currentTime = 3.25
  await engine.updateSources(urls, ['drums', 'bass'], 'layered')
  const bass = engine.sources.get('bass')
  assert.ok(Math.abs(markerTime(drums) - markerTime(bass)) < 1e-9)
  assert.equal(engine.getPosition(), 3.22)

  context.currentTime = 4.11
  engine.pause()
  assert.ok(Math.abs(engine.position - 4.08) < 1e-9)
  assert.ok(drums.stopped && bass.stopped)
  await engine.play()
  let resumed = [...engine.sources.values()]
  assert.equal(resumed.length, 2)
  assert.ok(Math.abs(markerTime(resumed[0]) - markerTime(resumed[1])) < 1e-9)
  assert.ok(resumed.every((source) => Math.abs(source.offset - 4.08) < 1e-9))

  context.currentTime = 6
  await engine.seek(2.5)
  const sought = [...engine.sources.values()]
  assert.equal(sought.length, 2)
  assert.ok(sought.every((source) => Math.abs(source.offset - 2.5) < 1e-9))
  assert.ok(Math.abs(markerTime(sought[0]) - markerTime(sought[1])) < 1e-9)

  const layeredSources = [...engine.sources.values()]
  await engine.updateSources(urls, ['guitar'], 'one-at-a-time')
  assert.ok(layeredSources.every((source) => source.stopped))
  assert.deepEqual([...engine.sources.keys()], ['guitar'])
  const guitar = engine.sources.get('guitar')
  await engine.updateSources(urls, ['piano'], 'one-at-a-time')
  assert.ok(guitar.stopped)
  assert.deepEqual([...engine.sources.keys()], ['piano'])
  assert.equal(engine.position, 0)
  await engine.close()
})

test('a newly revealed layer joins at the current sample position after playback is paused', async () => {
  const context = new FakeContext()
  const urls = { drums: '/clip/drums', bass: '/clip/bass' }
  const engine = new BandleAudioEngine({
    contextFactory: () => context,
    fetcher: async (url) => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(url.split('/').at(-1)).buffer }),
  })
  await engine.updateSources(urls, ['drums'], 'layered')
  await engine.start(['drums'], 0)
  context.currentTime = 2.4
  engine.pause()
  await engine.updateSources(urls, ['drums', 'bass'], 'layered')
  assert.equal(engine.sources.size, 0)
  assert.equal(engine.position, 2.37)
  await engine.play()
  const sources = [...engine.sources.values()]
  assert.equal(sources.length, 2)
  assert.ok(sources.every((source) => Math.abs(source.offset - 2.37) < 1e-9))
  assert.ok(Math.abs(markerTime(sources[0]) - markerTime(sources[1])) < 1e-9)
  await engine.close()
})
