import { BANDLE_EXCERPT_SECONDS } from '../../../shared/bandle-rules.mjs'

const HEADROOM_PER_STEM = 0.12
const START_LEAD_SECONDS = 0.03
const LAYER_LEAD_SECONDS = 0.02

export function resolveBandleClipUrls(clips, baseUrl) {
  return Object.fromEntries(Object.entries(clips || {}).map(([role, url]) => [role, new URL(url, baseUrl).href]))
}

function decodePcm16Wav(context, bytes) {
  if (!bytes || typeof bytes.byteLength !== 'number' || bytes.byteLength < 44) return null
  let view
  try { view = new DataView(bytes) } catch { return null }
  const text = (offset, length) => String.fromCharCode(...new Uint8Array(bytes, offset, length))
  if (text(0, 4) !== 'RIFF' || text(8, 4) !== 'WAVE') return null

  let format = null
  let sampleData = null
  for (let cursor = 12; cursor + 8 <= view.byteLength;) {
    const id = text(cursor, 4)
    const size = view.getUint32(cursor + 4, true)
    const start = cursor + 8
    const end = start + size
    if (end > view.byteLength) return null
    if (id === 'fmt ') {
      if (size < 16) return null
      format = {
        encoding: view.getUint16(start, true),
        channels: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true),
        blockAlign: view.getUint16(start + 12, true),
        bits: view.getUint16(start + 14, true),
      }
    }
    if (id === 'data') sampleData = { start, size }
    cursor = end + (size % 2)
  }
  if (!format || !sampleData || format.encoding !== 1 || format.bits !== 16 ||
      format.channels < 1 || format.channels > 2 || format.sampleRate < 8000 ||
      format.sampleRate > 96000 || format.blockAlign !== format.channels * 2 ||
      sampleData.size % format.blockAlign !== 0) return null

  const frames = sampleData.size / format.blockAlign
  if (!frames) return null
  const output = context.createBuffer(format.channels, frames, format.sampleRate)
  for (let channel = 0; channel < format.channels; channel++) {
    const destination = output.getChannelData(channel)
    for (let frame = 0; frame < frames; frame++) {
      const offset = sampleData.start + frame * format.blockAlign + channel * 2
      destination[frame] = view.getInt16(offset, true) / 32768
    }
  }
  return output
}

