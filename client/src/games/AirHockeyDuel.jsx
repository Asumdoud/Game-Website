import { useEffect, useMemo, useRef, useState } from 'react'
import {
  chooseBotCommand,
  createBotMemory,
} from '../../../shared/air-hockey-duel/controller.mjs'
import { createDuelConfig } from '../../../shared/air-hockey-duel/config.mjs'
import {
  DEFAULT_DIFFICULTY_ID,
  DIFFICULTY_PROFILES,
  resolveDifficultyProfile,
} from '../../../shared/air-hockey-duel/difficulty.mjs'
import { stepSimulation } from '../../../shared/air-hockey-duel/physics.mjs'
import {
  createInitialState,
  pauseMatch as pauseDuelMatch,
  restartMatch as restartDuelMatch,
  resumeMatch as resumeDuelMatch,
  startMatch as startDuelMatch,
} from '../../../shared/air-hockey-duel/state.mjs'
import { createDuelProfiler } from './air-hockey-duel-profiler.mjs'
import { goalAnnouncement } from './air-hockey-duel-feedback.mjs'
import { createPlayEventId, reportPlayStart } from '../play-counts.mjs'
import { isFreshDuelStart } from '../game-start-boundaries.mjs'
import './air-hockey-duel.css'

const MAX_CATCH_UP_STEPS = 8
const MAX_FRAME_GAP_SECONDS = 0.1
const KEYBOARD_REACH = 260
const DIRECTIONS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function viewFromState(state) {
  return {
    phase: state.phase,
    playerScore: state.score.player,
    botScore: state.score.bot,
  }
}

function humanTargetForStep(state, keys, pointerTarget) {
  let dx = 0
  let dy = 0
  if (keys.has('left')) dx -= 1
  if (keys.has('right')) dx += 1
  if (keys.has('up')) dy -= 1
  if (keys.has('down')) dy += 1
  const distance = Math.hypot(dx, dy)
  if (distance === 0) return pointerTarget

  return {
    x: state.player.hx + (dx / distance) * KEYBOARD_REACH,
    y: state.player.hy + (dy / distance) * KEYBOARD_REACH,
  }
}

function drawMallet(context, x, y, radius, color, highlight) {
  context.save()
  context.shadowColor = color
  context.shadowBlur = 10
  context.fillStyle = '#081722'
  context.beginPath()
  context.arc(x, y, radius + 3, 0, Math.PI * 2)
  context.fill()
  context.shadowBlur = 0
  context.fillStyle = color
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fill()
  context.lineWidth = 4
  context.strokeStyle = highlight
  context.stroke()
  context.fillStyle = 'rgba(255, 255, 255, 0.66)'
  context.beginPath()
  context.arc(x - radius * 0.23, y - radius * 0.25, radius * 0.16, 0, Math.PI * 2)
  context.fill()
  context.restore()
}

function setWorldTransform(context, table) {
  const canvas = context.canvas
  const scaleX = canvas.width / (table.xMax - table.xMin)
  const scaleY = canvas.height / (table.yMax - table.yMin)
  context.setTransform(scaleX, 0, 0, scaleY, -table.xMin * scaleX, -table.yMin * scaleY)
}

