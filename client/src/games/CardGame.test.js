import assert from 'node:assert/strict'
import path from 'node:path'
import React from 'react'
import { after, before, test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { fileURLToPath } from 'node:url'

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null },
})

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
let CardGame
let viteServer

before(async () => {
  const { createServer } = await import('vite')
  viteServer = await createServer({
    configFile: path.join(projectRoot, 'client/vite.config.js'),
    root: path.join(projectRoot, 'client'),
    server: { middlewareMode: true },
    appType: 'custom',
  })
  CardGame = (await viteServer.ssrLoadModule('/src/games/CardGame.jsx')).default
})

after(async () => {
  if (viteServer) await viteServer.close()
})

function makeRoom({ me = 'host', mode = 'classic' } = {}) {
  return {
    me,
    hostId: 'host',
    phase: mode === 'practice' ? 'practice' : 'submit',
    enabled: [],
    packs: [],
    cardOptions: { target: 0 },
    players: [
      { id: 'host', name: 'Host', score: 0 },
      { id: 'judge', name: 'Judge', score: 0 },
      { id: 'player', name: 'Player', score: 0 },
    ],
    game: {
      round: 1,
      roundsPlayed: 0,
      temporaryPlaysEnabled: null,
      temporaryWager: 1,
      roundId: 'round-1',
      czarId: 'judge',
      prompt: 'A test prompt.',
      pick: 1,
      draw: 0,
      hand: [{ id: 'answer-1', text: 'A test answer.' }],
      submitted: false,
      submittedCount: 0,
      requiredCount: 2,
      submissions: [],
      winner: null,
      winnerPot: 0,
      copies: 1,
      mode,
      practicePrompts: [],
    },
  }
}

function render(room) {
  return renderToStaticMarkup(
    React.createElement(CardGame, { room, action: () => {}, connected: true }),
  )
}

test('renders the unresolved temporary-play decision only for the host', () => {
  const html = render(makeRoom())

  assert.match(html, /Allow temporary plays/)
  assert.match(html, /Use normal hands only/)
  assert.doesNotMatch(html, /class="card-hand"|Submit answer|Write a temporary play/)
})

test('shows non-hosts a waiting notice without play controls before the host decides', () => {
  const html = render(makeRoom({ me: 'player' }))

  assert.match(html, /Waiting for the host to decide/)
  assert.doesNotMatch(
    html,
    /Allow temporary plays|Use normal hands only|class="card-hand"|Submit answer|Write a temporary play/,
  )
})

test('shows either match-wide decision as a fixed status throughout every game phase', () => {
  for (const [enabled, status] of [
    [true, 'Temporary plays enabled for this match'],
    [false, 'Normal hands only for this match'],
  ]) {
    for (const phase of ['submit', 'judge', 'result', 'finished']) {
      const room = makeRoom()
      room.game.temporaryPlaysEnabled = enabled
      room.phase = phase
      const html = render(room)

      assert.match(html, new RegExp(`role="status"[^>]*>${status}<`), `${status} in ${phase}`)
      assert.doesNotMatch(html, /Allow temporary plays|Use normal hands only/)
    }
  }
})

test('does not render the temporary-play decision or fixed status in Practice', () => {
  for (const temporaryPlaysEnabled of [null, true, false]) {
    const room = makeRoom({ mode: 'practice' })
    room.game.temporaryPlaysEnabled = temporaryPlaysEnabled
    const html = render(room)

    assert.doesNotMatch(
      html,
      /Allow temporary plays|Use normal hands only|Waiting for the host to decide|Temporary plays enabled for this match|Normal hands only for this match/,
    )
    assert.match(html, /Preview combination/)
  }
})

test('separates the temporary stake return from the round point and ordinary wager pot', () => {
  const room = makeRoom()
  room.phase = 'result'
  room.game.winner = {
    playerId: 'player',
    texts: ['<script>alert(1)</script>'],
    temporaryWager: 2,
  }
  room.game.winnerPot = 3

  const html = render(room)

  assert.match(html, /One normal round point awarded/)
  assert.match(html, /3 points from the ordinary wager pot/)
  assert.match(html, /2 points returned from the temporary stake/)
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(html, /including any returned stake|<script>/)
})
