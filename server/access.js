import express from 'express'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import { themeBootstrapScript } from '../shared/club-themes.mjs'
import { originAllowed, parseAllowedOrigins } from '../shared/origin-rules.mjs'
const hash = (value) => createHash('sha256').update(String(value)).digest()
const sessionSeconds = 14 * 24 * 60 * 60
const loginPage = `<!doctype html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Afterhours · Come on in</title>
<style>
:root{--club-bg:#1a1b26;--club-panel:#1f2230;--club-input:#0e0e14;--club-text:#c0caf5;--club-muted:#8b93b8;--club-accent:#9ece6a;--club-accent-ink:#0c0e10;--club-border:#414868;--club-focus:#daecc6}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:var(--club-bg);color:var(--club-text);font:16px system-ui,sans-serif}
main{box-sizing:border-box;width:min(360px,calc(100% - 32px));padding:35px;border:1px solid var(--club-border);border-radius:16px;background:var(--club-panel);box-shadow:0 25px 90px #0003}
small{letter-spacing:.15em;color:var(--club-accent)}h1{font-size:38px;letter-spacing:-.05em}p{color:var(--club-muted);line-height:1.6}
label{display:block;font-size:13px}input,button{box-sizing:border-box;width:100%;font:inherit;border-radius:8px;padding:13px;margin-top:12px}
input{background:var(--club-input);color:var(--club-text);border:1px solid var(--club-border)}
button{background:var(--club-accent);color:var(--club-accent-ink);border:0;font-weight:700;cursor:pointer}
button:focus-visible{outline:3px solid var(--club-focus);outline-offset:3px}
input:focus{outline:0;border-color:var(--club-accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--club-accent) 18%,transparent)}
main{animation:club-enter .5s cubic-bezier(.22,1,.36,1) both}
input,button{transition:background-color .2s,transform .2s,box-shadow .2s,border-color .2s}
button:hover{filter:brightness(1.08)}button:active{transform:scale(.98)}
@keyframes club-enter{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
@media(max-width:600px){body{padding:16px}main{width:100%;padding:24px}h1{font-size:32px}input,button{min-height:48px;font-size:16px}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
<script>${themeBootstrapScript()}</script></head><body><main><small>✳ AFTERHOURS GAME CLUB</small><h1>Just our people.</h1><p>Enter the club password your host shared with you.</p><form method="post" action="/login"><label for="password">Club password</label><input type="password" id="password" name="password" autocomplete="current-password" required autofocus><button>Come on in →</button></form></main></body></html>`
export function safeReturn(value) {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  )
    return '/'
  try {
    const url = new URL(value, 'https://club.invalid')
    return url.origin === 'https://club.invalid' &&
      !['/login', '/logout'].includes(url.pathname)
      ? url.pathname + url.search
      : '/'
  } catch {
    return '/'
  }
}
const escape = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const validDisplayName = (value) =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= 20 &&
  value === value.trim()
const defaultLoginMessage = 'Enter the club password your host shared with you.'
const page = (next, message = defaultLoginMessage) =>
  loginPage
    .replace(
      '<label for="password">Club password</label>',
      `<input type="hidden" name="next" value="${escape(safeReturn(next))}"><label for="username">Display name</label><input type="text" id="username" name="username" maxlength="20" autocomplete="nickname" required><label for="password">Club password</label>`,
    )
    .replace(defaultLoginMessage, escape(message))
