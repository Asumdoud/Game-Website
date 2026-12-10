import { useEffect, useRef, useState } from 'react'
import { createSnakeState, mineBoard, neighbors, uncover, snakeStep } from '../../../shared/solo-rules.mjs'
import { ClubIcon } from '../club/ClubIcon'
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
export function Snake() {
  const [game, setGame] = useState(createSnakeState),
    [running, setRunning] = useState(false),
    [best, setBest] = useState(() => read('snake-best', 0)),
    direction = useRef([1, 0]),
    queued = useRef(null),
    board = useRef(null)
  function turn(next) {
    if (next[0] !== -direction.current[0] || next[1] !== -direction.current[1])
      queued.current = next
  }
  function reset(foodCount = game.foodCount) {
    setBest((v) => Math.max(v, game.score))
    setRunning(false)
    setGame(createSnakeState(foodCount))
    direction.current = [1, 0]
    queued.current = null
    board.current?.focus()
  }
  useEffect(() => {
    if (!running || game.over) return
    const id = setInterval(() => {
      if (queued.current) {
        direction.current = queued.current
        queued.current = null
      }
      setGame((g) => snakeStep(g, direction.current))
    }, 130)
    return () => clearInterval(id)
  }, [running, game.over])
  useEffect(() => {
    save('snake-best', Math.max(best, game.score))
  }, [game.score, best])
  useEffect(() => {
    const pause = () => {
      if (document.hidden) setRunning(false)
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])
  const keys = {
    ArrowUp: [0, -1],
    w: [0, -1],
    ArrowDown: [0, 1],
    s: [0, 1],
    ArrowLeft: [-1, 0],
    a: [-1, 0],
    ArrowRight: [1, 0],
    d: [1, 0],
  }
  return (
    <>
      <h2>Snake</h2>
      <p>
        Arrow keys / WASD, or the direction pad. Eat the coral apples to grow; each eaten apple is
        replaced on a free tile. Choose 1, 3, or 5 apples; changing the count starts a new game.
        Avoid walls and your tail. Space pauses. Best score stays on this device.
      </p>
      <div className="game-stats">
        Score <b>{game.score}</b> Best <b>{Math.max(best, game.score)}</b>
      </div>
      <div
        ref={board}
        className="snake-board"
        tabIndex="0"
        role="application"
        aria-label="Snake game. Use arrow keys to steer."
        onKeyDown={(e) => {
          if (keys[e.key]) {
            e.preventDefault()
            turn(keys[e.key])
          }
          if (e.code === 'Space') {
            e.preventDefault()
            setRunning((v) => !v)
          }
        }}
      >
        {game.body.map(([x, y], i) => (
          <span
            key={i}
            className={i ? 'snake-body' : 'snake-head'}
            style={{ left: `${x * 5}%`, top: `${y * 5}%` }}
          />
        ))}
        {game.foods.map(([x, y]) => (
          <span
            key={`${x},${y}`}
            className="snake-food"
            style={{ left: `${x * 5}%`, top: `${y * 5}%` }}
          />
        ))}
        {(!running || game.over) && (
          <div className="board-overlay">
            {game.over
              ? game.won
                ? 'You filled the board!'
                : 'Game over'
              : running
                ? ''
                : 'Ready when you are'}
          </div>
        )}
      </div>
      <div className="game-controls">
        <button
          className="primary"
          disabled={game.over}
          onClick={() => {
            setRunning((v) => !v)
            board.current?.focus()
          }}
        >
          {running ? 'Pause' : 'Play'}
        </button>
        <button onClick={() => reset()}>New game</button>
        <label>
          Apples
          <select
            aria-label="Number of apples"
            value={game.foodCount}
            onChange={(e) => reset(Number(e.target.value))}
          >
            <option value={1}>1</option>
            <option value={3}>3</option>
            <option value={5}>5</option>
          </select>
        </label>
      </div>
      <div className="direction-pad">
        {[
          ['↑', [0, -1]],
          ['←', [-1, 0]],
          ['↓', [0, 1]],
          ['→', [1, 0]],
        ].map(([label, d]) => (
          <button key={label} aria-label={`Move ${label}`} onClick={() => turn(d)}>
            {label}
          </button>
        ))}
      </div>
    </>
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
