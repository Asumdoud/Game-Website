import { spawn } from 'node:child_process'
import { stat } from 'node:fs/promises'

const MAX_CACHE_BYTES = 64 * 1024 * 1024
const cache = new Map()
const pending = new Map()
let cacheBytes = 0

function remember(key, buffer) {
  if (buffer.length > MAX_CACHE_BYTES) return buffer
  while (cacheBytes + buffer.length > MAX_CACHE_BYTES && cache.size) {
    const oldestKey = cache.keys().next().value
    cacheBytes -= cache.get(oldestKey).length
    cache.delete(oldestKey)
  }
  cache.set(key, buffer)
  cacheBytes += buffer.length
  return buffer
}

function runFfmpeg(file, seconds, offset, sampleRate) {
  return new Promise((resolve, reject) => {
    const args = [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-ss', String(offset), '-i', file,
      '-map', '0:a:0', '-vn', '-t', String(seconds), '-ac', '1', '-ar', String(sampleRate),
      '-c:a', 'pcm_s16le', '-f', 's16le', 'pipe:1',
    ]
    const child = spawn(process.env.FFMPEG_PATH || 'ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks = []
    let bytes = 0
    let errorText = ''
    let settled = false
    const timeout = setTimeout(() => child.kill('SIGKILL'), 120_000)
    const finish = (error, output) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      if (error) reject(error)
      else resolve(output)
    }
    child.stdout.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes > 8 * 1024 * 1024) {
        child.kill('SIGKILL')
        finish(Error('Rendered excerpt exceeded its size limit.'))
        return
      }
      chunks.push(chunk)
    })
    child.stderr.on('data', (chunk) => {
      if (errorText.length < 4000) errorText += chunk.toString()
    })
    child.once('error', (error) => finish(Error(`Audio renderer could not start: ${error.message}`)))
    child.once('close', (code) => {
      if (code !== 0) return finish(Error(errorText.trim() || `Audio renderer exited with code ${code}.`))
      const samples = Buffer.concat(chunks)
      if (!samples.length || samples.length % 2)
        return finish(Error('Audio renderer returned an empty or incomplete excerpt.'))
      const output = Buffer.allocUnsafe(44 + samples.length)
      output.write('RIFF', 0)
      output.writeUInt32LE(output.length - 8, 4)
      output.write('WAVEfmt ', 8)
      output.writeUInt32LE(16, 16)
      output.writeUInt16LE(1, 20)
      output.writeUInt16LE(1, 22)
      output.writeUInt32LE(sampleRate, 24)
      output.writeUInt32LE(sampleRate * 2, 28)
      output.writeUInt16LE(2, 32)
      output.writeUInt16LE(16, 34)
      output.write('data', 36)
      output.writeUInt32LE(samples.length, 40)
      samples.copy(output, 44)
      finish(null, output)
    })
  })
}

export async function renderWavExcerpt(file, seconds, offset = 0, sampleRate = 22050) {
  const duration = Number(seconds), start = Number(offset)
  if (!Number.isFinite(duration) || duration < 0.1 || duration > 30 || !Number.isFinite(start) || start < 0)
    throw Error('Invalid excerpt time.')
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000)
    throw Error('Invalid excerpt sample rate.')
  const details = await stat(file)
  if (!details.isFile()) throw Error('Recording not found.')
  const key = `${file}:${details.size}:${details.mtimeMs}:${duration}:${start}:${sampleRate}`
  if (cache.has(key)) {
    const value = cache.get(key)
    cache.delete(key)
    cache.set(key, value)
    return value
  }
  if (pending.has(key)) return pending.get(key)
  const task = runFfmpeg(file, duration, start, sampleRate).then((buffer) => remember(key, buffer))
  pending.set(key, task)
  try {
    return await task
  } finally {
    pending.delete(key)
  }
}
