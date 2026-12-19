import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { io } from 'socket.io-client'
import { FERMI_QUESTIONS } from '../shared/fermi-questions.mjs'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function request(socket, event, data) {
  return new Promise((resolve, reject) => {
    const done = (error, value) => error ? reject(error) : resolve(value)
    if (event === 'leave') socket.timeout(3000).emit(event, done)
    else socket.timeout(3000).emit(event, data, done)
  })
}

async function until(predicate, timeout = 5000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (predicate()) return
    await delay(15)
  }
  assert.fail('Fermi client state timed out')
}

test('real Fermi clients enforce privacy and finish competitive and cooperative matches', {
  timeout: 30_000,
}, async (t) => {
  const listener = createServer()
  await new Promise((resolve) => listener.listen(0, resolve))
  const port = listener.address().port
  await new Promise((resolve) => listener.close(resolve))
  const child = spawn(process.execPath, ['index.js'], {
    cwd: import.meta.dirname,
    env: {
      ...process.env,
      PORT: String(port),
      RECONNECT_GRACE_MS: '2000',
      SONGLESS_EXTERNAL_CATALOG: '0',
    },
  })
  t.after(() => child.kill())
  const base = `http://localhost:${port}`
  let healthy = false
  for (let attempt = 0; attempt < 200; attempt++) {
    try {
      if ((await fetch(`${base}/health`)).ok) {
        healthy = true
        break
      }
    } catch {}
    await delay(20)
  }
  assert.equal(healthy, true)

  const sockets = []
  t.after(() => sockets.forEach((socket) => socket.disconnect()))
  async function connect() {
    const socket = io(base, { reconnection: false })
    sockets.push(socket)
    socket.on('state', (state) => { socket.state = state })
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve)
      socket.once('connect_error', reject)
    })
    return socket
  }

  let alice = await connect()
  let bob = await connect()
  const charlie = await connect()
  const outsider = await connect()

  async function createRoom(mode) {
    assert.ok((await request(alice, 'create', {
      type: 'fermi',
      name: 'Alice',
      listed: true,
    })).error)
    const created = await request(alice, 'create', { type: 'fermi', name: 'Alice' })
    assert.equal(created.error, undefined)
    await until(() => alice.state?.code === created.code && alice.state?.type === 'fermi')
    assert.equal(alice.state.fermiMode, 'competitive')
    assert.equal(alice.state.listed, false)
    assert.ok((await request(alice, 'action', { type: 'start' })).error)

    const bobJoined = await request(bob, 'join', { code: created.code, name: 'Bob' })
    await request(charlie, 'join', { code: created.code, name: 'Charlie' })
    assert.ok((await request(bob, 'action', {
      type: 'fermi-options',
      mode,
    })).error)
    assert.ok((await request(alice, 'action', {
      type: 'fermi-options',
      mode: 'not-a-mode',
    })).error)
    assert.equal((await request(alice, 'action', {
      type: 'fermi-options',
      mode,
    })).error, undefined)
    await until(() => alice.state?.fermiMode === mode)
    assert.ok((await request(alice, 'action', { type: 'visibility', listed: true })).error)
    return { ...created, bobToken: bobJoined.token }
  }

  async function startRoom(room) {
    assert.ok((await request(bob, 'action', { type: 'start' })).error)
    assert.equal((await request(alice, 'action', { type: 'start' })).error, undefined)
    await until(() => [alice, bob, charlie].every((socket) =>
      socket.state?.code === room.code && socket.state?.game?.matchId,
    ))
    assert.equal(alice.state.game.question.id, bob.state.game.question.id)
    assert.equal(alice.state.game.question.id, charlie.state.game.question.id)
    const lobbyList = await new Promise((resolve) => alice.emit('lobbies:list', resolve))
    assert.ok(lobbyList.rooms.every((listed) => listed.code !== room.code))
    assert.ok((await request(outsider, 'join', {
      code: room.code,
      name: 'Late',
    })).error)
  }

  async function submit(socket, roundIndex, guess) {
    const matchId = socket.state.game.matchId
    return request(socket, 'action', {
      type: 'fermi-submit',
      matchId,
      roundIndex,
      guess: String(guess),
    })
  }

  const competitive = await createRoom('competitive')
  await startRoom(competitive)
  const matchId = alice.state.game.matchId
  const firstQuestion = FERMI_QUESTIONS.find((question) => question.id === alice.state.game.question.id)
  const privateGuess = String(firstQuestion.answer * 100)
  assert.equal((await submit(alice, 0, privateGuess)).error, undefined)
  await until(() => bob.state.game.participants.find((entry) => entry.id === alice.state.me)?.submitted)
  assert.equal(JSON.stringify(bob.state.game).includes(privateGuess), false)
  assert.equal(JSON.stringify(bob.state.game).includes('"answer"'), false)
  assert.ok((await request(alice, 'action', {
    type: 'fermi-submit',
    matchId,
    roundIndex: 0,
    guess: privateGuess,
  })).error)
  assert.ok((await request(bob, 'action', {
    type: 'fermi-submit',
    matchId,
    roundIndex: 0,
    guess: '1/0',
  })).error)
  assert.ok((await request(bob, 'action', {
    type: 'fermi-submit',
    matchId: 'stale-match',
    roundIndex: 0,
    guess: firstQuestion.answer,
  })).error)
  assert.ok((await request(bob, 'action', {
    type: 'fermi-submit',
    matchId,
    roundIndex: 1,
    guess: firstQuestion.answer,
  })).error)

  const originalBobId = bob.state.me
  bob.disconnect()
  await until(() => alice.state.game.participants.find((entry) => entry.id === originalBobId)?.connected === false)
  assert.equal(alice.state.game.phase, 'submitting')
  bob = await connect()
  await request(bob, 'join', { code: competitive.code, token: competitive.bobToken })
  await until(() => bob.state?.code === competitive.code && bob.state?.game?.matchId === matchId)
  assert.equal(bob.state.me, originalBobId)

  await request(charlie, 'leave')
  await until(() => alice.state.game.participants.find((entry) => entry.id === charlie.state.me)?.left)
  assert.equal((await submit(bob, 0, firstQuestion.answer)).error, undefined)
  await until(() => [alice, bob].every((socket) => socket.state.game.phase === 'revealed'))
  assert.equal(alice.state.game.results.submissions.length, 2)
  assert.ok(alice.state.game.results.submissions.some((submission) =>
    submission.playerId === alice.state.me && submission.guess === Number(privateGuess),
  ))
  assert.equal(alice.state.game.standings.find((entry) => entry.playerId === alice.state.me).eliminated, true)

  for (let roundIndex = 1; roundIndex < 12; roundIndex++) {
    const before = alice.state.game
    assert.ok((await request(bob, 'action', {
      type: 'fermi-next',
      matchId: before.matchId,
      roundIndex: before.roundIndex,
    })).error)
    assert.equal((await request(alice, 'action', {
      type: 'fermi-next',
      matchId: before.matchId,
      roundIndex: before.roundIndex,
    })).error, undefined)
    await until(() => alice.state.game.roundIndex === roundIndex && alice.state.game.phase === 'submitting')
    const question = FERMI_QUESTIONS.find((item) => item.id === alice.state.game.question.id)
    assert.ok((await submit(alice, roundIndex, question.answer)).error)
    assert.equal((await submit(bob, roundIndex, question.answer)).error, undefined)
    await until(() => [alice, bob].every((socket) =>
      socket.state.game.phase === (roundIndex === 11 ? 'finished' : 'revealed'),
    ))
  }
  assert.equal(alice.state.game.roundIndex, 11)
  await request(alice, 'leave')
  await request(bob, 'leave')
  assert.equal((await request(outsider, 'join', {
    code: competitive.code,
    name: 'Late',
  })).error, 'Room not found.')

  const cooperative = await createRoom('cooperative')
  await startRoom(cooperative)
  for (let roundIndex = 0; roundIndex < 12; roundIndex++) {
    if (roundIndex > 0) {
      const previous = alice.state.game
      assert.equal((await request(alice, 'action', {
        type: 'fermi-next',
        matchId: previous.matchId,
        roundIndex: previous.roundIndex,
      })).error, undefined)
      await until(() => alice.state.game.roundIndex === roundIndex && alice.state.game.phase === 'submitting')
    }
    const question = FERMI_QUESTIONS.find((item) => item.id === alice.state.game.question.id)
    const answer = question.answer
    if (roundIndex === 0) {
      assert.equal((await submit(alice, roundIndex, answer * 10)).error, undefined)
      await until(() => bob.state.game.participants.find((entry) => entry.id === alice.state.me)?.submitted)
      assert.equal(JSON.stringify(bob.state.game).includes(String(answer * 10)), false)
      assert.equal((await submit(bob, roundIndex, answer / 10)).error, undefined)
      assert.equal((await submit(charlie, roundIndex, answer)).error, undefined)
      await until(() => alice.state.game.phase === 'revealed')
      assert.ok(Math.abs(alice.state.game.results.teamEstimate - answer) < answer * 1e-10)
      assert.equal(alice.state.game.results.submissions.length, 3)
    } else {
      for (const socket of [alice, bob, charlie]) {
        assert.equal((await submit(socket, roundIndex, answer)).error, undefined)
      }
    }
    await until(() => [alice, bob, charlie].every((socket) =>
      socket.state.game.phase === (roundIndex === 11 ? 'finished' : 'revealed'),
    ))
  }
  assert.equal(alice.state.game.roundIndex, 11)
  assert.equal(alice.state.game.phase, 'finished')
  await request(alice, 'leave')
  await request(bob, 'leave')
  await request(charlie, 'leave')
})
