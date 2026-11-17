import { safeReturn } from './access.js'

export function registerOpenFrontLaunch(app, { gameOrigin }) {
  app.get('/openfront/launch', (req, res) => {
    let target
    try {
      target = new URL(gameOrigin)
      if (target.protocol !== 'https:' || target.username || target.password ||
          target.pathname !== '/' || target.search || target.hash) throw Error()
    } catch {
      return res.status(503).send('Private OpenFront is not configured.')
    }
    const next = safeReturn(req.query.next)
    const destination = JSON.stringify(target.origin).replaceAll('<', '\\u003c')
    const nextJson = JSON.stringify(next).replaceAll('<', '\\u003c')
    res.set({
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'",
    })
    return res.type('html').send(`<!doctype html><meta charset="utf-8"><title>Opening OpenFront</title>
<p id="status">Connecting to OpenFront…</p>
<script>
fetch('/api/openfront/ticket', {method:'POST', credentials:'same-origin'})
  .then(async r => { if (!r.ok) throw new Error('ticket unavailable'); return r.json(); })
  .then(({ticket}) => {
    if (!/^[a-f0-9]{64}$/.test(ticket)) throw new Error('invalid ticket');
    const url = new URL('/__club/enter', ${destination});
    url.hash = new URLSearchParams({ticket, next:${nextJson}}).toString();
    location.replace(url.href);
  })
  .catch(() => { document.getElementById('status').textContent = 'OpenFront access is unavailable. Please return to the club and try again.'; });
</script>`)
  })
}
