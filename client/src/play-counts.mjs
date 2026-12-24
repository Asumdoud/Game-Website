function getDefaultServerUrl() {
  const env = import.meta.env || {}
  if (env.VITE_SERVER_URL) return env.VITE_SERVER_URL
  if (env.PROD && typeof location !== 'undefined') return location.origin
  return 'http://localhost:3001'
}

export function createPlayCountsReader({
  serverUrl = getDefaultServerUrl(),
  fetchImpl = globalThis.fetch,
} = {}) {
  let latestRequestId = 0

  return async function readPlayCounts() {
    const requestId = ++latestRequestId
    try {
      const response = await fetchImpl(`${serverUrl}/api/play-counts`, {
        credentials: 'include',
      })
      if (requestId !== latestRequestId) return undefined
      if (!response.ok) return null
      const payload = await response.json()
      if (requestId !== latestRequestId) return undefined
      const counts = payload?.counts
      if (
        !counts ||
        typeof counts !== 'object' ||
        Array.isArray(counts) ||
        Object.values(counts).some(
          (count) => !Number.isSafeInteger(count) || count < 0,
        )
      ) {
        return null
      }
      return counts
    } catch {
      return requestId === latestRequestId ? null : undefined
    }
  }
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