export function createAccessGate({
  password = process.env.CLUB_PASSWORD,
  production = process.env.NODE_ENV === 'production',
  sessionFile = process.env.CLUB_SESSION_FILE || resolve('.club-sessions.json'),
  now = Date.now,
} = {}) {
  if (production && (!password || password.length < 12))
    throw Error(
      'Set CLUB_PASSWORD to at least 12 characters before starting the private production site.',
    )
  const required = Boolean(password),
    expected = hash(password || ''),
    attempts = new Map(),
    sessionRevoked = new Set(),
    router = express.Router()
  let sessions = new Map()
  if (required) {
    try {
      const saved = JSON.parse(readFileSync(sessionFile, 'utf8'))
      if (!Array.isArray(saved) || !saved.every(
        (entry) => Array.isArray(entry) && (entry.length === 2 || entry.length === 3) &&
          typeof entry[0] === 'string' && /^[a-f0-9]{64}$/.test(entry[0]) &&
          Number.isSafeInteger(entry[1]) &&
          (entry.length === 2 || validDisplayName(entry[2])),
      )) throw Error('Invalid session file')
      sessions = new Map(
        saved
          .filter(([, expiresAt, username]) => typeof username === 'string' && expiresAt > now())
          .map(([key, expiresAt, username]) => [key, { expiresAt, username }]),
      )
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  const sessionKey = (token) => createHmac('sha256', password).update(token).digest('hex')
  function saveSessions(next) {
    const temporary = `${sessionFile}.${randomBytes(8).toString('hex')}.tmp`
    try {
      writeFileSync(
        temporary,
        JSON.stringify([...next].map(([key, { expiresAt, username }]) => [key, expiresAt, username])),
        { mode: 0o600, flag: 'wx' },
      )
      renameSync(temporary, sessionFile)
    } catch (error) {
      try { unlinkSync(temporary) } catch {}
      throw error
    }
    sessions = next
  }
  const cookie = (req) =>
    String(req.headers.cookie || '')
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('club_session='))
      ?.slice(13)
  function sessionHandle(req) {
    const token = cookie(req)
    return required && token ? sessionKey(token) : null
  }
  function activeSession(key) {
    const session = key && sessions.get(key)
    if (!session) return false
    if (session.expiresAt <= now()) {
      sessions.delete(key)
      return false
    }
    return true
  }
  function usernameForSession(key) {
    return activeSession(key) ? sessions.get(key).username : null
  }
  function authorized(req) {
    return !required || activeSession(sessionHandle(req))
  }
  function onSessionRevoked(listener) {
    sessionRevoked.add(listener)
    return () => sessionRevoked.delete(listener)
  }
  function sameOrigin(req) {
    if (!req.headers.origin) return true
    try {
      const configured = parseAllowedOrigins(process.env.CLIENT_ORIGIN)
      if (new URL(req.headers.origin).host === req.headers.host) return true
      return originAllowed(req.headers.origin, configured)
    } catch {
      return false
    }
  }
  router.get('/api/access', (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    const username = required ? usernameForSession(sessionHandle(req)) : null
    const authenticated = !required || username !== null
    res
      .status(authenticated ? 200 : 401)
      .json(username === null ? { authenticated } : { authenticated, username })
  })
  router.get('/health', (_req, res) => res.json({ ok: true }))
  router.get('/login', (req, res) =>
    authorized(req)
      ? res.redirect(safeReturn(req.query.next))
      : res.type('html').send(page(req.query.next)),
  )
  router.post('/login', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
    if (!sameOrigin(req)) return res.status(403).send('Open the club sign-in page to continue.')
    const ip = req.socket.remoteAddress,
      time = now(),
      previous = attempts.get(ip),
      entry = previous && time - previous.since < 300000 ? previous : { since: time, count: 0 }
    if (entry.count >= 20)
      return res.status(429).send('Too many attempts. Try again in five minutes.')
    entry.count++
    attempts.set(ip, entry)
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : ''
    if (!validDisplayName(username))
      return res
        .status(400)
        .type('html')
        .send(page(req.body?.next, 'Enter a display name between 1 and 20 characters.'))
    if (!required || !timingSafeEqual(hash(req.body?.password || ''), expected))
      return res
        .status(401)
        .type('html')
        .send(page(req.body?.next, 'That password didn’t match. Try again, or check with your host.'))
    attempts.delete(ip)
    const token = randomBytes(32).toString('hex')
    const next = new Map([...sessions].filter(([, session]) => session.expiresAt > time))
    next.set(sessionKey(token), { expiresAt: time + sessionSeconds * 1000, username })
    saveSessions(next)
    res.setHeader(
      'Set-Cookie',
      `club_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionSeconds}${production ? '; Secure' : ''}`,
    )
    res.redirect(303, safeReturn(req.body?.next))
  })
  router.post('/logout', (req, res) => {
    if (!sameOrigin(req)) return res.status(403).end()
    const token = cookie(req)
    if (token && required) {
      const next = new Map(sessions)
      const key = sessionKey(token)
      next.delete(key)
      saveSessions(next)
      for (const listener of sessionRevoked) listener(key)
    }
    res.setHeader('Set-Cookie', 'club_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
    res.redirect(303, '/login')
  })
  router.use((req, res, next) => {
    // A CORS preflight carries no cookies by design; the protected request still
    // passes through the normal session check before any private data is served.
    if (req.method === 'OPTIONS') return next()
    if (authorized(req)) return next()
    res.setHeader('Cache-Control', 'no-store')
    if (req.path.startsWith('/api/'))
      res.status(401).json({ error: 'Sign in to the private club to continue.' })
    else
      res.redirect(
        303,
        req.originalUrl === '/'
          ? '/login'
          : '/login?next=' + encodeURIComponent(req.originalUrl),
      )
  })
  return {
    middleware: router,
    authorized,
    required,
    sessionHandle,
    activeSession,
    usernameForSession,
    onSessionRevoked,
  }
}
