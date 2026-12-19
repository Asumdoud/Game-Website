import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io } from 'socket.io-client'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const password = 'private-socket-test'

function nextPresence(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('presence:update', onPresence)
      reject(new Error('Timed out waiting for presence:update'))
    }, 2000)
    const onPresence = (payload) => {
      clearTimeout(timer)
      resolve(payload)
    }
    socket.once('presence:update', onPresence)
  })
}

function nextState(socket) {
  return new Promise((resolve) => socket.once('state', resolve))
}

function waitForConnect(socket) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      socket.off('connect', onConnect)
      socket.off('connect_error', onError)
    }
    const onConnect = () => {
      cleanup()
      resolve()
    }
    const onError = (error) => {
      cleanup()
      reject(error)
    }
    socket.once('connect', onConnect)
    socket.once('connect_error', onError)
  })
}

function waitForDisconnect(socket) {
  return new Promise((resolve) => socket.once('disconnect', resolve))
}

async function startServer(t, { production = true, clubPassword = password } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'club-socket-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const portPicker = createServer()
  await new Promise((resolve) => portPicker.listen(0, resolve))
  const port = portPicker.address().port
  await new Promise((resolve) => portPicker.close(resolve))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      NODE_ENV: production ? 'production' : 'development',
      CLUB_PASSWORD: clubPassword,
      CLUB_SESSION_FILE: join(dir, 'sessions'),
      CLIENT_ORIGIN: 'http://localhost:5173,http://localhost:3001',
      HOST: '127.0.0.1',
      PORT: String(port),
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
  })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  let ready = false
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) {
        ready = true
        break
      }
    } catch {}
    await delay(20)
  }
  assert.equal(ready, true, 'game server should become healthy')
  return { base, dir }
}

function clientFor(t, base, cookie) {
  const options = { autoConnect: false, reconnection: false, timeout: 2000 }
  if (cookie) options.extraHeaders = { Cookie: cookie }
  const socket = io(base, options)
  t.after(() => socket.disconnect())
  return socket
}

async function login(base, username) {
  const response = await fetch(base + '/login', {
    method: 'POST',
    body: new URLSearchParams({ username, password }),
    redirect: 'manual',
  })
  assert.equal(response.status, 303)
  const setCookie = response.headers.get('set-cookie')
  assert.ok(setCookie)
  return { cookie: setCookie.split(';')[0], setCookie }
}

function emitAck(socket, event, data) {
  return new Promise((resolve) => {
    if (data === undefined) socket.emit(event, resolve)
    else socket.emit(event, data, resolve)
  })
}

