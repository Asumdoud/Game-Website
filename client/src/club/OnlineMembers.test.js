import assert from 'node:assert/strict'
import path from 'node:path'
import React from 'react'
import { after, before, test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
let OnlineMembers
let viteServer

before(async () => {
  const { createServer } = await import('vite')
  viteServer = await createServer({
    configFile: path.join(projectRoot, 'client/vite.config.js'),
    root: path.join(projectRoot, 'client'),
    server: { middlewareMode: true },
    appType: 'custom',
  })
  OnlineMembers = (await viteServer.ssrLoadModule('/src/club/OnlineMembers.jsx')).OnlineMembers
})

after(async () => {
  if (viteServer) await viteServer.close()
})

function render(users, status) {
  return renderToStaticMarkup(React.createElement(OnlineMembers, { users, status }))
}

test('does not report an empty roster before a ready snapshot', () => {
  for (const [status, message] of [
    ['connecting', 'Connecting to the club…'],
    ['disconnected', 'Connection lost. Reconnecting…'],
    ['unavailable', 'The online roster is unavailable right now.'],
    ['unsigned', 'The roster is available to signed-in club members.'],
  ]) {
    const html = render(['Stale member'], status)

    assert.doesNotMatch(html, /\b\d+ online\b/)
    assert.ok(!html.includes('Stale member'), 'does not show stale member names')
    assert.ok(html.includes(message), `shows the ${status} message`)
  }
})

test('reports zero when a ready snapshot contains no online members', () => {
  const html = render([], 'ready')

  assert.match(html, /role="status" aria-live="polite">0 online<\/p>/)
  assert.match(html, /No members are online right now\./)
})
