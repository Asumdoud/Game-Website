// Cloudflare Pages hosts the frontend. The Node/WebSocket host can be any HTTPS origin.
// Keep cookies on the Pages origin by forwarding authenticated API/audio/socket requests.
import { themeBootstrapScript } from '../shared/club-themes.mjs'

const startupPath = '/__club/startup-status'
const wakePath = '/__club/wake'
function startupPage(backend, serverWake) {
  const wakeUrl = JSON.stringify(new URL('/health', backend).href).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Starting the club</title>
<style>
 :root{--club-bg:#1a1b26;--club-panel:#1f2230;--club-raised:#24283b;--club-input:#0e0e14;--club-text:#c0caf5;--club-muted:#8b93b8;--club-accent:#9ece6a;--club-accent-ink:#0c0e10;--club-border:#414868;--club-focus:#daecc6}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:var(--club-bg);color:var(--club-text);font:16px system-ui,sans-serif}
main{box-sizing:border-box;width:min(430px,calc(100% - 32px));padding:35px;border:1px solid var(--club-border);border-radius:16px;background:var(--club-panel);box-shadow:0 25px 90px #0003}
small{letter-spacing:.15em;color:var(--club-accent)}h1{font-size:32px;letter-spacing:-.05em}p{color:var(--club-muted);line-height:1.6}
button{min-height:48px;font:inherit;border:0;border-radius:8px;padding:13px 16px;background:var(--club-accent);color:var(--club-accent-ink);font-weight:700;cursor:pointer}
button:focus-visible{outline:3px solid var(--club-focus);outline-offset:4px}
@media(max-width:600px){body{padding:16px}main{width:100%;padding:24px}h1{font-size:28px}button{width:100%;font-size:16px}}
</style>
<script>${themeBootstrapScript()}</script></head><body><main><small>✳ AFTERHOURS GAME CLUB</small><h1 id="title">Waking up the club</h1>
<p id="message" role="status" aria-live="polite">The server is starting. This can take a minute or two; we'll bring you to sign-in when it's ready.</p>
<button id="retry" type="button" hidden>Try again</button>
<noscript><p>JavaScript is needed to check when the server is ready. Please reload this page in a minute.</p></noscript></main>
<script>
const message = document.getElementById('message'), title = document.getElementById('title'), retry = document.getElementById('retry')
let deadline, attempt = 0, session = 0, wakeController, wakeTimer, checkTimer, pausedUntil = 0, wakePaused = false
function stopWake() { attempt++; clearTimeout(wakeTimer); wakeController.abort() }
function failed(text) { title.textContent = 'The club is still unavailable'; message.textContent = text; retry.hidden = false; clearTimeout(checkTimer); stopWake() }
function scheduleCheck(currentSession, delay) {
  clearTimeout(checkTimer)
  checkTimer = setTimeout(() => check(currentSession), Math.max(0, Math.min(delay, deadline - Date.now())))
}
function rateLimited(response, currentSession) {
  const value = response.headers.get('Retry-After')
  const seconds = value && /^\\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now()
  pausedUntil = Math.max(pausedUntil, Date.now() + (Number.isFinite(seconds) ? Math.max(5000, seconds) : 60000))
  if (!wakePaused) { wakePaused = true; stopWake() }
  message.textContent = 'The hosting service is rate limiting startup requests. Waiting before trying again.'
  scheduleCheck(currentSession, pausedUntil - Date.now())
}
async function wake(currentAttempt) {
  if (currentAttempt !== attempt || !retry.hidden || Date.now() >= deadline) return
  const controller = new AbortController()
  wakeController = controller
  const timer = setTimeout(() => controller.abort(), Math.min(30000, deadline - Date.now()))
  try {
    await fetch(${wakeUrl}, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal })
  } catch {
    if (currentAttempt === attempt && retry.hidden && !controller.signal.aborted)
      message.textContent = 'Could not contact the server directly. Still checking for it; please try again or contact the club host if it does not start.'
  } finally { clearTimeout(timer) }
  if (currentAttempt === attempt && retry.hidden && Date.now() < deadline)
    wakeTimer = setTimeout(() => wake(currentAttempt), Math.min(10000, deadline - Date.now()))
}
async function requestServerWake(currentAttempt, currentSession) {
  const controller = new AbortController()
  wakeController = controller
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch('${wakePath}', { method: 'POST', cache: 'no-store', signal: controller.signal })
    const result = await response.json()
    if (currentAttempt !== attempt || !retry.hidden) return
    if (result.state === 'rate-limited')
      rateLimited(response, currentSession)
    else if (result.state === 'limited')
      message.textContent = 'The server wake limit has been reached. Please contact the club host.'
    else if (!response.ok || !['ready', 'waiting'].includes(result.state))
      message.textContent = 'The server wake request failed. Still checking; please contact the club host if it does not start.'
  } catch {
    if (currentAttempt === attempt && retry.hidden)
      message.textContent = 'The server wake request failed. Still checking; please contact the club host if it does not start.'
  } finally { clearTimeout(timer) }
}
async function check(currentSession) {
  if (currentSession !== session || !retry.hidden) return
  if (Date.now() >= deadline) { failed('The server did not start in time. Please try again or contact the club host.'); return }
  if (Date.now() < pausedUntil) { scheduleCheck(currentSession, pausedUntil - Date.now()); return }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.min(10000, deadline - Date.now()))
  try {
    const response = await fetch('${startupPath}', { cache: 'no-store', signal: controller.signal })
    const result = await response.json()
    if (currentSession !== session || !retry.hidden) return
    if (response.ok && result.state === 'ready') { clearTimeout(checkTimer); stopWake(); location.reload(); return }
    if (result.state === 'rate-limited') { rateLimited(response, currentSession); return }
    if (Date.now() < pausedUntil) { scheduleCheck(currentSession, pausedUntil - Date.now()); return }
    if (result.state !== 'waiting') { failed('The server reported an error. Please try again or contact the club host.'); return }
    if (wakePaused) {
      wakePaused = false
      message.textContent = 'The server is starting. This can take a minute or two; we will bring you to sign-in when it is ready.'
      if (${serverWake}) requestServerWake(attempt, currentSession)
      else wake(attempt)
    }
  } catch {
    // Network failures may clear while the backend starts.
  } finally { clearTimeout(timer) }
  if (currentSession === session && retry.hidden) scheduleCheck(currentSession, Math.max(5000, pausedUntil - Date.now()))
}
function start() {
  if (wakeController) stopWake()
  clearTimeout(checkTimer)
  const currentAttempt = ++attempt
  const currentSession = ++session
  wakePaused = Date.now() < pausedUntil
  retry.hidden = true
  title.textContent = 'Waking up the club'
  message.textContent = "The server is starting. This can take a minute or two; we'll bring you to sign-in when it's ready."
  deadline = Date.now() + 120000
  if (wakePaused)
    message.textContent = 'The hosting service is rate limiting startup requests. Waiting before trying again.'
  else if (${serverWake}) requestServerWake(currentAttempt, currentSession)
  else wake(currentAttempt)
  check(currentSession)
}
retry.addEventListener('click', start)
start()
</script></body></html>`
}

function waitingResponse(backend, serverWake) {
  return new Response(startupPage(backend, serverWake), {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '5' },
  })
}

function startupStatus(state, status) {
  return Response.json({ state }, { status, headers: { 'Cache-Control': 'no-store' } })
}

function rateLimitedStatus(response) {
  const headers = { 'Cache-Control': 'no-store' }
  const retryAfter = response.headers.get('Retry-After')
  if (retryAfter) headers['Retry-After'] = retryAfter
  return Response.json({ state: 'rate-limited' }, { status: 429, headers })
}

function keepPagesLocation(response, incoming, backend) {
  const location = response.headers.get('Location')
  if (!location) return response
  let target
  try {
    target = new URL(location, backend.origin)
  } catch {
    return response
  }
  if (target.origin !== backend.origin) return response
  const headers = new Headers(response.headers)
  headers.set('Location', incoming.origin + target.pathname + target.search + target.hash)
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export function createPagesHandler(fetcher = fetch) {
  return async function onRequest(context) {
    const { request, env } = context
    let backend
    try {
      backend = new URL(env.BACKEND_ORIGIN)
      if (
        backend.protocol !== 'https:' ||
        backend.username ||
        backend.password ||
        backend.pathname !== '/' ||
        backend.search ||
        backend.hash
      )
        throw Error()
    } catch {
      return new Response('The private club backend is not configured yet.', {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      })
    }
    const incoming = new URL(request.url)
    if (backend.origin === incoming.origin)
      return new Response('Backend must use a separate origin.', { status: 503 })
    const headers = new Headers(request.headers)
    headers.delete('host')
    const target = new URL(incoming.pathname + incoming.search, backend)
    const navigation =
      request.method === 'GET' && (request.headers.get('Accept') || '').includes('text/html')
    const proxy =
      ['/login', '/logout', '/health'].includes(incoming.pathname) ||
      incoming.pathname === '/openfront/launch' ||
      incoming.pathname.startsWith('/api/') ||
      incoming.pathname.startsWith('/socket.io/')
    try {
      if (incoming.pathname === wakePath) {
        if (request.method !== 'POST') return startupStatus('error', 405)
        if (request.headers.get('Origin') !== incoming.origin) return startupStatus('error', 403)
        if (!env.WAKE_COORDINATOR) return startupStatus('error', 503)
        try {
          const check = await fetcher(new Request(new URL('/api/access', backend), {
            headers: { Cookie: headers.get('Cookie') || '' },
            redirect: 'manual',
            signal: AbortSignal.timeout(8000),
          }))
          if (check.status === 429) return rateLimitedStatus(check)
          if (check.status === 401) return startupStatus('ready', 200)
          if (check.ok) {
            try {
              const access = await check.json()
              return access.authenticated === true ? startupStatus('ready', 200) : startupStatus('error', 502)
            } catch {
              return startupStatus('error', 502)
            }
          }
          if (check.status < 500) return startupStatus('error', 502)
        } catch {
          // A failed access check can indicate a sleeping backend.
        }
        try {
          const id = env.WAKE_COORDINATOR.idFromName('club')
          const response = await env.WAKE_COORDINATOR.get(id).fetch('https://wake.internal/', { method: 'POST' })
          const body = await response.json()
          if (body.state === 'waiting' && response.ok) return startupStatus('waiting', 200)
          if (body.state === 'limited' && response.status === 429) return startupStatus('limited', 429)
          console.error('Wake coordinator returned an error', response.status)
        } catch (error) {
          console.error('Wake coordinator request failed', error instanceof Error ? error.name : 'unknown error')
        }
        return startupStatus('error', 503)
      }
      if (incoming.pathname === startupPath && request.method === 'GET') {
        const check = await fetcher(
          new Request(new URL('/api/access', backend), {
            headers: { Cookie: headers.get('Cookie') || '' },
            redirect: 'manual',
            signal: AbortSignal.timeout(8000),
          }),
        )
        if (check.status === 429) return rateLimitedStatus(check)
        if (check.status === 401) return startupStatus('ready', 200)
        if (check.status >= 500) return startupStatus('waiting', 503)
        if (!check.ok) return startupStatus('error', 502)
        try {
          const status = await check.json()
          return status.authenticated === true ? startupStatus('ready', 200) : startupStatus('error', 502)
        } catch {
          return startupStatus('error', 502)
        }
      }
      if (proxy) {
        // Returning the upstream response preserves streaming audio, Set-Cookie, redirects
        // and the Workers Runtime WebSocket upgrade. Never follow a login redirect upstream.
        const response = await fetcher(
          new Request(target, {
            method: request.method,
            headers,
            body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
            redirect: 'manual',
            duplex: 'half',
            signal: incoming.pathname === '/login' && navigation ? AbortSignal.timeout(8000) : undefined,
          }),
        )
        if (incoming.pathname === '/login' && navigation && response.status >= 500)
          return waitingResponse(backend, Boolean(env.WAKE_COORDINATOR))
        return keepPagesLocation(response, incoming, backend)
      }
      const check = await fetcher(
        new Request(new URL('/api/access', backend), {
          headers: { Cookie: headers.get('Cookie') || '' },
          redirect: 'manual',
          signal: AbortSignal.timeout(8000),
        }),
      )
      if (check.status === 401)
        return new Response(null, {
          status: 303,
          headers: {
            Location:
              incoming.pathname + incoming.search === '/'
                ? '/login'
                : '/login?next=' + encodeURIComponent(incoming.pathname + incoming.search),
            'Cache-Control': 'no-store',
          },
        })
      if (!check.ok)
        return navigation ? waitingResponse(backend, Boolean(env.WAKE_COORDINATOR)) : new Response('The club sign-in service is unavailable.', {
          status: 503,
          headers: { 'Cache-Control': 'no-store' },
        })
      const status = await check.json()
      if (status.authenticated !== true) return new Response('The club sign-in service returned an invalid status.', {status:503,headers:{'Cache-Control':'no-store'}})
      const response = await context.next()
      const protectedResponse = new Response(response.body, response)
      protectedResponse.headers.set('Cache-Control', 'private, no-store')
      return protectedResponse
    } catch {
      if (incoming.pathname === startupPath && request.method === 'GET')
        return startupStatus('waiting', 503)
      if (navigation && (incoming.pathname === '/login' || !proxy)) return waitingResponse(backend, Boolean(env.WAKE_COORDINATOR))
      return new Response('The club backend is temporarily unavailable. Please try again.', {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      })
    }
  }
}
export const onRequest = createPagesHandler()
