import http from 'node:http'
import { createHmac, createPrivateKey, createPublicKey, randomUUID, sign } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const cookieName = 'openfront_session'
const tokenPattern = /^[a-f0-9]{64}$/
const playerPattern = /^[A-Za-z0-9_-]{22}$/
const apiPath = '/__club/api'
const exchangePage = `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">
<title>Opening OpenFront</title><p id="status">Connecting to the club…</p>
<script>
const params = new URLSearchParams(location.hash.slice(1));
const ticket = params.get('ticket');
const next = params.get('next') || '/';
history.replaceState(null, '', '/__club/enter');
let target;
try {
  target = new URL(next, location.origin);
} catch {}
if (!ticket || !next.startsWith('/') || next.startsWith('//') || next.includes('\\\\') || !target || target.origin !== location.origin) {
  document.getElementById('status').textContent = 'Invalid club invitation. Please return to the club.';
} else {
  fetch('/__club/exchange', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ticket})})
    .then(r => { if (!r.ok) throw new Error('exchange failed'); location.replace(target.pathname + target.search + target.hash); })
    .catch(() => { document.getElementById('status').textContent = 'Could not connect to the club. Please return to the club and try again.'; });
}
</script>`

function origin(value, allowHttp) {
  const parsed = new URL(value)
  if ((!allowHttp && parsed.protocol !== 'https:') ||
      (allowHttp && !['https:', 'http:'].includes(parsed.protocol)) ||
      parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash)
    throw Error('Club gateway origins must be HTTPS origins without a path.')
  return parsed.origin
}

function safePath(value) {
  if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('/') ||
      value.startsWith('//') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return '/'
  const url = new URL(value, 'https://game.invalid')
  return url.origin === 'https://game.invalid' ? url.pathname + url.search : '/'
}

function cookie(req) {
  const pair = String(req.headers.cookie || '').split(';').map((s) => s.trim())
    .find((s) => s.startsWith(cookieName + '='))
  const value = pair?.slice(cookieName.length + 1)
  return value && tokenPattern.test(value) ? value : null
}

function reply(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' })
  res.end(type === 'application/json' ? JSON.stringify(body) : body)
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => {
      data += chunk
      if (data.length > 2048) {
        reject(Error('Request too large'))
        req.destroy()
      }
    })
    req.on('end', () => {
      try { resolve(JSON.parse(data)) } catch { reject(Error('Invalid JSON')) }
    })
    req.on('error', reject)
  })
}

