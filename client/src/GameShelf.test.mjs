import assert from 'node:assert/strict'
import path from 'node:path'
import React from 'react'
import { after, before, test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
let GameShelf
let viteServer

before(async () => {
  const { createServer } = await import('vite')
  viteServer = await createServer({
    configFile: path.join(projectRoot, 'client/vite.config.js'),
    root: path.join(projectRoot, 'client'),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  })
  const shelfModule = await viteServer.ssrLoadModule('/src/GameShelf.jsx')
  GameShelf = shelfModule.default
})

after(async () => {
  if (viteServer) await viteServer.close()
})

function render(overrides = {}) {
  return renderToStaticMarkup(React.createElement(GameShelf, {
    query: '',
    sectionFilter: 'all',
    counts: { snake: 0, breakout: 7, openfront: 4 },
    countsStatus: 'ready',
    onQueryChange: () => {},
    onSectionChange: () => {},
    onSelectGame: () => {},
    onOpenFront: () => {},
    openFrontUrl: 'https://openfront.example',
    ...overrides,
  }))
}

test('renders the grouped shelf with accessible filters and server-confirmed counts', () => {
  const html = render()

  assert.match(html, /aria-pressed="true">All<\/button>/)
  assert.match(html, /aria-pressed="false">Solo<\/button>/)
  assert.match(html, /aria-pressed="false">Multiplayer<\/button>/)
  assert.match(html, /aria-pressed="false">Special<\/button>/)
  assert.match(html, /<h3[^>]*>Solo<\/h3>/)
  assert.match(html, /<h3[^>]*>Multiplayer<\/h3>/)
  assert.match(html, /<h3[^>]*>Special<\/h3>/)

  const labelledSections = html.match(/<section\b[^>]*aria-labelledby="[^"]+"/g) || []
  assert.equal(labelledSections.length, 3)
  for (const section of labelledSections) {
    const [, headingId] = section.match(/aria-labelledby="([^"]+)"/)
    assert.match(html, new RegExp(`<h3 id="${headingId}">[^<]+<\\/h3>`))
  }

  assert.match(html, /Plays: 0/)
  assert.match(html, /Plays: 7/)
  assert.match(html, /Launches: 4/)
  assert.match(html, /Launches count outbound clicks; external matches are not observed/)
})

test('announces an empty shelf search in a polite live region', () => {
  const html = render({ query: 'no matching game' })

  assert.match(html, /<p[^>]*role="status"[^>]*aria-live="polite"[^>]*>0 games<\/p>/)
})
