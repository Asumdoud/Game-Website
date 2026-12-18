import assert from 'node:assert/strict'
import path from 'node:path'
import React from 'react'
import { after, before, test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'
import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import { getFermiRoomInput } from './fermi-room-input.mjs'
import { createFermiRun, submitFermiGuess } from './fermi-run.mjs'

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null },
})

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
let Fermi
let viteServer

before(async () => {
  const { createServer } = await import('vite')
  viteServer = await createServer({
    configFile: path.join(projectRoot, 'client/vite.config.js'),
    root: path.join(projectRoot, 'client'),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  })
  const fermiModule = await viteServer.ssrLoadModule('/src/games/Fermi.jsx')
  Fermi = fermiModule.default
})

after(async () => {
  if (viteServer) await viteServer.close()
})

function makeRoom({
  me = 'alice',
  hostId = 'alice',
  phase = 'lobby',
  mode = 'competitive',
  gamePhase = 'submitting',
  submittedByMe = false,
} = {}) {
  const players = [
    { id: 'alice', name: 'Alice', score: 2, connected: true },
    { id: 'bob', name: 'Bob', score: 2, connected: true },
  ]
  const room = {
    type: 'fermi',
    code: 'ROOM-CODE',
    phase,
    me,
    hostId,
    players,
    fermiMode: mode,
    listed: false,
  }
  if (phase === 'lobby') return room

  const participants = players.map((player) => ({
    id: player.id,
    name: player.name,
    connected: true,
    eligible: true,
    submitted: player.id === 'alice' ? submittedByMe : false,
    eliminated: false,
    left: false,
  }))
  room.game = {
    matchId: 'match-1',
    mode,
    phase: gamePhase,
    roundIndex: 2,
    roundCount: 12,
    question: {
      id: 'sample-question',
      prompt: 'How many seconds are in a day?',
      unit: 'seconds',
      category: 'time',
      tier: 'easy',
      ...(gamePhase === 'revealed' || gamePhase === 'finished'
        ? {
            answer: 86_400,
            derivation: ['24 hours × 60 minutes per hour × 60 seconds per minute.'],
            sources: [{
              title: 'SI Brochure',
              publisher: 'BIPM',
              url: 'https://www.bipm.org/en/publications/si-brochure',
              edition: '9th edition',
              inputs: [],
            }],
          }
        : {}),
    },
    participants,
    submittedByMe,
    standings: [
      { playerId: 'alice', name: 'Alice', streak: 2, eliminated: false, left: false },
      { playerId: 'bob', name: 'Bob', streak: 2, eliminated: false, left: false },
    ],
    ...(gamePhase === 'revealed' || gamePhase === 'finished'
      ? {
          results: {
            submissions: [
              {
                playerId: 'alice',
                guess: 80_000,
                errorLog10: Math.abs(Math.log10(80_000) - Math.log10(86_400)),
                verdict: 'close',
                survives: true,
                direction: 'low',
              },
              {
                playerId: 'bob',
                guess: 90_000,
                errorLog10: Math.abs(Math.log10(90_000) - Math.log10(86_400)),
                verdict: 'close',
                survives: true,
                direction: 'high',
              },
            ],
            ...(mode === 'cooperative'
              ? {
                  teamEstimate: 84_852.8137423857,
                  teamResult: {
                    errorLog10: Math.abs(Math.log10(84_852.8137423857) - Math.log10(86_400)),
                    verdict: 'bullseye',
                    survives: true,
                    direction: 'low',
                  },
                }
              : {}),
          },
        }
      : {}),
  }
  return room
}

function render(room, connected = true) {
  return renderToStaticMarkup(React.createElement(Fermi, {
    room,
    action: () => {},
    connected,
  }))
}

