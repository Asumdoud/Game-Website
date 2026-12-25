import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { startAdarkRoomWakeLock } from './adarkroom-wake-lock.mjs'

class FakeEventTarget {
  listeners = new Map()

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? new Set()
    listeners.add(listener)
    this.listeners.set(type, listeners)
  }

  removeEventListener(type, listener) {
    this.listeners.get(type)?.delete(listener)
  }

  dispatch(type) {
    for (const listener of this.listeners.get(type) ?? []) listener({ type })
  }

  listenerCount(type) {
    return this.listeners.get(type)?.size ?? 0
  }
}

function createLock() {
  let releaseCount = 0
  return {
    get releaseCount() {
      return releaseCount
    },
    release() {
      releaseCount += 1
      return Promise.resolve()
    },
  }
}

async function flushPromises() {
  await Promise.resolve()
  await Promise.resolve()
}

test('does not request a screen wake lock for an inactive A Dark Room route', () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'
  let requests = 0

  const cleanup = startAdarkRoomWakeLock({
    active: false,
    documentTarget,
    navigatorObject: { wakeLock: { request: () => requests++ } },
  })

  assert.equal(requests, 0)
  assert.equal(documentTarget.listenerCount('visibilitychange'), 0)
  cleanup()
})

test('requests a screen wake lock when active and visible', async () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'
  const lock = createLock()
  const requests = []

  const cleanup = startAdarkRoomWakeLock({
    active: true,
    documentTarget,
    navigatorObject: {
      wakeLock: {
        request: (type) => {
          requests.push(type)
          return Promise.resolve(lock)
        },
      },
    },
  })
  await flushPromises()

  assert.deepEqual(requests, ['screen'])
  cleanup()
  await flushPromises()
  assert.equal(lock.releaseCount, 1)
})

test('waits for visibility before requesting and reacquires after a hidden interval', async () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'hidden'
  const locks = [createLock(), createLock()]
  let requests = 0
  const cleanup = startAdarkRoomWakeLock({
    active: true,
    documentTarget,
    navigatorObject: {
      wakeLock: {
        request: () => Promise.resolve(locks[requests++]),
      },
    },
  })
  await flushPromises()
  assert.equal(requests, 0)

  documentTarget.visibilityState = 'visible'
  documentTarget.dispatch('visibilitychange')
  await flushPromises()
  assert.equal(requests, 1)

  documentTarget.visibilityState = 'hidden'
  documentTarget.dispatch('visibilitychange')
  await flushPromises()
  assert.equal(locks[0].releaseCount, 1)

  documentTarget.visibilityState = 'visible'
  documentTarget.dispatch('visibilitychange')
  await flushPromises()
  assert.equal(requests, 2)

  cleanup()
  await flushPromises()
  assert.equal(locks[1].releaseCount, 1)
})

test('a rejected wake-lock request is non-fatal and can be retried when visible again', async () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'
  let requests = 0
  const cleanup = startAdarkRoomWakeLock({
    active: true,
    documentTarget,
    navigatorObject: {
      wakeLock: {
        request: () => {
          requests += 1
          return Promise.reject(new Error('wake lock denied'))
        },
      },
    },
  })
  await flushPromises()

  documentTarget.visibilityState = 'hidden'
  documentTarget.dispatch('visibilitychange')
  documentTarget.visibilityState = 'visible'
  documentTarget.dispatch('visibilitychange')
  await flushPromises()

  assert.equal(requests, 2)
  cleanup()
})

test('retries when visibility returns before an in-flight wake-lock request is denied', async () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'
  const lock = createLock()
  let rejectFirstRequest
  let requests = 0
  const cleanup = startAdarkRoomWakeLock({
    active: true,
    documentTarget,
    navigatorObject: {
      wakeLock: {
        request: () => {
          requests += 1
          if (requests === 1) {
            return new Promise((resolve, reject) => {
              rejectFirstRequest = reject
            })
          }
          return Promise.resolve(lock)
        },
      },
    },
  })

  documentTarget.visibilityState = 'hidden'
  documentTarget.dispatch('visibilitychange')
  documentTarget.visibilityState = 'visible'
  documentTarget.dispatch('visibilitychange')
  rejectFirstRequest(new Error('request completed after visibility changed'))
  await flushPromises()

  assert.equal(requests, 2)
  cleanup()
  await flushPromises()
  assert.equal(lock.releaseCount, 1)
})