test('authenticated socket presence follows sessions and Afterhours room names', { timeout: 20000 }, async (t) => {
  const { base } = await startServer(t)

  const locked = clientFor(t, base)
  const unauthorized = waitForConnect(locked)
  locked.connect()
  await assert.rejects(unauthorized)

  const firstLogin = await login(base, 'Avery')
  assert.match(firstLogin.setCookie, /Secure/)
  const first = clientFor(t, base, firstLogin.cookie)
  const firstUpdate = nextPresence(first)
  const firstConnected = waitForConnect(first)
  first.connect()
  await firstConnected
  assert.deepEqual(await firstUpdate, { username: 'Avery', users: ['Avery'] })

  const blairLogin = await login(base, 'Blair')
  const blair = clientFor(t, base, blairLogin.cookie)
  const firstAfterBlair = nextPresence(first)
  const blairUpdate = nextPresence(blair)
  const blairConnected = waitForConnect(blair)
  blair.connect()
  await blairConnected
  assert.deepEqual(await firstAfterBlair, {
    username: 'Avery',
    users: ['Avery', 'Blair'],
  })
  assert.deepEqual(await blairUpdate, {
    username: 'Blair',
    users: ['Avery', 'Blair'],
  })

  const secondTab = clientFor(t, base, firstLogin.cookie)
  const secondTabUpdate = nextPresence(secondTab)
  const secondTabConnected = waitForConnect(secondTab)
  secondTab.connect()
  await secondTabConnected
  assert.deepEqual(await secondTabUpdate, {
    username: 'Avery',
    users: ['Avery', 'Blair'],
  })

  const secondAveryLogin = await login(base, 'Avery')
  const roomOwner = clientFor(t, base, secondAveryLogin.cookie)
  const firstAfterSecondAvery = nextPresence(first)
  const blairAfterSecondAvery = nextPresence(blair)
  const secondTabAfterSecondAvery = nextPresence(secondTab)
  const secondAveryUpdate = nextPresence(roomOwner)
  const secondAveryConnected = waitForConnect(roomOwner)
  roomOwner.connect()
  await secondAveryConnected
  assert.deepEqual(await firstAfterSecondAvery, {
    username: 'Avery',
    users: ['Avery', 'Avery', 'Blair'],
  })
  assert.deepEqual(await blairAfterSecondAvery, {
    username: 'Blair',
    users: ['Avery', 'Avery', 'Blair'],
  })
  assert.deepEqual(await secondTabAfterSecondAvery, {
    username: 'Avery',
    users: ['Avery', 'Avery', 'Blair'],
  })
  assert.deepEqual(await secondAveryUpdate, {
    username: 'Avery',
    users: ['Avery', 'Avery', 'Blair'],
  })

  const roomState = nextState(roomOwner)
  const created = await emitAck(roomOwner, 'create', {
    name: 'Spoofed',
    type: 'cards',
  })
  assert.ok(created.token)
  assert.match(created.code, /^[A-Z0-9]{6}$/)
  assert.deepEqual((await roomState).players.map((player) => player.name), ['Avery'])

  const blairRoomState = nextState(blair)
  const joined = await emitAck(blair, 'join', {
    code: created.code,
    name: 'Spoofed',
  })
  assert.equal(joined.code, created.code)
  assert.deepEqual((await blairRoomState).players.map((player) => player.name), [
    'Avery',
    'Blair',
  ])
  assert.deepEqual(await emitAck(blair, 'leave'), { ok: true })

  const secondTabDisconnected = waitForDisconnect(secondTab)
  secondTab.disconnect()
  assert.equal(await secondTabDisconnected, 'io client disconnect')

  const morganLogin = await login(base, 'Morgan')
  const morgan = clientFor(t, base, morganLogin.cookie)
  const firstAfterMorgan = nextPresence(first)
  const ownerAfterMorgan = nextPresence(roomOwner)
  const blairAfterMorgan = nextPresence(blair)
  const morganUpdate = nextPresence(morgan)
  const morganConnected = waitForConnect(morgan)
  morgan.connect()
  await morganConnected
  assert.deepEqual(await firstAfterMorgan, {
    username: 'Avery',
    users: ['Avery', 'Avery', 'Blair', 'Morgan'],
  })
  assert.deepEqual(await ownerAfterMorgan, {
    username: 'Avery',
    users: ['Avery', 'Avery', 'Blair', 'Morgan'],
  })
  assert.deepEqual(await blairAfterMorgan, {
    username: 'Blair',
    users: ['Avery', 'Avery', 'Blair', 'Morgan'],
  })
  assert.deepEqual(await morganUpdate, {
    username: 'Morgan',
    users: ['Avery', 'Avery', 'Blair', 'Morgan'],
  })

  const firstDisconnected = waitForDisconnect(first)
  const ownerAfterFirstSession = nextPresence(roomOwner)
  const blairAfterFirstSession = nextPresence(blair)
  const morganAfterFirstSession = nextPresence(morgan)
  first.disconnect()
  assert.equal(await firstDisconnected, 'io client disconnect')
  assert.deepEqual(await ownerAfterFirstSession, {
    username: 'Avery',
    users: ['Avery', 'Blair', 'Morgan'],
  })
  assert.deepEqual(await blairAfterFirstSession, {
    username: 'Blair',
    users: ['Avery', 'Blair', 'Morgan'],
  })
  assert.deepEqual(await morganAfterFirstSession, {
    username: 'Morgan',
    users: ['Avery', 'Blair', 'Morgan'],
  })

  const roomOwnerDisconnected = waitForDisconnect(roomOwner)
  const roomOwnerReplaced = new Promise((resolve) => roomOwner.once('replaced', resolve))
  roomOwner.once('replaced', () => roomOwner.disconnect())
  const ownerPresenceAfterReplacement = nextPresence(morgan)
  const stateAfterRejoin = nextState(morgan)
  const rejoined = await emitAck(morgan, 'join', {
    code: created.code,
    token: created.token,
    name: 'Spoofed',
  })
  assert.equal(rejoined.token, created.token)
  assert.equal(await roomOwnerReplaced, undefined)
  assert.equal(await roomOwnerDisconnected, 'io client disconnect')
  assert.deepEqual((await stateAfterRejoin).players.map((player) => player.name), [
    'Morgan',
  ])
  assert.deepEqual(await ownerPresenceAfterReplacement, {
    username: 'Morgan',
    users: ['Blair', 'Morgan'],
  })

  const blairDisconnected = waitForDisconnect(blair)
  const morganAfterBlairLogout = nextPresence(morgan)
  const logout = await fetch(base + '/logout', {
    method: 'POST',
    headers: { Cookie: blairLogin.cookie },
    redirect: 'manual',
  })
  assert.equal(logout.status, 303)
  assert.equal(await blairDisconnected, 'io server disconnect')
  assert.deepEqual(await morganAfterBlairLogout, {
    username: 'Morgan',
    users: ['Morgan'],
  })
})

test('local-development sockets receive private empty presence and keep nicknames', { timeout: 10000 }, async (t) => {
  const { base } = await startServer(t, { production: false, clubPassword: '' })
  const first = clientFor(t, base)
  let firstUpdates = 0
  first.on('presence:update', () => {
    firstUpdates++
  })
  const firstUpdate = nextPresence(first)
  const firstConnected = waitForConnect(first)
  first.connect()
  await firstConnected
  assert.deepEqual(await firstUpdate, { username: null, users: [] })

  const second = clientFor(t, base)
  const secondUpdate = nextPresence(second)
  const secondConnected = waitForConnect(second)
  second.connect()
  await secondConnected
  assert.deepEqual(await secondUpdate, { username: null, users: [] })
  await delay(30)
  assert.equal(firstUpdates, 1)

  const state = nextState(first)
  const created = await emitAck(first, 'create', {
    name: 'Local Friend',
    type: 'cards',
  })
  assert.ok(created.token)
  assert.deepEqual((await state).players.map((player) => player.name), [
    'Local Friend',
  ])
})
