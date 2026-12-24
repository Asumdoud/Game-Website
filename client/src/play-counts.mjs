function getDefaultServerUrl() {
  const env = import.meta.env || {}
  if (env.VITE_SERVER_URL) return env.VITE_SERVER_URL
  if (env.PROD && typeof location !== 'undefined') return location.origin
  return 'http://localhost:3001'
}

export function createPlayEventId() {
  return globalThis.crypto.randomUUID()
}

export async function reportPlayStart({
  serverUrl = getDefaultServerUrl(),
  gameId,
  eventId,
  fetchImpl = globalThis.fetch,
}) {
  try {
    const response = await fetchImpl(
      `${serverUrl}/api/play-counts/${encodeURIComponent(gameId)}/start`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId }),
      },
    )
    return response.ok ? (await response.json()).count : null
  } catch {
    return null
  }
}
