import { useEffect, useState } from 'react'
import DrawingCanvas from './DrawingCanvas'
function Clock({ deadline }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [])
  return (
    <span className="pill" role="timer">
      {Math.max(0, Math.ceil((deadline - now) / 1000))}s
    </span>
  )
}
export default function DrawingGame({ room, action, connected }) {
  const g = room.game,
    [text, setText] = useState(''),
    [strokes, setStrokes] = useState([])
  const name = (id) => room.players.find((p) => p.id === id)?.name || 'Departed player'
  if (room.type === 'sketch')
    return (
      <>
        <div className="section-title">
          <div>
            <div className="eyebrow">
              TURN {g.turn + 1} / {g.totalTurns}
            </div>
            <h2>
              {name(g.drawerId)} is {room.phase === 'choose' ? 'choosing a word' : 'drawing'}
            </h2>
          </div>
          {g.deadline && <Clock deadline={g.deadline} />}
        </div>
        {room.phase === 'choose' ? (
          <div className="notice">
            {g.choices.length ? (
              <>
                <p>Choose your secret word. You have 15 seconds.</p>
                {g.choices.map((word) => (
                  <button
                    className="primary word-option"
                    key={word}
                    disabled={!connected}
                    onClick={() => action({ type: 'word', word })}
                  >
                    {word}
                  </button>
                ))}
              </>
            ) : (
              'The artist is choosing one of three words.'
            )}
          </div>
        ) : (
          <>
            <p className="secret-word">{g.word || g.hint}</p>
            <DrawingCanvas
              strokes={g.strokes}
              readOnly={g.drawerId !== room.me || room.phase !== 'drawing' || !connected}
              onStroke={(stroke) => action({ type: 'stroke', stroke })}
              onClear={() => action({ type: 'clear' })}
              onUndo={() => action({ type: 'undo' })}
            />
            {room.phase === 'drawing' && g.drawerId !== room.me && !g.guessed.includes(room.me) && (
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (text.trim()) {
                    action({ type: 'guess', text })
                    setText('')
                  }
                }}
              >
                <input
                  aria-label="Your guess"
                  value={text}
                  maxLength="100"
                  onChange={(e) => setText(e.target.value)}
                  placeholder="What are they drawing?"
                />
                <button className="primary" disabled={!connected || !text.trim()}>
                  Guess
                </button>
              </form>
            )}
            {g.guessed.includes(room.me) && (
              <p className="notice">You got it! Your next turn starts soon.</p>
            )}
            {room.phase === 'reveal' && (
              <p className="notice">The word was {g.word}. Next artist in a moment…</p>
            )}
            {room.phase === 'finished' && (
              <p className="notice">
                Game complete!{' '}
                {room.players
                  .filter((p) => p.score === Math.max(...room.players.map((p) => p.score)))
                  .map((p) => p.name)
                  .join(' & ')}{' '}
                wins.
              </p>
            )}
          </>
        )}
        <div className="guess-chat" aria-live="polite" aria-label="Guesses">
          {g.messages.slice(-12).map((m, i) => (
            <p key={i} className={m.correct ? 'correct-message' : ''}>
              <strong>{m.name}</strong> {m.text}
            </p>
          ))}
        </div>
      </>
    )
  if (['reveal', 'finished'].includes(room.phase))
    return (
      <>
        <h2>The stories, in all their glory.</h2>
        <p>Read each chain from its first sentence to its last interpretation.</p>
        {g.chains.map((chain, i) => (
          <details className="story-chain" key={chain.owner} open={i === 0}>
            <summary>{name(chain.owner)}’s story</summary>
            {chain.entries.map((entry, j) => (
              <div className="chain-entry" key={j}>
                <span className="eyebrow">
                  {j + 1}. {name(entry.author)}
                </span>
                {entry.kind === 'drawing' ? (
                  <DrawingCanvas strokes={entry.value} readOnly />
                ) : (
                  <p>{entry.value}</p>
                )}
              </div>
            ))}
          </details>
        ))}
      </>
    )
  return (
    <>
      <div className="section-title">
        <div>
          <div className="eyebrow">
            STEP {g.step + 1} / {g.totalSteps} · {g.submittedCount} READY
          </div>
          <h2>
            {room.phase === 'write'
              ? 'Start a story.'
              : room.phase === 'draw'
                ? 'Draw this sentence.'
                : 'Describe this drawing.'}
          </h2>
        </div>
        <Clock deadline={g.deadline} />
      </div>
      {g.previous &&
        (g.previous.kind === 'drawing' ? (
          <DrawingCanvas strokes={g.previous.value} readOnly />
        ) : (
          <p className="notice">{g.previous.value}</p>
        ))}
      {g.submitted ? (
        <p className="notice">Your response is in. Waiting for the rest of the crew…</p>
      ) : room.phase === 'draw' ? (
        <>
          <DrawingCanvas
            strokes={strokes}
            onStroke={(s) => setStrokes((v) => [...v, s])}
            onClear={() => setStrokes([])}
            onUndo={() => setStrokes((v) => v.slice(0, -1))}
            readOnly={!connected}
          />
          <button
            className="primary"
            disabled={!connected || !strokes.length}
            onClick={() => action({ type: 'entry', strokes })}
          >
            Submit drawing →
          </button>
        </>
      ) : (
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault()
            action({ type: 'entry', text })
          }}
        >
          <input
            aria-label="Your sentence"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength="200"
            placeholder={
              room.phase === 'write' ? 'A penguin running a pizza shop…' : 'Describe what you see…'
            }
          />
          <button className="primary" disabled={!connected || !text.trim()}>
            Send →
          </button>
        </form>
      )}
    </>
  )
}
