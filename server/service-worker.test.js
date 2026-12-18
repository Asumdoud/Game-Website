import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('service worker displays push messages and opens the club on click', async () => {
  const handlers = {}
  const shown = []
  const opened = []
  const self = {
    addEventListener: (name, handler) => { handlers[name] = handler },
    location: { origin: 'https://club.example' },
    registration: {
      showNotification: async (title, options) => shown.push({ title, body: options.body }),
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (url) => opened.push(url),
    },
  }
  runInNewContext(readFileSync(new URL('../client/public/service-worker.js', import.meta.url), 'utf8'), { self, URL })
  let pending
  handlers.push({
    data: { json: () => ({ title: 'Message from Alice', body: 'Hello!' }) },
    waitUntil: (promise) => { pending = promise },
  })
  await pending
  assert.deepEqual(shown, [{ title: 'Message from Alice', body: 'Hello!' }])
  let closed = false
  handlers.notificationclick({
    notification: { close: () => { closed = true } },
    waitUntil: (promise) => { pending = promise },
  })
  await pending
  assert.equal(closed, true)
  assert.deepEqual(opened, ['/'])
})
