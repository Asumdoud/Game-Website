import assert from 'node:assert/strict'
import path from 'node:path'
import React from 'react'
import { after, before, test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
let LobbyVisibilitySetting
let viteServer

before(async () => {
  const { createServer } = await import('vite')
  viteServer = await createServer({
    configFile: path.join(projectRoot, 'client/vite.config.js'),
    root: path.join(projectRoot, 'client'),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  })
  LobbyVisibilitySetting = (await viteServer.ssrLoadModule(
    '/src/club/LobbyVisibilitySetting.jsx',
  )).default
})

after(async () => {
  if (viteServer) await viteServer.close()
})

function render(room, { host = true, connected = true } = {}) {
  return renderToStaticMarkup(React.createElement(LobbyVisibilitySetting, {
    room,
    host,
    connected,
    action: () => {},
  }))
}

test('Fermi room renders no public-lobby switch', () => {
  assert.equal(render({ type: 'fermi', phase: 'lobby', listed: false }), '')
})

test('eligible rooms retain the host-controlled public-lobby switch', () => {
  const html = render({
    type: 'sketch',
    phase: 'lobby',
    listed: false,
  }, { host: false })

  assert.match(html, /role="switch"/)
  assert.match(html, /Private lobby/)
  assert.match(html, /Only the host can change visibility/)
  assert.match(html, /disabled=""/)
})

test('active games do not show a switch unless their catalog stays continuously public', () => {
  assert.equal(render({ type: 'sketch', phase: 'playing', listed: false }), '')
  assert.match(render({ type: 'songless-multiplayer', phase: 'playing', listed: true }), /Public lobby/)
})
