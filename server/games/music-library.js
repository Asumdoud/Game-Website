import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const defaultPrivateDirectory = fileURLToPath(new URL('../../private-media', import.meta.url))
const normalize = (value) => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

export function safeArchivePath(root, relative) {
  if (typeof relative !== 'string' || !relative || relative.includes('\\') || relative.includes('\0'))
    throw Error('Invalid media path.')
  const parts = relative.split('/')
  if (parts.some((part) => !part || part === '.' || part === '..')) throw Error('Invalid media path.')
  const resolvedRoot = path.resolve(root)
  const resolved = path.resolve(resolvedRoot, ...parts)
  if (!resolved.startsWith(`${resolvedRoot}${path.sep}`)) throw Error('Invalid media path.')
  return resolved
}

export function loadMusicLibrary({
  privateDirectory = defaultPrivateDirectory,
  archiveDirectory = process.env.GAME_ARCHIVE_ROOT || '',
} = {}) {
  const privateManifest = readJson(path.join(privateDirectory, 'manifest.json'), { tracks: [] })
  const privateMetadata = readJson(path.join(privateDirectory, 'songless-metadata.json'), { tracks: [] })
  const privateMetadataById = new Map(privateMetadata.tracks.map((track) => [track.id, track]))
  const tracks = privateManifest.tracks.map((track) => {
    const suffix = path.extname(track.file || '').toLowerCase()
    return {
      ...privateMetadataById.get(track.id),
      ...track,
      source: 'private',
      root: privateDirectory,
      file: track.file,
      contentType: suffix === '.wav' ? 'audio/wav' : suffix === '.opus' || suffix === '.ogg' ? 'audio/ogg' : 'audio/mpeg',
      year: privateMetadataById.get(track.id)?.year ?? null,
      genres: privateMetadataById.get(track.id)?.genres || [],
      cleanVerified: privateMetadataById.get(track.id)?.cleanVerified === true,
      hit: privateMetadataById.get(track.id)?.hit === true,
      difficulty: Number.isFinite(privateMetadataById.get(track.id)?.difficulty) ? privateMetadataById.get(track.id).difficulty : 3,
    }
  })

  if (!archiveDirectory) return tracks
  const archiveManifest = readJson(path.join(archiveDirectory, 'archive-manifest.json'), { tracks: [] })
  const hashes = new Set(tracks.map((track) => track.sha256).filter(Boolean))
  const titleArtists = new Set(
    tracks.filter((track) => track.name && track.artist).map((track) => `${normalize(track.name)}:${normalize(track.artist)}`),
  )
  for (const track of archiveManifest.tracks) {
    const pair = `${normalize(track.name)}:${normalize(track.artist)}`
    if ((track.sha256 && hashes.has(track.sha256)) || titleArtists.has(pair)) continue
    hashes.add(track.sha256)
    titleArtists.add(pair)
    tracks.push({
      ...track,
      source: 'archive',
      root: archiveDirectory,
      year: Number.isInteger(track.year) ? track.year : null,
      genres: Array.isArray(track.genres) ? track.genres : [],
      cleanVerified: track.cleanVerified === true,
      hit: track.hit === true,
      difficulty: Number.isFinite(track.difficulty) ? track.difficulty : 3,
    })
  }
  return tracks
}

export function resolveMusicPath(track) {
  if (!track || typeof track.file !== 'string') throw Error('Recording not found.')
  if (track.source === 'private') {
    if (path.basename(track.file) !== track.file || track.file.includes('\\')) throw Error('Invalid media path.')
    return path.join(track.root, 'audio', track.file)
  }
  if (track.source !== 'archive') throw Error('Invalid media source.')
  return safeArchivePath(track.root, track.file)
}

export const defaultMusicLibrary = loadMusicLibrary()
