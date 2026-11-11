// Cloudflare Pages hosts the frontend. The Node/WebSocket host can be any HTTPS origin.
// Keep cookies on the Pages origin by forwarding authenticated API/audio/socket requests.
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
    const proxy =
      ['/login', '/logout', '/health'].includes(incoming.pathname) ||
      incoming.pathname.startsWith('/api/') ||
      incoming.pathname.startsWith('/socket.io/')
    try {
      if (proxy) {
        // Returning the upstream response preserves streaming audio, Set-Cookie, redirects
        // and the Workers Runtime WebSocket upgrade. Never follow a login redirect upstream.
        return await fetcher(
          new Request(target, {
            method: request.method,
            headers,
            body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
            redirect: 'manual',
            duplex: 'half',
          }),
        )
      }
      const check = await fetcher(
        new Request(new URL('/api/access', backend), {
          headers: { Cookie: headers.get('Cookie') || '' },
          redirect: 'manual',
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
        return new Response('The club sign-in service is unavailable.', {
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
      return new Response('The club backend is temporarily unavailable. Please try again.', {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      })
    }
  }
}
export const onRequest = createPagesHandler()
