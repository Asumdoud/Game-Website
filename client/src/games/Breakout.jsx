import { useCallback, useEffect, useRef, useState } from 'react'
import { BRICK_COLS, HEIGHT, WIDTH, createBreakout, breakoutStep } from '../../../shared/breakout-rules.mjs'
import { isFreshReadyLaunch } from '../game-start-boundaries.mjs'
import { createPlayEventId, reportPlayStart } from '../play-counts.mjs'
import './breakout.css'

const BRICK_COLORS = ['#ff6b6b', '#ff9f43', '#ffd166', '#06d6a0', '#4cc9f0']
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

function Board({ game, onMove, onLaunch, onPause, locked = false }) {
  const canvas = useRef(null)
  const paddleCenter = useRef(game.paddle + 50)
  const wallMotion = useRef({ level: game.level, score: game.score, startedAt: null })
  const impact = useRef({ id: game.feedback?.id ?? 0, at: 0, x: 0, y: 0 })

  useEffect(() => {
    paddleCenter.current = game.paddle + 50
  }, [game.paddle])

  useEffect(() => {
    const node = canvas.current
    const ctx = node?.getContext('2d')
    if (!ctx) return undefined

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const now = performance.now()
    const wall = wallMotion.current
    if (wall.startedAt === null || wall.level !== game.level || game.score < wall.score) {
      wallMotion.current = { level: game.level, score: game.score, startedAt: now }
    } else wall.score = game.score

    if (game.feedback && game.feedback.id > impact.current.id) {
      impact.current = { ...game.feedback, at: now }
    }

    const draw = (time) => {
      ctx.clearRect(0, 0, WIDTH, HEIGHT)
      const elapsed = time - wallMotion.current.startedAt
      const revealDuration = reducedMotion ? 0 : 1150

      game.bricks.forEach((brick, index) => {
        if (!brick.alive) return
        const row = Math.floor(index / BRICK_COLS)
        const column = index % BRICK_COLS
        const revealOrder = row * BRICK_COLS + (row % 2 ? BRICK_COLS - column - 1 : column)
        const progress = reducedMotion ? 1 : clamp((elapsed - revealOrder * 15) / 300, 0, 1)
        const eased = 1 - (1 - progress) ** 3
        const color = BRICK_COLORS[row % BRICK_COLORS.length]

        if (progress < 1) {
          const cellFade = 1 - eased
          ctx.fillStyle = color
          ctx.globalAlpha = cellFade
          for (let cellY = 0; cellY < 3; cellY += 1) {
            for (let cellX = 0; cellX < 6; cellX += 1) {
              const scatter = cellFade * ((cellX % 2 ? 1 : -1) * 1.5)
              ctx.fillRect(brick.x + cellX * 10 + 1 + scatter, brick.y + cellY * 7 + 1 - scatter, 8 + eased * 2, 5 + eased * 2)
            }
          }
        }

        ctx.globalAlpha = eased
        const gradient = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + 21)
        gradient.addColorStop(0, color)
        gradient.addColorStop(1, '#111827')
        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.roundRect(brick.x, brick.y, 60, 21, 5)
        ctx.fill()
        ctx.globalAlpha = eased * 0.24
        ctx.fillStyle = '#fff'
        ctx.fillRect(brick.x + 5, brick.y + 3, 50, 2)
        ctx.globalAlpha = 1
      })

      if (game.status === 'ready') {
        ctx.save()
        ctx.setLineDash([4, 7])
        ctx.strokeStyle = 'rgba(199, 210, 254, .38)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(game.ball.x, game.ball.y + 9)
        ctx.lineTo(game.ball.x, 438)
        ctx.stroke()
        ctx.restore()
      }

      const paddleGradient = ctx.createLinearGradient(0, 438, 0, 450)
      paddleGradient.addColorStop(0, '#ddd6fe')
      paddleGradient.addColorStop(1, '#8b5cf6')
      ctx.fillStyle = paddleGradient
      ctx.shadowColor = 'rgba(167, 139, 250, .65)'
      ctx.shadowBlur = 12
      ctx.beginPath()
      ctx.roundRect(game.paddle, 438, 100, 12, 6)
      ctx.fill()
      ctx.shadowBlur = 0

      if (game.status === 'playing') {
        for (let step = 3; step > 0; step -= 1) {
          ctx.globalAlpha = 0.055 * (4 - step)
          ctx.fillStyle = '#fff'
          ctx.beginPath()
          ctx.arc(game.ball.x - game.ball.vx * step * 1.2, game.ball.y - game.ball.vy * step * 1.2, 5, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1

      const impactAge = time - impact.current.at
      if (impact.current.at && impactAge < 180) {
        const strength = 1 - impactAge / 180
        ctx.strokeStyle = `rgba(255, 255, 255, ${strength * 0.55})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(impact.current.x, impact.current.y, 6 + (1 - strength) * 12, 0, Math.PI * 2)
        ctx.stroke()
      }

      ctx.fillStyle = '#fff'
      ctx.shadowColor = '#fff'
      ctx.shadowBlur = 15
      ctx.beginPath()
      ctx.arc(game.ball.x, game.ball.y, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0

      if (game.status === 'paused' || game.status === 'lost') {
        ctx.fillStyle = 'rgba(5, 10, 22, .62)'
        ctx.fillRect(0, 0, WIDTH, HEIGHT)
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.font = '600 26px system-ui, sans-serif'
        ctx.fillText(game.status === 'paused' ? 'Paused' : 'Game over', WIDTH / 2, HEIGHT / 2)
        ctx.textAlign = 'start'
      }

      if (!reducedMotion && elapsed < revealDuration || impact.current.at && impactAge < 180) {
        frame = requestAnimationFrame(draw)
      }
    }

    let frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [game])

  useEffect(() => {
    if (locked || !['ready', 'playing'].includes(game.status)) return undefined
    let frame
    let last = 0
    const tick = (time) => {
      if (time - last >= 16) {
        onMove({ paddle: paddleCenter.current })
        last = time
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [game.status, locked, onMove])

  const getCenter = (event) => {
    const rect = canvas.current.getBoundingClientRect()
    return clamp((event.clientX - rect.left) * WIDTH / rect.width, 50, WIDTH - 50)
  }
  const move = (event) => {
    if (locked) return
    const center = getCenter(event)
    paddleCenter.current = center
    onMove({ paddle: center })
  }
  const tap = (event) => {
    if (locked) return
    event.currentTarget.focus()
    const center = getCenter(event)
    paddleCenter.current = center
    onMove({ paddle: center })
    if (game.status === 'ready') onLaunch({ paddle: center })
  }
  const keyDown = (event) => {
    if (locked) return
    const key = event.key.toLowerCase()
    if (['arrowleft', 'arrowright', ' ', 'enter', 'escape'].includes(key)) event.preventDefault()
    if (key === 'arrowleft' || key === 'a') {
      paddleCenter.current = clamp(paddleCenter.current - 38, 50, WIDTH - 50)
      onMove({ paddle: paddleCenter.current })
    } else if (key === 'arrowright' || key === 'd') {
      paddleCenter.current = clamp(paddleCenter.current + 38, 50, WIDTH - 50)
      onMove({ paddle: paddleCenter.current })
    } else if (!event.repeat && [' ', 'enter'].includes(key)) {
      if (game.status === 'ready') onLaunch({ paddle: paddleCenter.current })
      else if (game.status === 'playing' || game.status === 'paused') onPause({ paddle: paddleCenter.current })
    } else if (!event.repeat && key === 'escape' && ['ready', 'playing', 'paused'].includes(game.status)) {
      onPause({ paddle: paddleCenter.current })
    }
  }

  return <canvas
    ref={canvas}
    className="breakout-board"
    width={WIDTH}
    height={HEIGHT}
    tabIndex={0}
    aria-label="Breakout game board. Focus this board for keyboard controls."
    aria-describedby="breakout-controls"
    onPointerMove={move}
    onPointerDown={tap}
    onKeyDown={keyDown}
  />
}

export default function Breakout({ room, action, connected = true }) {
  const [solo, setSolo] = useState(createBreakout)
  const game = room?.game || solo
  const last = useRef(0)
  const soloLaunchReported = useRef(false)
  const send = useCallback((input) => {
    const now = performance.now()
    const critical = input.launch || input.pause
    if (!critical && now - last.current < 15) return
    last.current = now
    if (room) action({ type: 'breakout-input', ...input })
    else setSolo((current) => breakoutStep(current, input, 1))
  }, [room, action])
  const launch = useCallback((input = {}) => {
    const launchInput = { paddle: game.paddle + 50, ...input, launch: true }
    const freshSoloLaunch = isFreshReadyLaunch({
      solo: !room,
      status: game.status,
      alreadyReported: soloLaunchReported.current,
    })
    const started = !room && breakoutStep(game, launchInput, 1).status === 'playing'
    send(launchInput)
    if (freshSoloLaunch && started) {
      soloLaunchReported.current = true
      void reportPlayStart({ gameId: 'breakout-solo', eventId: createPlayEventId() })
    }
  }, [game, room, send])
  const pause = useCallback((input = {}) => send({ paddle: game.paddle + 50, ...input, pause: true }), [game.paddle, send])
  const reset = () => {
    if (room) return action({ type: 'breakout-restart' })
    soloLaunchReported.current = false
    setSolo(createBreakout())
  }

  if (room?.phase === 'lobby') return <section className="breakout" aria-label="Breakout room setup">
    <span className="eyebrow">ARCADE · BREAKOUT</span>
    <h2>Choose your rally</h2>
    <p>Original mosaic-to-bricks art and classic paddle physics. Race privately or share one board together.</p>
    <label className="breakout-mode">Mode <select disabled={!connected || room.me !== room.hostId} value={room.breakoutMode} onChange={(event) => action({ type: 'breakout-options', mode: event.target.value })}>
      <option value="competitive">Competitive race · private boards</option>
      <option value="cooperative">Co-op · shared board</option>
    </select></label>
    <p>{room.players.length < 2 ? 'Invite one friend to begin.' : room.breakoutMode === 'cooperative' ? 'Everyone can steer one shared paddle and score.' : 'Each player races a private board; first to clear the wall wins.'}</p>
    <button className="primary" disabled={!connected || room.me !== room.hostId || room.players.length < 2} onClick={() => action({ type: 'start' })}>{room.me === room.hostId ? 'Start match →' : 'Waiting for host'}</button>
  </section>

  const instructions = game.status === 'ready'
    ? 'Move the paddle with your mouse, drag or touch. Click/tap the board or press Space / Enter to serve. Use ← / → or A / D to steer.'
    : game.status === 'paused'
      ? 'Paused. Press Space / Enter, Escape, or Resume to continue.'
      : game.status === 'lost'
        ? 'Game over. Choose Play again to restart the rally.'
        : 'Ball in play. Steer with mouse, drag, touch, ← / → or A / D. Press Space / Enter or Escape to pause.'

  return <section className="breakout" aria-label="Breakout">
    <header className="breakout-head">
      <div><span className="eyebrow">ARCADE · ORIGINAL MOSAIC ART</span><h2>Breakout</h2></div>
      <div className="breakout-stats" aria-label="Game statistics">
        <b aria-label={`Score ${game.score}`}>{game.score.toLocaleString()}<small>SCORE</small></b>
        <b aria-label={`${game.lives} lives`}>{game.lives}<small>LIVES</small></b>
        <b aria-label={`Level ${game.level}`}>{game.level}<small>LEVEL</small></b>
      </div>
    </header>
    <p className="breakout-help" id="breakout-controls" role="status">{instructions}</p>
    <div className={`breakout-frame${game.status === 'paused' ? ' is-paused' : ''}`}>
      <Board game={game} onMove={send} onLaunch={launch} onPause={pause} locked={!connected || game.status === 'lost'} />
    </div>
    <div className="breakout-actions">
      <button onClick={() => launch({ paddle: game.paddle + 50 })} disabled={!connected || game.status !== 'ready'}>Serve ball</button>
      <button onClick={() => pause({ paddle: game.paddle + 50 })} disabled={!connected || game.status === 'lost'}>{game.status === 'paused' ? 'Resume' : 'Pause'}</button>
      <button onClick={reset} disabled={!connected}>{game.status === 'lost' ? 'Play again' : 'Restart game'}</button>
    </div>
    {room && <p className="breakout-room-note">{room.game?.mode === 'cooperative' ? 'Co-op: one shared paddle and score; everyone can steer and pause.' : 'Race: your own private board. First player to clear the wall wins.'}</p>}
  </section>
}