function drawStaticRink(context, config) {
  const { table } = config
  const width = table.xMax - table.xMin
  const height = table.yMax - table.yMin

  context.fillStyle = '#071723'
  context.fillRect(table.xMin, table.yMin, width, height)
  const surface = context.createLinearGradient(table.xMin, table.yMin, table.xMax, table.yMax)
  surface.addColorStop(0, '#1f5262')
  surface.addColorStop(0.5, '#123746')
  surface.addColorStop(1, '#1a4a58')
  context.fillStyle = surface
  context.fillRect(table.xMin + 20, table.yMin + 20, width - 40, height - 40)

  context.strokeStyle = 'rgba(26, 70, 88, 0.48)'
  context.lineWidth = 9
  context.strokeRect(table.xMin + 20, table.yMin + 20, width - 40, height - 40)
  context.strokeStyle = 'rgba(183, 236, 229, 0.68)'
  context.lineWidth = 5
  context.strokeRect(table.xMin + 20, table.yMin + 20, width - 40, height - 40)
  context.setLineDash([14, 14])
  context.lineWidth = 3
  context.strokeStyle = 'rgba(162, 233, 226, 0.34)'
  context.beginPath()
  context.moveTo(table.xMin + 22, table.centerY)
  context.lineTo(table.xMax - 22, table.centerY)
  context.stroke()
  context.setLineDash([])
  context.beginPath()
  context.arc(table.centerX, table.centerY, 92, 0, Math.PI * 2)
  context.stroke()

  const goalWidth = table.goalXMax - table.goalXMin
  context.fillStyle = '#061119'
  context.fillRect(table.goalXMin, table.yMin + 12, goalWidth, 26)
  context.fillRect(table.goalXMin, table.yMax - 38, goalWidth, 26)
  context.strokeStyle = 'rgba(255, 255, 255, 0.44)'
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(table.goalXMin, table.yMin + 42)
  context.lineTo(table.goalXMax, table.yMin + 42)
  context.moveTo(table.goalXMin, table.yMax - 42)
  context.lineTo(table.goalXMax, table.yMax - 42)
  context.stroke()

  context.save()
  context.setLineDash([])
  context.strokeStyle = 'rgba(210, 245, 239, 0.12)'
  context.lineWidth = 2
  for (let index = 1; index <= 3; index += 1) {
    const y = table.yMin + 70 + index * ((height - 140) / 5)
    context.beginPath()
    context.moveTo(table.xMin + 64, y)
    context.lineTo(table.xMax - 64, y)
    context.stroke()
  }
  context.restore()
}

const rinkCaches = new WeakMap()
const rinkGeometryKeys = ['xMin', 'xMax', 'yMin', 'yMax', 'centerX', 'centerY', 'goalXMin', 'goalXMax']

function ensureRinkCache(canvas, config) {
  const cached = rinkCaches.get(canvas)
  const { table } = config
  if (cached && cached.rink.width === canvas.width && cached.rink.height === canvas.height
    && rinkGeometryKeys.every((key) => cached.table[key] === table[key])) return cached.rink

  const rink = document.createElement('canvas')
  rink.width = canvas.width
  rink.height = canvas.height
  const context = rink.getContext('2d')
  setWorldTransform(context, table)
  drawStaticRink(context, config)
  rinkCaches.set(canvas, { rink, table: { ...table } })
  return rink
}