export class BandleAudioEngine {
  constructor({ contextFactory, fetcher, onState = () => {} } = {}) {
    this.contextFactory = contextFactory || (() => {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Context) throw Error('Web Audio is not available in this browser.')
      return new Context()
    })
    // Keep the browser Window receiver intact; Safari rejects a detached fetch().
    this.fetcher = fetcher || ((...args) => globalThis.fetch(...args))
    this.onState = onState
    this.context = null
    this.urls = {}
    this.roles = []
    this.mode = 'layered'
    this.buffers = new Map()
    this.sources = new Map()
    this.anchor = null
    this.position = 0
    this.playing = false
    this.loading = false
    this.error = ''
    this.generation = 0
  }

  _emit() {
    this.onState({
      playing: this.playing,
      loading: this.loading,
      position: this.getPosition(),
      duration: BANDLE_EXCERPT_SECONDS,
      error: this.error,
      activeRoles: [...this.sources.keys()],
    })
  }

  async _context() {
    if (!this.context) this.context = this.contextFactory()
    if (this.context.state === 'suspended') await this.context.resume()
    return this.context
  }

  async _buffer(role) {
    if (this.buffers.has(role)) return this.buffers.get(role)
    const url = this.urls[role]
    if (!url) throw Error(`The ${role} excerpt is not available yet.`)
    const response = await this.fetcher(url, { credentials: 'include', cache: 'no-store' })
    if (!response.ok) throw Error('The private excerpt could not be loaded. Check your sign-in and try again.')
    const context = await this._context()
    const bytes = await response.arrayBuffer()
    let decoded
    try {
      decoded = await context.decodeAudioData(bytes.slice(0))
    } catch (error) {
      decoded = decodePcm16Wav(context, bytes)
      if (!decoded) throw error
    }
    this.buffers.set(role, decoded)
    return decoded
  }

  _stopSources(roles = [...this.sources.keys()]) {
    for (const role of roles) {
      const source = this.sources.get(role)
      if (!source) continue
      this.sources.delete(role)
      try { source.stop() } catch {}
      try { source.disconnect() } catch {}
      try { source._bandleGain?.disconnect() } catch {}
    }
  }

  _schedule(role, when, offset) {
    const buffer = this.buffers.get(role)
    if (!buffer || offset >= buffer.duration) return null
    const source = this.context.createBufferSource()
    const gain = this.context.createGain()
    gain.gain.value = HEADROOM_PER_STEM
    source.buffer = buffer
    source.connect(gain)
    gain.connect(this.context.destination)
    source._bandleGain = gain
    source.onended = () => {
      if (this.sources.get(role) !== source) return
      this.sources.delete(role)
      try { source.disconnect() } catch {}
      try { gain.disconnect() } catch {}
      if (this.playing && this.getPosition() >= BANDLE_EXCERPT_SECONDS) {
        this.position = BANDLE_EXCERPT_SECONDS
        this.playing = false
        this.anchor = null
        this._stopSources()
        this._emit()
      }
    }
    source.start(when, offset)
    this.sources.set(role, source)
    return source
  }

  getPosition() {
    if (!this.playing || !this.context || this.anchor === null) return this.position
    return Math.max(0, Math.min(BANDLE_EXCERPT_SECONDS, this.context.currentTime - this.anchor))
  }

  async start(roles = this.roles, position = this.position) {
    const selected = [...new Set(roles)]
    if (!selected.length) return
    const generation = ++this.generation
    this.roles = selected
    this.loading = true
    this.error = ''
    this._emit()
    try {
      const context = await this._context()
      await Promise.all(selected.map((role) => this._buffer(role)))
      await Promise.all(this.roles.map((role) => this._buffer(role)))
      if (generation !== this.generation) return
      this._stopSources()
      const activeRoles = [...this.roles]
      this.position = Math.max(0, Math.min(BANDLE_EXCERPT_SECONDS, position))
      if (this.position >= BANDLE_EXCERPT_SECONDS) {
        this.playing = false
        this.anchor = null
        return
      }
      this.playing = true
      const when = context.currentTime + START_LEAD_SECONDS
      this.anchor = when - this.position
      for (const role of activeRoles) this._schedule(role, when, this.position)
    } catch (error) {
      if (generation === this.generation) {
        this.error = error.message
        this.playing = false
        this.anchor = null
      }
      throw error
    } finally {
      if (generation === this.generation) {
        this.loading = false
        this._emit()
      }
    }
  }

  async play() {
    if (this.playing || this.loading) return
    return this.start(this.roles, this.position)
  }

  pause() {
    if (this.playing) this.position = this.getPosition()
    this.playing = false
    this.anchor = null
    this.generation++
    this._stopSources()
    this._emit()
  }

  async seek(value) {
    const wasPlaying = this.playing
    const target = Math.max(0, Math.min(BANDLE_EXCERPT_SECONDS, Number(value) || 0))
    if (wasPlaying) this.pause()
    this.position = target
    if (wasPlaying && target < BANDLE_EXCERPT_SECONDS) await this.start(this.roles, target)
    else this._emit()
  }

  async replay() {
    this.position = 0
    return this.start(this.roles, 0)
  }

  async updateSources(urls, roles, mode) {
    const selected = [...new Set(roles)]
    const previous = this.roles
    const changed = selected.join(',') !== previous.join(',') || mode !== this.mode
    this.urls = { ...urls }
    if (!changed) return
    const wasPlaying = this.playing
    if (mode === 'one-at-a-time') {
      this.generation++
      this.playing = false
      this.anchor = null
      this._stopSources()
      this.mode = mode
      this.roles = selected
      this.position = 0
      this.loading = false
      this._emit()
      await Promise.all(selected.map((role) => this._buffer(role)))
      if (wasPlaying) await this.start(selected, 0)
      return
    }

    this.mode = mode
    this.roles = selected
    const removed = previous.filter((role) => !selected.includes(role))
    this._stopSources(removed)
    const added = selected.filter((role) => !previous.includes(role))
    if (!added.length) return
    const generation = this.generation
    try {
      await Promise.all(added.map((role) => this._buffer(role)))
      if (generation !== this.generation || !this.playing) return
      const position = this.getPosition()
      const when = this.context.currentTime + LAYER_LEAD_SECONDS
      const offset = Math.min(BANDLE_EXCERPT_SECONDS, position + LAYER_LEAD_SECONDS)
      for (const role of added) {
        if (this.roles.includes(role)) this._schedule(role, when, offset)
      }
    } catch (error) {
      this.error = error.message
    }
    this._emit()
  }

  reset() {
    this.generation++
    this.playing = false
    this.loading = false
    this.position = 0
    this.anchor = null
    this.roles = []
    this.urls = {}
    this.buffers.clear()
    this._stopSources()
    this.error = ''
    this._emit()
  }

  async close() {
    this.reset()
    if (this.context && this.context.state !== 'closed') await this.context.close()
    this.context = null
  }
}
