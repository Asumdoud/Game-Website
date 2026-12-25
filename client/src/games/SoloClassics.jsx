import { useEffect, useId, useRef, useState } from 'react'
import { mineBoard, neighbors, uncover } from '../../../shared/solo-rules.mjs'
import { createSnakeState, snakeBestScoreKey, stepSnakeInput } from '../../../shared/snake-rules.mjs'
import { isSnakeCellVisible, SNAKE_BLEND_MODE_IDS, SNAKE_MODE_META } from '../../../shared/snake-modes.mjs'
import { snakeBoardClickAction } from './snake-interactions.mjs'
import './snake.css'
import { ClubIcon } from '../club/ClubIcon'
import { isFirstBoardReveal, isInitialRunActivation } from '../game-start-boundaries.mjs'
import { createPlayEventId, reportPlayStart } from '../play-counts.mjs'
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
function save(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    /* Private mode can disable storage. */
  }
}
const snakeDirections = [
  ['↑', 'up', 'ArrowUp', 'w', [0, -1]],
  ['←', 'left', 'ArrowLeft', 'a', [-1, 0]],
  ['↓', 'down', 'ArrowDown', 's', [0, 1]],
  ['→', 'right', 'ArrowRight', 'd', [1, 0]],
]
const snakeKeys = new Map(snakeDirections.flatMap(([, , key, letter, direction]) => [
  [key, direction], [letter, direction],
]))
const snakeEntityStyles = {
  walls: ['wall'], hotdogBlockers: ['blocker'], targets: ['target'],
  crates: ['crate', '×'], keys: ['key', '⚿'], locks: ['lock', '▣'],
  shields: ['shield', '◇'], arrows: ['arrow'], statues: ['statue'], mines: ['mine', '✹'],
}

function keyLockMarker(entity) {
  const identifier = entity.lockId ?? entity.id ?? ''
  const suffix = identifier.match(/\d+$/)?.[0]
  return suffix ? String(Number(suffix) + 1) : identifier.slice(-2).toUpperCase() || '?'
}

function SnakeTiles({ game }) {
  const light = game.activeModes.includes('light')
  const layer = game.activeDimension ?? 0
  const tile = (key, position, cellLayer, classes, glyph, ariaLabel) => {
    const [x, y] = position
    return (
      <span
        key={key}
        aria-hidden={ariaLabel ? undefined : 'true'}
        role={ariaLabel ? 'img' : undefined}
        aria-label={ariaLabel}
        className={`snake-tile ${classes}${cellLayer !== layer ? ' is-inactive-layer' : ''}${
          !isSnakeCellVisible(game, position, cellLayer) ? ' is-unlit' : ''}`}
        style={{ left: `${x * 100 / game.size}%`, top: `${y * 100 / game.size}%` }}
      >{glyph}</span>
    )
  }
  const dangerCells = (mine, index) => {
    const [x, y] = mine.position
    const cells = []
    for (let dy = -mine.radius; dy <= mine.radius; dy++) {
      for (let dx = -mine.radius + Math.abs(dy); dx <= mine.radius - Math.abs(dy); dx++) {
        const col = x + dx, row = y + dy
        if ((dx || dy) && col >= 0 && row >= 0 && col < game.size && row < game.size) {
          cells.push(tile(`danger-${index}-${dx}-${dy}`, [col, row], mine.layer ?? 0,
            `snake-danger${mine.remainingTicks != null ? ' is-armed' : ''}`))
        }
      }
    }
    return cells
  }
  const bodyTiles = (body, layers, solid, mirror = false) => body?.map((position, index) =>
    tile(`${mirror ? 'mirror' : 'body'}-${index}`, position, layers?.[index] ?? 0,
      `${index ? 'snake-body' : 'snake-head'}${mirror ? ' snake-mirror' : ''}${
        index && solid && !solid[index] ? ' is-passable' : ''}`))
  return (
    <>
      {light && Array.from({ length: game.size ** 2 }, (_, i) => {
        const position = [i % game.size, Math.floor(i / game.size)]
        return isSnakeCellVisible(game, position, layer) && tile(`lit-${i}`, position, layer, 'snake-lit')
      })}
      {game.entities.mines?.flatMap(dangerCells)}
      {game.entities.gates.flatMap(({ entry, exit, line, layer = 0 }, i) => {
        const position = line?.position ?? [(entry[0] + exit[0]) / 2, (entry[1] + exit[1]) / 2]
        const direction = line?.direction ?? [Math.sign(exit[0] - entry[0]), Math.sign(exit[1] - entry[1])]
        const directionGlyph = snakeDirections.find(([, , , , d]) => d.every((n, index) => n === direction[index]))?.[0] ?? ''
        return [
          tile(`gates-${i}-line`, position, layer,
            `snake-gates snake-gate-line ${direction[0] ? 'is-vertical' : 'is-horizontal'}`, `${i + 1}${directionGlyph}`),
          tile(`gates-${i}-exit`, exit, layer, 'snake-gates is-exit', i + 1),
        ]
      })}
      {game.entities.bridges.flatMap(({ entry, exit, layer = 0 }, i) => [
        tile(`bridges-${i}-entry`, entry, layer, 'snake-bridges is-entry', i + 1),
        tile(`bridges-${i}-exit`, exit, layer, 'snake-bridges', i + 1),
      ])}
      {Object.entries(snakeEntityStyles).flatMap(([type, [style, glyph]]) =>
        (game.entities[type] ?? []).map((entity) => {
          const isKeyLock = type === 'keys' || type === 'locks'
          const marker = isKeyLock ? keyLockMarker(entity) : null
          const symbol = marker ?? (entity.direction
            ? snakeDirections.find(([, , , , d]) => d.every((n, i) => n === entity.direction[i]))?.[0]
            : entity.remainingTicks ?? glyph)
          return tile(
            `${type}-${entity.id ?? entity.position ?? entity}-${entity.layer ?? 0}`,
            entity.position ?? entity, entity.layer ?? 0,
            `snake-${style}${entity.cracked ? ' is-cracked' : ''}${entity.remainingTicks != null ? ' is-armed' : ''}`,
            symbol, isKeyLock ? `${type === 'keys' ? 'Key' : 'Lock'} ${marker}` : undefined,
          )
        }),
      )}
      {game.foods.map((food) => {
        const protectedFruit = game.entities.shields?.some(({ fruitIds }) => fruitIds.includes(food.id))
        return tile(food.id, food.position, food.layer ?? 0,
          `snake-food snake-food-${food.type}${food.pairId != null ? ' is-portal' : ''}${protectedFruit ? ' is-protected' : ''}`,
          food.pairId?.split('-').at(-1))
      })}
      {bodyTiles(game.body, game.bodyLayers, game.bodySolid)}
      {bodyTiles(game.mirrorBody, game.mirrorBodyLayers, game.mirrorBodySolid, true)}
    </>
  )
}