test('an unsupported wake-lock API does not break the active game', () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'

  assert.doesNotThrow(() => {
    const cleanup = startAdarkRoomWakeLock({
      active: true,
      documentTarget,
      navigatorObject: {},
    })
    cleanup()
  })
  assert.equal(documentTarget.listenerCount('visibilitychange'), 0)
})

test('cleanup releases a held lock and removes the visibility listener', async () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'
  const lock = createLock()
  const cleanup = startAdarkRoomWakeLock({
    active: true,
    documentTarget,
    navigatorObject: { wakeLock: { request: () => Promise.resolve(lock) } },
  })
  await flushPromises()

  cleanup()
  cleanup()
  await flushPromises()

  assert.equal(lock.releaseCount, 1)
  assert.equal(documentTarget.listenerCount('visibilitychange'), 0)
})

test('releases a lock that resolves after the component has unmounted', async () => {
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'
  const lock = createLock()
  let resolveRequest
  const cleanup = startAdarkRoomWakeLock({
    active: true,
    documentTarget,
    navigatorObject: {
      wakeLock: {
        request: () => new Promise((resolve) => {
          resolveRequest = resolve
        }),
      },
    },
  })

  cleanup()
  resolveRequest(lock)
  await flushPromises()

  assert.equal(lock.releaseCount, 1)
  assert.equal(documentTarget.listenerCount('visibilitychange'), 0)
})

test('A Dark Room cannot pause manually or in response to focus and visibility changes', () => {
  const windowTarget = new FakeEventTarget()
  const documentTarget = new FakeEventTarget()
  documentTarget.visibilityState = 'visible'
  const context = {
    window: windowTarget,
    document: documentTarget,
    clearInterval,
    clearTimeout,
    setInterval,
    setTimeout,
  }
  const eventsSource = readFileSync(
    new URL('../../public/games/adarkroom/script/events.js', import.meta.url),
    'utf8',
  )

  vm.runInNewContext(eventsSource, context)
  context.$ = {
    extend: (target, options) => Object.assign(target, options),
    Dispatch: () => ({ subscribe: () => {} }),
  }
  context.Events.scheduleNextEvent = () => {}
  context.Events.initDelay = () => {}
  context.Events.init()

  assert.equal(typeof context.Events.setPause, 'undefined')
  assert.equal(typeof context.Events.removePause, 'undefined')
  assert.equal(typeof context.Events.togglePause, 'undefined')
  assert.equal(windowTarget.listenerCount('blur'), 0)
  assert.equal(windowTarget.listenerCount('focus'), 0)
  assert.equal(documentTarget.listenerCount('visibilitychange'), 0)

  windowTarget.dispatch('blur')
  windowTarget.dispatch('focus')
  documentTarget.visibilityState = 'hidden'
  documentTarget.dispatch('visibilitychange')

  assert.equal(context.Events.paused, undefined)
})

test('embedded A Dark Room applies the saved palette and accepts theme updates only from its parent', () => {
  const source = readFileSync(
    new URL('../../public/games/adarkroom/afterhours.js', import.meta.url),
    'utf8',
  )
  const values = new Map()
  const root = {
    dataset: {},
    style: {
      colorScheme: '',
      setProperty(name, value) {
        values.set(name, value)
      },
    },
  }
  const listeners = new Map()
  const parentWindow = {}
  const context = {
    document: { documentElement: root },
    location: { origin: 'https://club.example' },
    localStorage: { getItem: () => 'everforest' },
    matchMedia: () => ({ matches: false }),
    parent: parentWindow,
    window: {
      addEventListener(type, listener) {
        listeners.set(type, listener)
      },
    },
  }

  vm.runInNewContext(source, context)

  assert.equal(root.dataset.palette, 'everforest')
  assert.equal(root.dataset.colorScheme, 'dark')
  listeners.get('message')({
    origin: 'https://attacker.example',
    source: parentWindow,
    data: {
      type: 'afterhours-theme',
      theme: 'white',
      scheme: 'light',
      tokens: { '--club-bg': '#fff' },
    },
  })
  assert.equal(root.dataset.palette, 'everforest')

  listeners.get('message')({
    origin: 'https://club.example',
    source: parentWindow,
    data: {
      type: 'afterhours-theme',
      theme: 'nord',
      scheme: 'dark',
      tokens: { '--club-bg': '#2e3440', '--club-accent': '#81a1c1' },
    },
  })
  assert.equal(root.dataset.palette, 'nord')
  assert.equal(values.get('--club-bg'), '#2e3440')
  assert.equal(values.get('--club-accent'), '#81a1c1')
})