export function createClubGateway({ hubOrigin, clubSiteOrigin, publicOrigin, secret, upstreamHost = '127.0.0.1',
  masterPort = 3000, workerPort = 3001, allowHttp = false, fetcher = fetch, checkIntervalMs = 30_000 }) {
  const hub = origin(hubOrigin, allowHttp)
  const clubSite = origin(clubSiteOrigin, allowHttp)
  const site = origin(publicOrigin, allowHttp)
  if (typeof secret !== 'string' || secret.length < 32)
    throw Error('OPENFRONT_BRIDGE_SECRET must contain at least 32 characters.')
  // Keep the signing identity stable across gateway-only restarts.
  const seed = createHmac('sha256', secret).update('openfront-jwt-signing-key-v1').digest()
  const privateKey = createPrivateKey({
    key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]),
    format: 'der', type: 'pkcs8',
  })
  const publicKey = createPublicKey(privateKey)
  const jwk = { ...publicKey.export({ format: 'jwk' }), alg: 'EdDSA' }
  const issuer = site + apiPath

  async function bridge(path, body) {
    try {
      const response = await fetcher(hub + '/api/openfront/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-openfront-bridge-secret': secret },
        body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(5000),
      })
      if (response.status === 401) return { status: 401 }
      if (!response.ok) return { status: 503 }
      return { status: 200, body: await response.json() }
    } catch (error) {
      console.error('Club bridge unavailable:', error instanceof Error ? error.name : 'unknown error')
      return { status: 503 }
    }
  }
  async function authorize(req) {
    const session = cookie(req)
    if (!session) return { status: 401 }
    const result = await bridge('authorize', { session })
    if (result.status !== 200) return result
    if (result.body?.authorized !== true || !playerPattern.test(result.body?.playerId || ''))
      return { status: 503 }
    return { status: 200, playerId: result.body.playerId }
  }
  function jwt(playerId) {
    const now = Math.floor(Date.now() / 1000)
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const content = `${encode({ alg: 'EdDSA', typ: 'JWT' })}.${encode({
      iss: issuer, aud: 'private-club', sub: playerId, jti: randomUUID(), iat: now, exp: now + 900, provider: 'club',
    })}`
    return content + '.' + sign(null, Buffer.from(content), privateKey).toString('base64url')
  }
  function forwardHeaders(req) {
    const headers = { ...req.headers, host: new URL(site).host }
    delete headers.cookie
    delete headers['x-openfront-bridge-secret']
    delete headers['x-forwarded-for']
    delete headers['x-forwarded-host']
    delete headers['x-real-ip']
    delete headers.forwarded
    headers['x-forwarded-proto'] = new URL(site).protocol.slice(0, -1)
    return headers
  }
  function destination(path) {
    return path === '/api/create_game' || /^\/w0(?:\/|$)/.test(path) ? workerPort : masterPort
  }
  function loginPage(path) {
    const url = new URL('/openfront/launch', clubSite)
    url.searchParams.set('next', safePath(path))
    const href = url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
    return `<!doctype html><meta charset="utf-8"><title>OpenFront club access</title><p>Sign in to the club to play OpenFront.</p><a href="${href}">Return to the club</a>`
  }
  const server = http.createServer(async (req, res) => {
    try {
      const rawPath = req.url || '/'
      if (!rawPath.startsWith('/') || rawPath.startsWith('//')) return reply(res, 400, { error: 'Invalid path.' })
      const url = new URL(rawPath, site)
      const path = url.pathname
      if (req.method === 'GET' && path === apiPath + '/.well-known/jwks.json')
        return reply(res, 200, { keys: [jwk] })
      if (req.method === 'GET' && path === '/__club/enter')
        return reply(res, 200, exchangePage, 'text/html; charset=utf-8')
      if (path === '/__club/exchange' && req.method === 'POST') {
        if (req.headers.origin !== site) return reply(res, 403, { error: 'Invalid origin.' })
        let body
        try { body = await readJson(req) } catch { return reply(res, 400, { error: 'Invalid request.' }) }
        if (!tokenPattern.test(body?.ticket || '')) return reply(res, 400, { error: 'Invalid ticket.' })
        const result = await bridge('redeem', { ticket: body.ticket })
        if (result.status !== 200) return reply(res, result.status, { error: 'Club ticket unavailable.' })
        if (!tokenPattern.test(result.body?.session || '')) return reply(res, 503, { error: 'Invalid bridge response.' })
        res.setHeader('Set-Cookie', `${cookieName}=${result.body.session}; Path=/; HttpOnly; SameSite=Strict; Max-Age=1209600${allowHttp ? '' : '; Secure'}`)
        return reply(res, 200, { ok: true })
      }
      const auth = await authorize(req)
      if (auth.status !== 200) {
        if (auth.status === 401 && req.method === 'GET' && (req.headers.accept || '').includes('text/html'))
          return reply(res, 401, loginPage(rawPath), 'text/html; charset=utf-8')
        return reply(res, auth.status, { error: auth.status === 401 ? 'Club sign-in required.' : 'Club access unavailable.' })
      }
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== site)
        return reply(res, 403, { error: 'Invalid origin.' })
      if (path === apiPath + '/auth/refresh' && req.method === 'POST')
        return reply(res, 200, { jwt: jwt(auth.playerId), expiresIn: 900 })
      if (path.startsWith('/__club/'))
        return reply(res, 404, { error: 'Not available in the private club.' })
      const upstream = http.request({ host: upstreamHost, port: destination(path), method: req.method,
        path: rawPath, headers: forwardHeaders(req) }, (response) => {
        const headers = { ...response.headers, 'cache-control': 'private, no-store' }
        delete headers['set-cookie']
        res.writeHead(response.statusCode || 502, headers)
        response.pipe(res)
      })
      upstream.on('error', () => { if (!res.headersSent) reply(res, 502, { error: 'OpenFront unavailable.' }); else res.destroy() })
      req.pipe(upstream)
    } catch (error) {
      console.error('Club gateway request failed:', error instanceof Error ? error.name : 'unknown error')
      if (!res.headersSent) reply(res, 500, { error: 'OpenFront access failed.' })
      else res.destroy()
    }
  })
  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => {})
    if (req.headers.origin !== site || !/^\/w0(?:\/|\?|$)/.test(req.url || '')) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    const auth = await authorize(req)
    if (auth.status !== 200 || socket.destroyed) {
      if (!socket.destroyed) socket.end(`HTTP/1.1 ${auth.status} Unauthorized\r\nConnection: close\r\n\r\n`)
      return
    }
    const upstream = http.request({ host: upstreamHost, port: workerPort, path: req.url,
      method: 'GET', headers: forwardHeaders(req) })
    upstream.on('upgrade', (response, upstreamSocket, upstreamHead) => {
      upstreamSocket.on('error', () => socket.destroy())
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${response.rawHeaders.reduce((s, h, i, a) => i % 2 ? s : s + h + ': ' + a[i + 1] + '\r\n', '')}\r\n`)
      if (upstreamHead.length) socket.write(upstreamHead)
      if (head.length) upstreamSocket.write(head)
      socket.pipe(upstreamSocket).pipe(socket)
      const timer = setInterval(async () => {
        const current = await authorize(req)
        if (current.status !== 200) { socket.destroy(); upstreamSocket.destroy() }
      }, checkIntervalMs)
      const close = () => { clearInterval(timer); socket.destroy(); upstreamSocket.destroy() }
      socket.once('close', close)
      upstreamSocket.once('close', close)
    })
    upstream.on('response', () => socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n'))
    upstream.on('error', () => socket.destroy())
    upstream.end()
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gateway = createClubGateway({
    hubOrigin: process.env.CLUB_BACKEND_ORIGIN,
    clubSiteOrigin: process.env.CLUB_SITE_ORIGIN,
    publicOrigin: process.env.OPENFRONT_PUBLIC_ORIGIN,
    secret: process.env.OPENFRONT_BRIDGE_SECRET,
  })
  const port = Number(process.env.PORT || 8080)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT.')
  gateway.listen(port, '0.0.0.0', () => console.log(`Private club gateway listening on ${port}`))
}
