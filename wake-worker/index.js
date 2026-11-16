const cooldown = 120000
const windowMs = 24 * 60 * 60 * 1000
const dailyLimit = 48
const dispatchUrl = 'https://api.github.com/repos/Asumdoud/Game-Website/actions/workflows/wake-backend.yml/dispatches'

function result(state, status = 200) {
  return Response.json({ state }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export class WakeCoordinator {
  constructor(ctx, env) {
    this.storage = ctx.storage.kv
    this.env = env
  }

  async fetch(request) {
    if (request.method !== 'POST') return result('error', 405)
    if (!this.env.GITHUB_WAKE_TOKEN) {
      console.error('Wake dispatch token is not configured')
      return result('error', 503)
    }

    const now = Date.now()
    const previous = this.storage.get('dispatch') || { attempts: [] }
    const attempts = previous.attempts.filter((time) => time > now - windowMs)
    const last = attempts.at(-1)
    if (last !== undefined && now - last < cooldown)
      return previous.state === 'error' ? result('error', 503) : result('waiting')
    if (attempts.length >= dailyLimit) return result('limited', 429)

    attempts.push(now)
    this.storage.put('dispatch', { attempts, state: 'pending', current: now })
    let state = 'error'
    try {
      const response = await fetch(dispatchUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.env.GITHUB_WAKE_TOKEN}`,
          'Content-Type': 'application/json',
          'User-Agent': 'game-club-wake',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify({ ref: 'main' }),
        signal: AbortSignal.timeout(10000),
      })
      if (response.ok) state = 'waiting'
      else console.error('Wake dispatch failed with HTTP status', response.status)
    } catch (error) {
      console.error('Wake dispatch request failed', error instanceof Error ? error.name : 'unknown error')
    }
    const current = this.storage.get('dispatch')
    if (current.current === now) this.storage.put('dispatch', { ...current, state })
    return state === 'error' ? result('error', 503) : result('waiting')
  }
}

export default {
  fetch() {
    return new Response('Not found', { status: 404 })
  },
}
