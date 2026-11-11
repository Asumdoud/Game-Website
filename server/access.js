import express from 'express'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
const hash = (value) => createHash('sha256').update(String(value)).digest()
const loginPage = `<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Afterhours · Come on in</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#111018;color:#f5f2fb;font:16px system-ui,sans-serif}main{width:min(360px,80vw);padding:35px;border:1px solid #454052;border-radius:16px;background:#201d29}small{letter-spacing:.15em;color:#b89aff}h1{font-size:38px;letter-spacing:-.05em}p{color:#b2aabd;line-height:1.6}label{display:block;font-size:13px}input,button{box-sizing:border-box;width:100%;font:inherit;border-radius:8px;padding:13px;margin-top:12px}input{background:#16141e;color:white;border:1px solid #61556e}button{background:#b89aff;color:#211939;border:0;font-weight:700}a{color:#b89aff}</style><main><small>✳ AFTERHOURS GAME CLUB</small><h1>Just our people.</h1><p>Enter the club password your host shared with you.</p><form method="post" action="/login"><label for="password">Club password</label><input type="password" id="password" name="password" autocomplete="current-password" required autofocus><button>Come on in →</button></form></main></html>`
export function createAccessGate({
  password = process.env.CLUB_PASSWORD,
  production = process.env.NODE_ENV === 'production',
} = {}) {
  if (production && (!password || password.length < 12))
    throw Error(
      'Set CLUB_PASSWORD to at least 12 characters before starting the private production site.',
    )
  const required = Boolean(password),
    expected = hash(password || ''),
    sessions = new Map(),
    attempts = new Map(),
    router = express.Router()
  const cookie = (req) =>
    String(req.headers.cookie || '')
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('club_session='))
      ?.slice(13)
  function authorized(req) {
    if (!required) return true
    const token = cookie(req),
      expires = token && sessions.get(token)
    if (!expires) return false
    if (expires < Date.now()) {
      sessions.delete(token)
      return false
    }
    return true
  }
  function sameOrigin(req) {
    if (!req.headers.origin) return true
    try {
      return new URL(req.headers.origin).host === req.headers.host
    } catch {
      return false
    }
  }
  router.get('/health', (_req, res) => res.json({ ok: true }))
  router.get('/login', (req, res) =>
    authorized(req) ? res.redirect('/') : res.type('html').send(loginPage),
  )
  router.post('/login', express.urlencoded({ extended: false, limit: '2kb' }), (req, res) => {
    if (!sameOrigin(req)) return res.status(403).send('Open the club sign-in page to continue.')
    const ip = req.socket.remoteAddress,
      now = Date.now(),
      previous = attempts.get(ip),
      entry = previous && now - previous.since < 300000 ? previous : { since: now, count: 0 }
    if (entry.count >= 20)
      return res.status(429).send('Too many attempts. Try again in five minutes.')
    entry.count++
    attempts.set(ip, entry)
    if (!required || !timingSafeEqual(hash(req.body?.password || ''), expected))
      return res
        .status(401)
        .type('html')
        .send(
          loginPage.replace(
            'Enter the club password your host shared with you.',
            'That password didn’t match. Try again, or check with your host.',
          ),
        )
    attempts.delete(ip)
    for (const [token, expiry] of sessions) if (expiry < now) sessions.delete(token)
    const token = randomBytes(32).toString('hex')
    sessions.set(token, now + 7 * 86400000)
    res.setHeader(
      'Set-Cookie',
      `club_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${production ? '; Secure' : ''}`,
    )
    res.redirect(303, '/')
  })
  router.post('/logout', (req, res) => {
    if (!sameOrigin(req)) return res.status(403).end()
    sessions.delete(cookie(req))
    res.setHeader('Set-Cookie', 'club_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
    res.redirect(303, '/login')
  })
  router.use((req, res, next) => {
    if (authorized(req)) return next()
    res.setHeader('Cache-Control', 'no-store')
    if (req.path.startsWith('/api/'))
      res.status(401).json({ error: 'Sign in to the private club to continue.' })
    else res.redirect(303, '/login')
  })
  return { middleware: router, authorized, required }
}