function drawInterpolated(context, previous, current, alpha, config) {
  if (!context || !current) return

  const { table, puck, mallet } = config
  const canvas = context.canvas
  const rinkCache = ensureRinkCache(canvas, config)
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.drawImage(rinkCache, 0, 0)
  setWorldTransform(context, table)

  const canInterpolate = previous
    && previous.phase === 'playing'
    && current.phase === 'playing'
    && previous.score.player === current.score.player
    && previous.score.bot === current.score.bot
  const amount = canInterpolate ? clamp(alpha, 0, 1) : 1
  const lerp = (before, after) => before + (after - before) * amount
  const puckX = canInterpolate ? lerp(previous.puck.px, current.puck.px) : current.puck.px
  const puckY = canInterpolate ? lerp(previous.puck.py, current.puck.py) : current.puck.py
  const botX = canInterpolate ? lerp(previous.bot.mx, current.bot.mx) : current.bot.mx
  const botY = canInterpolate ? lerp(previous.bot.my, current.bot.my) : current.bot.my
  const playerX = canInterpolate ? lerp(previous.player.hx, current.player.hx) : current.player.hx
  const playerY = canInterpolate ? lerp(previous.player.hy, current.player.hy) : current.player.hy

  drawMallet(context, botX, botY, mallet.radius, '#d94d70', '#6d9fff')
  drawMallet(context, playerX, playerY, mallet.radius, '#22a9ae', '#72f0dc')
  context.save()
  context.fillStyle = '#081722'
  context.beginPath()
  context.arc(puckX, puckY, puck.radius + 3, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = '#fff9dc'
  context.shadowColor = '#fff2a6'
  context.shadowBlur = 12
  context.beginPath()
  context.arc(puckX, puckY, puck.radius, 0, Math.PI * 2)
  context.fill()
  context.shadowBlur = 0
  context.lineWidth = 3
  context.strokeStyle = '#d9a43f'
  context.stroke()
  context.restore()
}

export default function AirHockeyDuel() {
  const canvasRef = useRef(null)
  const [config] = useState(() => createDuelConfig())
  const [difficultyId, setDifficultyId] = useState(DEFAULT_DIFFICULTY_ID)
  const difficulty = useMemo(
    () => resolveDifficultyProfile(difficultyId, config),
    [config, difficultyId],
  )
  const difficultyIndex = DIFFICULTY_PROFILES.findIndex((profile) => profile.id === difficultyId)
  const [initialState] = useState(() => createInitialState(config))
  const [view, setView] = useState(() => viewFromState(initialState))
  const [lastGoal, setLastGoal] = useState(null)
  const [goalCue, setGoalCue] = useState(null)
  useEffect(() => {
    if (!goalCue) return undefined
    const timer = window.setTimeout(() => setGoalCue(null), 1200)
    return () => window.clearTimeout(timer)
  }, [goalCue])
  const viewRef = useRef(view)
  const simulationRef = useRef(initialState)
  const previousRef = useRef(initialState)
  const currentRef = useRef(initialState)
  const botMemoryRef = useRef(createBotMemory(config, difficulty))
  const inputRef = useRef({
    target: { x: initialState.player.hx, y: initialState.player.hy },
    pointerHeld: false,
  })
  const keysRef = useRef(new Set())
  const accumulatorRef = useRef(0)
  const lastFrameRef = useRef(null)
  const lastProfiledFrameRef = useRef(null)
  const requestRenderRef = useRef(null)
  const seedRef = useRef(1)

  function publishState(state) {
    const nextView = viewFromState(state)
    const previousView = viewRef.current
    if (previousView.phase === nextView.phase
      && previousView.playerScore === nextView.playerScore
      && previousView.botScore === nextView.botScore) return
    viewRef.current = nextView
    setView(nextView)
    requestRenderRef.current?.()
  }

  function replaceSimulation(state, resetBot = false) {
    simulationRef.current = state
    previousRef.current = state
    currentRef.current = state
    inputRef.current.target = { x: state.player.hx, y: state.player.hy }
    inputRef.current.pointerHeld = false
    keysRef.current.clear()
    accumulatorRef.current = 0
    lastFrameRef.current = null
    lastProfiledFrameRef.current = null
    if (resetBot) botMemoryRef.current = createBotMemory(config, difficulty)
    publishState(state)
    // A restart can replace the world without changing its phase or score.
    requestRenderRef.current?.()
  }

  function updatePointerTarget(event) {
    const rectangle = event.currentTarget.getBoundingClientRect()
    if (rectangle.width === 0 || rectangle.height === 0) return
    const { table } = config
    const horizontal = clamp((event.clientX - rectangle.left) / rectangle.width, 0, 1)
    const vertical = clamp((event.clientY - rectangle.top) / rectangle.height, 0, 1)
    inputRef.current.target = {
      x: table.xMin + horizontal * (table.xMax - table.xMin),
      y: table.yMin + vertical * (table.yMax - table.yMin),
    }
  }

  function startMatch() {
    const current = simulationRef.current
    const next = startDuelMatch(current)
    if (next === current) return
    const freshStart = isFreshDuelStart({
      action: 'start',
      previousPhase: current.phase,
      nextPhase: next.phase,
    })
    replaceSimulation(next)
    if (freshStart) {
      void reportPlayStart({ gameId: 'air-hockey-duel', eventId: createPlayEventId() })
    }
  }

  function pauseMatch() {
    replaceSimulation(pauseDuelMatch(simulationRef.current))
  }

  function resumeMatch() {
    replaceSimulation(resumeDuelMatch(simulationRef.current))
  }

  function restartMatch() {
    seedRef.current += 1
    const next = restartDuelMatch(config, seedRef.current)
    replaceSimulation(next, true)
  }

  function changeDifficulty(event) {
    if (viewRef.current.phase === 'playing') return
    const nextProfile = DIFFICULTY_PROFILES[Number(event.currentTarget.value)]
    if (!nextProfile) return
    setDifficultyId(nextProfile.id)
    botMemoryRef.current = createBotMemory(config, nextProfile)
  }

  function handleKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const direction = DIRECTIONS[event.key] || DIRECTIONS[event.key.toLowerCase()]
    if (!direction) return
    event.preventDefault()
    keysRef.current.add(direction)
  }

  function handleKeyUp(event) {
    const direction = DIRECTIONS[event.key] || DIRECTIONS[event.key.toLowerCase()]
    if (!direction) return
    event.preventDefault()
    keysRef.current.delete(direction)
    if (keysRef.current.size === 0 && !inputRef.current.pointerHeld) {
      const player = currentRef.current.player
      inputRef.current.target = { x: player.hx, y: player.hy }
    }
  }

  function clearKeyboardInput() {
    keysRef.current.clear()
    if (!inputRef.current.pointerHeld) {
      const player = currentRef.current.player
      inputRef.current.target = { x: player.hx, y: player.hy }
    }
  }

  function releaseHeldInput() {
    inputRef.current.pointerHeld = false
    keysRef.current.clear()
  }

  useEffect(() => {
    const handleWindowBlur = () => releaseHeldInput()
    window.addEventListener('blur', handleWindowBlur)
    return () => window.removeEventListener('blur', handleWindowBlur)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const context = canvas.getContext('2d')
    const profiler = import.meta.env.DEV
      && new URLSearchParams(window.location.search).get('duelPerf') === '1'
      ? createDuelProfiler()
      : null
    const snapshot = profiler ? () => profiler.snapshot() : null
    if (snapshot) {
      lastProfiledFrameRef.current = null
      window.__AIR_HOCKEY_DUEL_PERF__ = snapshot
    }
    let frameId = null
    function requestDuelRender() {
      if (!document.hidden && frameId === null) frameId = window.requestAnimationFrame(frame)
    }
    function cancelDuelRender() {
      if (frameId !== null) window.cancelAnimationFrame(frameId)
      frameId = null
    }
    const resizeCanvas = () => {
      const rectangle = canvas.getBoundingClientRect()
      const pixelRatio = window.devicePixelRatio || 1
      const width = Math.max(1, Math.round(rectangle.width * pixelRatio))
      const height = Math.max(1, Math.round(rectangle.height * pixelRatio))
      if (canvas.width === width && canvas.height === height) return
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      requestDuelRender()
    }

    let resolutionQuery
    function watchResolution() {
      resolutionQuery?.removeEventListener('change', handleResolutionChange)
      resolutionQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
      resolutionQuery.addEventListener('change', handleResolutionChange, { once: true })
    }
    function handleResolutionChange() {
      watchResolution()
      resizeCanvas()
      requestDuelRender()
    }

    const handleVisibilityChange = () => {
      lastFrameRef.current = null
      accumulatorRef.current = 0
      lastProfiledFrameRef.current = null
      if (document.hidden) {
        cancelDuelRender()
      } else {
        previousRef.current = currentRef.current
        handleResolutionChange()
      }
    }

    const frame = (timestamp) => {
      const workStart = profiler ? performance.now() : 0
      let controllerMs = 0
      let renderMs = 0
      let steps = 0
      let catchUpCapped = false
      const state = simulationRef.current
      if (document.hidden) {
        lastFrameRef.current = null
        accumulatorRef.current = 0
      } else if (state.phase === 'playing') {
        if (lastFrameRef.current !== null) {
          const elapsed = Math.min((timestamp - lastFrameRef.current) / 1000, MAX_FRAME_GAP_SECONDS)
          const accumulated = accumulatorRef.current + elapsed
          const catchUpLimit = config.fixedDt * MAX_CATCH_UP_STEPS
          if (profiler) catchUpCapped = accumulated >= catchUpLimit
          accumulatorRef.current = Math.min(accumulated, catchUpLimit)
          while (accumulatorRef.current >= config.fixedDt && steps < MAX_CATCH_UP_STEPS) {
            const current = simulationRef.current
            if (current.phase !== 'playing') break
            const controllerStart = profiler ? performance.now() : 0
            const decision = chooseBotCommand(current, botMemoryRef.current, config, difficulty)
            if (profiler) controllerMs += performance.now() - controllerStart
            botMemoryRef.current = decision.memory
            const humanTarget = humanTargetForStep(current, keysRef.current, inputRef.current.target)
            const result = stepSimulation(current, {
              humanTarget: { hx: humanTarget.x, hy: humanTarget.y },
              botCommand: decision.command,
              botLimits: difficulty.botLimits,
            }, config)
            if (result.events.length > 0) {
              for (const event of result.events) {
                if (event.type !== 'goal') continue
                const message = goalAnnouncement(event, config.match.targetScore)
                if (message) {
                  setLastGoal(previous => ({ id: (previous?.id ?? 0) + 1, message }))
                  setGoalCue({ message })
                }
                break
              }
            }
            previousRef.current = currentRef.current
            currentRef.current = result.state
            simulationRef.current = result.state
            accumulatorRef.current -= config.fixedDt
            steps += 1
            publishState(result.state)
          }
          if (accumulatorRef.current >= config.fixedDt) {
            accumulatorRef.current %= config.fixedDt
          }
        }
        lastFrameRef.current = timestamp
      } else {
        lastFrameRef.current = null
        accumulatorRef.current = 0
      }

      if (context) {
        const renderStart = profiler ? performance.now() : 0
        drawInterpolated(
          context,
          previousRef.current,
          currentRef.current,
          accumulatorRef.current / config.fixedDt,
          config,
        )
        if (profiler) renderMs = performance.now() - renderStart
      }
      // Keep the handle occupied through the draw: an in-step score/finish
      // invalidation is already covered by this callback.
      frameId = null
      if (viewRef.current.phase === 'playing') requestDuelRender()
      if (profiler) {
        const lastTimestamp = lastProfiledFrameRef.current
        lastProfiledFrameRef.current = frameId === null ? null : timestamp
        profiler.recordFrame({
          frameIntervalMs: lastTimestamp === null ? 0 : timestamp - lastTimestamp,
          workMs: performance.now() - workStart,
          controllerMs,
          renderMs,
          fixedSteps: steps,
          catchUpCapped,
        })
      }
    }

    requestRenderRef.current = requestDuelRender
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resizeCanvas) : null
    observer?.observe(canvas)
    window.addEventListener('resize', resizeCanvas)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    watchResolution()
    resizeCanvas()
    requestDuelRender()
    return () => {
      requestRenderRef.current = null
      cancelDuelRender()
      resolutionQuery?.removeEventListener('change', handleResolutionChange)
      if (snapshot && window.__AIR_HOCKEY_DUEL_PERF__ === snapshot) {
        delete window.__AIR_HOCKEY_DUEL_PERF__
      }
      observer?.disconnect()
      window.removeEventListener('resize', resizeCanvas)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [config, difficulty])

  const status = view.phase === 'ready'
    ? 'Ready. Start the match when you are set.'
    : view.phase === 'paused'
      ? 'Match paused.'
      : view.phase === 'finished'
        ? view.playerScore >= config.match.targetScore ? 'You win the match!' : 'The bot wins this match.'
        : 'Match in progress.'

  return (
    <div className="duel-game">
      <header className="duel-heading">
        <div className="eyebrow">SOLO · FIRST TO SEVEN</div>
        <h1>Air Hockey Duel</h1>
        <p>Take the bottom half and beat the scripted opponent to seven goals.</p>
      </header>
      <div className="duel-layout">
        <div className="duel-board-column">
          <div className="duel-score" aria-label={`Score: You ${view.playerScore}, Bot ${view.botScore}`}>
            <div className="duel-score-side duel-player-score">
              <span>You</span>
              <strong>{view.playerScore}</strong>
            </div>
            <span className="duel-score-divider" aria-hidden="true">:</span>
            <div className="duel-score-side duel-bot-score">
              <span>Bot</span>
              <strong>{view.botScore}</strong>
            </div>
          </div>
          <div className="duel-board-frame">
            <canvas
              ref={canvasRef}
              className="duel-board"
              role="img"
              aria-label="Air hockey table. Tap or drag to move. Focus the board and use the arrow keys or W, A, S, D to move your mallet. You defend the bottom goal; the bot defends the top."
              tabIndex={0}
              onPointerDown={(event) => {
                inputRef.current.pointerHeld = true
                keysRef.current.clear()
                updatePointerTarget(event)
                event.currentTarget.setPointerCapture(event.pointerId)
                event.currentTarget.focus()
              }}
              onPointerMove={(event) => {
                if (inputRef.current.pointerHeld) updatePointerTarget(event)
              }}
              onPointerUp={() => { inputRef.current.pointerHeld = false }}
              onPointerCancel={releaseHeldInput}
              onLostPointerCapture={releaseHeldInput}
              onKeyDown={handleKeyDown}
              onKeyUp={handleKeyUp}
              onBlur={clearKeyboardInput}
            />
          </div>
          <p className="duel-board-hint">Tap or drag to move. Focus the board and use arrows or WASD.</p>
          <p className="duel-goal-cue" aria-hidden="true">{goalCue?.message}</p>
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {lastGoal && <span key={lastGoal.id}>{lastGoal.message}</span>}
          </p>
        </div>
        <aside className="duel-controls" aria-label="Match controls and instructions">
          <p className="duel-status">
            {status} Score: {view.playerScore}–{view.botScore}.
          </p>
          <p className="duel-target">First to {config.match.targetScore} goals wins.</p>
          <section className="duel-difficulty" aria-labelledby="duel-difficulty-label">
            <div className="duel-difficulty-heading">
              <label id="duel-difficulty-label" htmlFor="duel-difficulty">Bot difficulty</label>
              <span id="duel-difficulty-value">{difficulty.label}</span>
            </div>
            <input
              id="duel-difficulty"
              className="duel-difficulty-slider"
              type="range"
              min="0"
              max={DIFFICULTY_PROFILES.length - 1}
              step="1"
              value={difficultyIndex}
              aria-valuetext={difficulty.label}
              aria-describedby="duel-difficulty-note"
              disabled={view.phase === 'playing'}
              onChange={changeDifficulty}
            />
            <div className="duel-difficulty-stops" role="group" aria-label="Difficulty levels">
              {DIFFICULTY_PROFILES.map((profile) => (
                <span
                  key={profile.id}
                  className={profile.id === difficultyId ? 'is-current' : ''}
                >
                  {profile.label}
                </span>
              ))}
            </div>
            <p id="duel-difficulty-note" className="duel-difficulty-note">
              {view.phase === 'playing'
                ? 'Difficulty is locked during play. Pause to keep the match and choose a different level.'
                : 'Bot reaction, movement, and attack behavior change by level. The own-goal safety guard stays active at every level.'}
            </p>
          </section>
          <div className="duel-actions">
            {view.phase === 'ready' ? (
              <button className="duel-control-button duel-control-primary" onClick={startMatch}>Start match</button>
            ) : view.phase === 'playing' ? (
              <button className="duel-control-button duel-control-primary" onClick={pauseMatch}>Pause</button>
            ) : view.phase === 'paused' ? (
              <button className="duel-control-button duel-control-primary" onClick={resumeMatch}>Resume</button>
            ) : null}
            <button className="duel-control-button" onClick={restartMatch}>Restart match</button>
          </div>
          <section className="duel-instructions" aria-labelledby="duel-instructions-heading">
            <h2 id="duel-instructions-heading">How to play</h2>
            <p>Drag or tap on the board to steer your mallet. The rules keep it on your half.</p>
            <p>Or focus the board and hold the arrow keys or W, A, S, D to move.</p>
          </section>
        </aside>
      </div>
    </div>
  )
}