test('a zero-score run tied with the best is not announced as a new record', () => {
  const startedAt = Date.now()
  const run = createFermiRun('tied-best', { startedAt })
  const question = FERMI_QUESTIONS.find((item) => item.id === run.currentQuestionId)
  const finishedRun = submitFermiGuess(run, String(question.answer * 100), { now: startedAt + 1 })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key) {
        if (key === 'afterhours-fermi-run-v1') return JSON.stringify(finishedRun)
        if (key === 'afterhours-fermi-best-v1') return '0'
        return null
      },
    },
  })

  try {
    const html = render()

    assert.match(html, /Your best streak remains 0\./)
    assert.doesNotMatch(html, /new best streak/i)
  } finally {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => null },
    })
  }
})

test('Fermi lobby offers host-controlled modes and an untimed 12-question start', () => {
  const html = render(makeRoom())

  assert.match(html, /Competitive/)
  assert.match(html, /Cooperative/)
  assert.match(html, /twelve questions maximum/i)
  assert.match(html, /no timer/i)
  assert.match(html, /Start.*Fermi/i)
  assert.match(html, /name="fermi-mode"/)
})

test('non-hosts cannot change mode or start the match', () => {
  const room = makeRoom({ me: 'bob', hostId: 'alice' })
  const html = render(room)

  assert.match(html, /<fieldset[^>]*disabled/)
  assert.match(html, /<button[^>]*disabled[^>]*>Waiting for the host<\/button>/i)
})

test('host cannot start before two players join', () => {
  const room = makeRoom()
  room.players = [room.players[0]]
  const html = render(room)

  assert.match(html, /<button[^>]*disabled[^>]*>Invite one friend to begin<\/button>/i)
})

test('submitting players see waiting state but no guess or unrevealed answer material', () => {
  const html = render(makeRoom({
    phase: 'playing',
    gamePhase: 'submitting',
    submittedByMe: true,
  }))

  assert.match(html, /How many seconds are in a day/)
  assert.match(html, /waiting/i)
  assert.doesNotMatch(html, /86,?400|80,?000|90,?000|SI Brochure|24 hours/)
  assert.match(html, /<button class="primary" type="submit" disabled="">Estimate submitted<\/button>/)
  assert.match(html, /Your estimate is locked\. Waiting for Bob\./)
})

test('reveals every estimate, answer, derivation, source and individual streak result together', () => {
  const html = render(makeRoom({ phase: 'playing', gamePhase: 'revealed' }))

  assert.match(html, /Alice/)
  assert.match(html, /Bob/)
  assert.match(html, /80,000/)
  assert.match(html, /90,000/)
  assert.match(html, /86,400/)
  assert.match(html, /24 hours × 60 minutes per hour/)
  assert.match(html, /https:\/\/www\.bipm\.org\/en\/publications\/si-brochure/)
  assert.match(html, /<section class="fermi-reveal" aria-label="Round results and answer">/)
  assert.match(html, /<p class="fermi-room-announcement sr-only" role="status" aria-live="polite">Close\. You survive this question\.<\/p>/)
  assert.match(html, /Next question/)
})

test('cooperative reveal shows the shared geometric-mean estimate and each contribution', () => {
  const html = render(makeRoom({
    phase: 'playing',
    mode: 'cooperative',
    gamePhase: 'revealed',
  }))

  assert.match(html, /team estimate/i)
  assert.match(html, /84,852/)
  assert.match(html, /geometric mean/i)
  assert.match(html, /80,000/)
  assert.match(html, /90,000/)
  assert.match(html, /<p class="fermi-room-announcement sr-only" role="status" aria-live="polite">The team survives this question\.<\/p>/)
})

test('finished match exposes the final result and omits continue controls', () => {
  const html = render(makeRoom({
    phase: 'finished',
    gamePhase: 'finished',
  }))

  assert.match(html, /Match complete/)
  assert.match(html, /86,400/)
  assert.match(html, /<span>Questions played<\/span><strong>3<\/strong>/)
  assert.doesNotMatch(html, /Next question/)
})

test('room draft survives same-round snapshots and clears when the round changes', () => {
  const saved = { roundKey: 'match-1:2', value: '24 * 60 * 60' }

  assert.deepEqual(getFermiRoomInput(saved, 'match-1:2'), saved)
  assert.deepEqual(getFermiRoomInput(saved, 'match-1:3'), {
    roundKey: 'match-1:3',
    value: '',
  })
})