export function Snake() {
  const [game, setGame] = useState(createSnakeState)
  const [running, setRunning] = useState(false)
  const [mode, setMode] = useState('classic')
  const [modifiers, setModifiers] = useState([])
  const [best, setBest] = useState(() => read('snake-best', 0))
  const queued = useRef(null)
  const board = useRef(null)
  const runStarted = useRef(false)
  const helpId = useId()
  const controlsId = useId()
  const bestKey = snakeBestScoreKey(game.selection)
  const incomplete = mode === 'blender' && modifiers.length < 2
  const playing = running && !game.over && !incomplete

  function turn(next) {
    if (!game.over && !incomplete && next.some((n, i) => n !== -game.direction[i])) queued.current = next
  }
  function reset(selection = game.selection, foodCount = game.foodCount) {
    const next = createSnakeState({ selection, foodCount })
    runStarted.current = false
    setBest(read(snakeBestScoreKey(next.selection), 0))
    setRunning(false)
    setGame(next)
    queued.current = null
  }
  function toggleRunning() {
    const willRun = !running
    if (isInitialRunActivation({
      wasRunning: running,
      alreadyStarted: runStarted.current,
      willRun,
      canStart: !game.over && !incomplete,
    })) {
      runStarted.current = true
      void reportPlayStart({ gameId: 'snake', eventId: createPlayEventId() })
    }
    setRunning(willRun)
  }
  function selectMode(next) {
    setMode(next)
    if (next !== 'blender') reset({ kind: 'single', mode: next })
    else if (modifiers.length >= 2) reset({ kind: 'blend', modes: modifiers })
    else setRunning(false)
  }
  function toggleModifier(id) {
    const next = modifiers.includes(id) ? modifiers.filter((item) => item !== id) : [...modifiers, id]
    setModifiers(next)
    if (next.length >= 2) reset({ kind: 'blend', modes: next })
    else setRunning(false)
  }
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      const input = queued.current
      queued.current = null
      setGame((g) => stepSnakeInput(g, input))
    }, 130)
    return () => clearInterval(id)
  }, [playing])
  useEffect(() => {
    if (game.score > best) save(bestKey, Math.max(read(bestKey, 0), game.score))
  }, [game.score, best, bestKey])
  useEffect(() => {
    const pause = () => {
      if (document.hidden) setRunning(false)
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])
  return (
    <section
      className="snake-game"
      aria-label="Snake"
      onClick={(event) => {
        if (snakeBoardClickAction(event, board.current, {
          running, tick: game.tick, over: game.over, incomplete,
        }) !== 'start') return
        setRunning(true)
        board.current?.focus()
      }}
    >
      <h2>Snake</h2>
      <p id={controlsId}>
        Click or tap the board to start. Steer with arrow keys, WASD, or the direction pad. Press Space on the board to play or pause.
        Changing modes or the apple count starts a new game. Best scores stay on this device.
      </p>
      <div className="game-controls">
        <label>
          Mode
          <select value={mode} aria-describedby={helpId} onChange={(e) => selectMode(e.target.value)}>
            {Object.entries(SNAKE_MODE_META).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label>
          Apples
          <select aria-label="Number of apples" value={game.foodCount} onChange={(e) => reset(game.selection, Number(e.target.value))}>
            <option value={1}>1</option>
            <option value={3}>3</option>
            <option value={5}>5</option>
          </select>
        </label>
      </div>
      <div id={helpId} className="snake-help" role="group" aria-label="Mode instructions">
        <p>{SNAKE_MODE_META[mode].description}</p>
        {mode === 'blender' && modifiers.length > 0 && (
          <ul>{modifiers.map((id) => <li key={id}><strong>{SNAKE_MODE_META[id].label}:</strong> {SNAKE_MODE_META[id].description}</li>)}</ul>
        )}
      </div>
      {mode === 'blender' && (
        <fieldset className="snake-modifiers" aria-describedby={helpId}>
          <legend>Blender modifiers</legend>
          <div>
            {SNAKE_BLEND_MODE_IDS.map((id) => (
              <label key={id}>
                <input type="checkbox" checked={modifiers.includes(id)} onChange={() => toggleModifier(id)} />
                {SNAKE_MODE_META[id].label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {incomplete ? <p role="status">Choose at least two modifiers to start a Blender game.</p> : (
        <>
          <div className="game-stats">
            Score <b>{game.score}</b> Best <b>{Math.max(best, game.score)}</b>
            {game.activeDimension != null && <span>Layer {game.activeDimension + 1} of 2</span>}
          </div>
          <div
            ref={board}
            className={`snake-board${game.activeModes.includes('light') ? ' is-light-mode' : ''}`}
            style={{ '--snake-cell': `${100 / game.size}%` }}
            tabIndex={0}
            role="application"
            aria-label="Snake game board"
            aria-describedby={`${controlsId} ${helpId}`}
            onKeyDown={(e) => {
              const next = snakeKeys.get(e.key)
              if (next) {
                e.preventDefault()
                turn(next)
              } else if (e.code === 'Space') {
                e.preventDefault()
                if (!e.repeat && !game.over) toggleRunning()
              }
            }}
            onClick={() => {
              if (!running && !game.over && !incomplete) toggleRunning()
            }}
          >
            <SnakeTiles game={game} />
            {!playing && (
              <div className="board-overlay" role="status">
                {game.won ? 'You filled the board!' : game.over ? 'Game over' : game.tick ? 'Paused' : 'Ready when you are'}
              </div>
            )}
          </div>
          <div className="game-controls">
            <button className="primary" disabled={game.over} onClick={() => {
              toggleRunning()
              board.current?.focus()
            }}>{playing ? 'Pause' : 'Play'}</button>
            <button onClick={() => {
              reset()
              board.current?.focus()
            }}>New game</button>
          </div>
          <div className="direction-pad" role="group" aria-label="Direction pad">
            {snakeDirections.map(([glyph, label, , , direction]) => (
              <button key={label} aria-label={`Move ${label}`} disabled={game.over} onClick={() => turn(direction)}>{glyph}</button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
const emptyMines = () => ({
  board: null,
  revealed: [],
  flags: [],
  over: false,
  won: false,
  start: null,
  elapsed: 0,
})
export function Minesweeper() {
  const [size, setSize] = useState(9),
    [bestTimes, setBestTimes] = useState(() => ({
      9: read('mines-best-time-9x9', null),
      16: read('mines-best-time-16x16', null),
    })),
    [game, setGame] = useState(() => {
      const g = read('mines-progress', null)
      return g && Array.isArray(g.revealed) && (!g.board || g.board.length === 81)
        ? g
        : emptyMines()
    }),
    [flagMode, setFlagMode] = useState(false),
    [now, setNow] = useState(() => Date.now()),
    count = size === 9 ? 10 : 40
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (size === 9) save('mines-progress', game)
  }, [game, size])
  function flag(i) {
    if (game.over || game.revealed.includes(i)) return
    setGame((g) => ({
      ...g,
      flags: g.flags.includes(i)
        ? g.flags.filter((n) => n !== i)
        : g.flags.length < count
          ? [...g.flags, i]
          : g.flags,
    }))
  }
  function reveal(i) {
    if (game.over || game.flags.includes(i)) return
    if (flagMode) {
      flag(i)
      return
    }
    const board = game.board || mineBoard(size, count, i)
    let revealed
    if (game.revealed.includes(i)) {
      if (neighbors(i, size).filter((n) => game.flags.includes(n)).length !== board[i]) return
      revealed = neighbors(i, size).reduce(
        (r, n) => uncover(board, r, game.flags, n, size),
        game.revealed,
      )
    } else revealed = uncover(board, game.revealed, game.flags, i, size)
    const lost = revealed.some((n) => board[n] === -1),
      won = !lost && revealed.length === size * size - count,
      start = game.start || Date.now()
    const elapsed = lost || won ? Math.floor((Date.now() - start) / 1000) : 0
    const firstReveal = isFirstBoardReveal({
      isSolo: true,
      isFreshBoard: game.board === null && game.revealed.length === 0,
      action: 'reveal',
    }) && revealed.length > game.revealed.length
    if (won) {
      const key = `mines-best-time-${size}x${size}`
      const previous = read(key, null)
      if (!Number.isFinite(previous) || elapsed < previous) {
        save(key, elapsed)
        setBestTimes((times) => ({
          ...times,
          [size]: Math.min(Number.isFinite(times[size]) ? times[size] : Infinity, elapsed),
        }))
      }
    }
    setGame({
      ...game,
      board,
      revealed,
      over: lost || won,
      won,
      start,
      elapsed,
    })
    if (firstReveal)
      void reportPlayStart({ gameId: 'mines', eventId: createPlayEventId() })
  }
  return (
    <>
      <h2>Minesweeper</h2>
      <p>
        Reveal every safe square. Numbers count adjacent mines. Right-click to flag, or switch to
        Flag mode on touch. Click an open number to reveal its neighbors when all its mines are
        flagged. The first square and its neighbors are safe.
      </p>
      <div className="game-controls">
        <label>
          Difficulty{' '}
          <select
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value))
              setGame(emptyMines())
            }}
          >
            <option value="9">Easy · 9×9 · 10 mines</option>
            <option value="16">Medium · 16×16 · 40 mines</option>
          </select>
        </label>
        <button onClick={() => setGame(emptyMines())}>New game</button>
        <button aria-pressed={flagMode} onClick={() => setFlagMode((v) => !v)}>
          {flagMode ? <><ClubIcon name="flag" size={16} /> Flag mode</> : 'Reveal mode'}
        </button>
      </div>
      <p className="game-stats" aria-live="polite">
        {count - game.flags.length} flags left ·{' '}
        {game.over
          ? game.elapsed
          : game.start
            ? Math.max(0, Math.floor((now - game.start) / 1000))
            : 0}
        s · Best time {Number.isFinite(bestTimes[size]) ? `${bestTimes[size]}s` : 'N/A'} {game.over && (game.won ? '· You cleared the field!' : '· Mine hit. Try again.')}
      </p>
      <div className="mine-scroll">
        <div
          className="mine-board"
          style={{ gridTemplateColumns: `repeat(${size},minmax(28px,1fr))` }}
        >
          {Array.from({ length: size * size }, (_, i) => {
            const open = game.revealed.includes(i),
              mine = game.board?.[i] === -1,
              value = game.board?.[i]
            return (
              <button
                key={i}
                className={open ? 'open' : ''}
                data-count={value}
                aria-label={`Row ${Math.floor(i / size) + 1} column ${(i % size) + 1}, ${open ? (mine ? 'mine' : value + ' adjacent mines') : game.flags.includes(i) ? 'flagged' : 'covered'}`}
                onClick={() => reveal(i)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  flag(i)
                }}
              >
                {game.over && mine ? <ClubIcon name="bomb" size={14} /> : game.flags.includes(i) ? <ClubIcon name="flag" size={14} /> : open ? value || '' : ''}
              </button>
            )
          })}
        </div>
      </div>
      <p className="hint">Easy progress saves on this device. Daily reset does not apply.</p>
    </>
  )
}
