import assert from 'node:assert/strict'
import path from 'node:path'
import React from 'react'
import { after, before, test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
let FermiCalculator
let viteServer

before(async () => {
  const { createServer } = await import('vite')
  viteServer = await createServer({
    configFile: path.join(projectRoot, 'client/vite.config.js'),
    root: path.join(projectRoot, 'client'),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  })
  FermiCalculator = (await viteServer.ssrLoadModule(
    '/src/games/FermiCalculator.jsx',
  )).default
})

after(async () => {
  if (viteServer) await viteServer.close()
})

test('locks the estimate calculator after submit while keeping private notes editable', () => {
  const html = renderToStaticMarkup(React.createElement(FermiCalculator, {
    value: '24 * 60',
    onChange: () => {},
    onClose: () => {},
    disabled: true,
  }))

  assert.match(html, /id="fermi-calc-expression"[^>]*disabled=""/)
  assert.match(html, /aria-label="Insert 7" disabled=""/)
  assert.match(html, /class="fermi-key-equals" type="button" disabled=""/)
  assert.match(html, /id="fermi-scratchpad"[^>]*placeholder=/)
  assert.doesNotMatch(html, /<textarea[^>]*disabled=""/)
  assert.doesNotMatch(html, /class="fermi-close"[^>]*disabled=""/)
})
