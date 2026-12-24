import { useMemo, useState } from 'react'
import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import {
  formatFermiFactor,
  parseFermiExpression,
} from '../../../shared/fermi-rules.mjs'
import { ClubIcon } from '../club/ClubIcon'
import { isFreshRunId } from '../game-start-boundaries.mjs'
import { reportPlayStart } from '../play-counts.mjs'
import {
  restoreFermiRun,
  shouldMarkFermiRunNewBest,
  updateFermiBest,
} from './fermi-storage.mjs'
import { advanceFermiRun, createFermiRun, submitFermiGuess } from './fermi-run.mjs'
import { getFermiRoomInput } from './fermi-room-input.mjs'
import FermiCalculator from './FermiCalculator'
import './fermi.css'

const FERMI_RUN_KEY = 'afterhours-fermi-run-v1'
const FERMI_BEST_KEY = 'afterhours-fermi-best-v1'
const questionById = new Map(FERMI_QUESTIONS.map((question) => [question.id, question]))
const numberFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 })
const verdictLabels = {
  bullseye: 'Bullseye',
  close: 'Close',
  'in-range': 'Within range',
  out: 'Outside the range',
}

function restoreSavedRun() {
  try {
    const saved = globalThis.localStorage.getItem(FERMI_RUN_KEY)
    return saved === null ? null : restoreFermiRun(JSON.parse(saved))
  } catch {
    return null
  }
}

function restoreBestScore() {
  try {
    return updateFermiBest(globalThis.localStorage.getItem(FERMI_BEST_KEY), 0)
  } catch {
    return 0
  }
}

function saveRun(run) {
  try {
    globalThis.localStorage.setItem(FERMI_RUN_KEY, JSON.stringify(run))
  } catch {
    /* Local storage is optional; keep the run playable without it. */
  }
}

function saveBest(score) {
  try {
    globalThis.localStorage.setItem(FERMI_BEST_KEY, String(score))
  } catch {
    /* Local storage is optional; keep the best score in memory for this visit. */
  }
}

function formatCategory(category) {
  return category
    .split(/[-_]/)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')
}

function displayVerdict(result) {
  if (result.direction === 'exact') return 'Bullseye'
  return verdictLabels[result.verdict] || 'Estimate checked'
}

function FermiReveal({ question, result }) {
  const direction = result.direction === 'low'
    ? 'Your estimate was below the answer.'
    : result.direction === 'high'
      ? 'Your estimate was above the answer.'
      : 'Your estimate matched the answer.'

  return (
    <section className="fermi-reveal" aria-label="Answer and sources">
      <div
        className={`fermi-verdict ${result.survives ? 'is-survivor' : 'is-miss'}`}
        role="status"
        aria-live="polite"
      >
        <div>
          <span className="fermi-verdict-label">{displayVerdict(result)}</span>
          <h3>{result.survives ? 'You survive this question' : 'The run ends here'}</h3>
        </div>
        <strong className="fermi-factor">{formatFermiFactor(result.errorLog10)} off</strong>
      </div>
      <div className="fermi-answer-grid">
        <div>
          <span>Your estimate</span>
          <strong>{numberFormat.format(result.guess)} {question.unit}</strong>
        </div>
        <div>
          <span>Answer</span>
          <strong>{numberFormat.format(question.answer)} {question.unit}</strong>
        </div>
      </div>
      <p className="fermi-direction">{direction}</p>

      <FermiSourceTrail question={question} />
    </section>
  )
}

function FermiSourceTrail({ question }) {
  return (
    <>
      <div className="fermi-explanation">
        <h3>How we got the answer</h3>
        <ol>
          {question.derivation.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </div>
      <div className="fermi-sources">
        <h3>Sources</h3>
        <ul>
          {question.sources.map((source) => (
            <li key={`${source.url}-${source.title}`}>
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                {source.title}
              </a>
              <span>{source.publisher} · {source.edition || `Published ${source.publishedAt}`}</span>
              {source.inputs?.length > 0 && (
                <ul className="fermi-source-inputs">
                  {source.inputs.map((input) => (
                    <li key={`${input.label}-${input.value}`}>
                      {input.label}: {numberFormat.format(input.value)} {input.unit}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

function FermiSolo() {
  const [run, setRun] = useState(restoreSavedRun)
  const [best, setBest] = useState(restoreBestScore)
  const [newBest, setNewBest] = useState(false)
  const [draft, setDraft] = useState('')
  const [submitError, setSubmitError] = useState(null)
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const question = run ? questionById.get(run.currentQuestionId) : null
  const parsedGuess = useMemo(() => {
    try {
      return parseFermiExpression(draft)
    } catch {
      return null
    }
  }, [draft])
  const inputError = submitError || (draft.trim() && parsedGuess === null
    ? 'Enter a positive finite number or arithmetic expression.'
    : null)

  function startRun() {
    try {
      const nextRun = createFermiRun(globalThis.crypto.randomUUID())
      setRun(nextRun)
      setNewBest(false)
      setDraft('')
      setSubmitError(null)
      saveRun(nextRun)
      if (isFreshRunId(run?.seed, nextRun.seed))
        void reportPlayStart({ gameId: 'fermi-solo', eventId: nextRun.seed })
    } catch (cause) {
      setSubmitError(cause.message || 'Could not start a new run.')
    }
  }

  function submitGuess(event) {
    event.preventDefault()
    if (!run || !question || parsedGuess === null || run.currentResult) return

    let nextRun
    try {
      nextRun = submitFermiGuess(run, draft, { now: Date.now() })
    } catch (cause) {
      setSubmitError(cause.message)
      return
    }

    const nextBest = updateFermiBest(best, nextRun.streak)
    setNewBest((alreadyMarked) => shouldMarkFermiRunNewBest(alreadyMarked, best, nextRun.streak))
    setRun(nextRun)
    setBest(nextBest)
    setSubmitError(null)
    saveRun(nextRun)
    saveBest(nextBest)
  }

  function nextQuestion() {
    if (!run) return
    const nextRun = advanceFermiRun(run)
    setRun(nextRun)
    setDraft('')
    setSubmitError(null)
    saveRun(nextRun)
  }

  return (
    <div className="fermi-game">
      <header className="fermi-heading">
        <div>
          <div className="eyebrow">Solo · Estimation</div>
          <h1>Fermi</h1>
          <p>Make a good estimate. Stay within a factor of ten to keep your streak.</p>
        </div>
        <div className="fermi-best" aria-label={`Best streak: ${best}`}>
          <span>Best streak</span>
          <strong>{best}</strong>
        </div>
      </header>

      {!run ? (
        <section className="fermi-start">
          <div className="fermi-start-mark" aria-hidden="true">≈</div>
          <h2>How close can you get?</h2>
          <p>
            Estimate each answer in the requested unit. There is no timer, and your current run
            can be resumed on this device for 12 hours.
          </p>
          <button className="primary fermi-start-button" type="button" onClick={startRun}>
            Start a run <ClubIcon name="arrow-right" size={16} />
          </button>
          {submitError && <p className="fermi-error" role="alert">{submitError}</p>}
        </section>
      ) : question ? (
        <>
          <div className="fermi-run-meta" aria-label="Run progress">
            <span>Question <strong>{run.questionNumber}</strong></span>
            <span className="fermi-tier">{question.tier}</span>
            <span>Streak <strong>{run.streak}</strong></span>
          </div>

          <div className={`fermi-layout ${calculatorOpen ? 'has-calculator' : ''}`}>
            <section className="fermi-round">
              <div className="fermi-question-meta">
                <span>{formatCategory(question.category)}</span>
                <span>Estimate in {question.unit}</span>
              </div>
              <h2 className="fermi-prompt">{question.prompt}</h2>

              {!run.currentResult ? (
                <form className="fermi-guess-form" onSubmit={submitGuess}>
                  <label htmlFor="fermi-guess">Your estimate <span>({question.unit})</span></label>
                  <div className="fermi-guess-row">
                    <input
                      id="fermi-guess"
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck="false"
                      value={draft}
                      onChange={(event) => {
                        setDraft(event.target.value)
                        setSubmitError(null)
                      }}
                      aria-invalid={Boolean(inputError)}
                      aria-describedby={inputError ? 'fermi-input-error' : undefined}
                      placeholder="Try a number or expression"
                    />
                    <button className="primary" type="submit" disabled={parsedGuess === null}>
                      Check estimate
                    </button>
                  </div>
                  {inputError && (
                    <p className="fermi-error" id="fermi-input-error" role="alert">
                      {inputError}
                    </p>
                  )}
                  <p className="fermi-input-hint">
                    You can enter a number or arithmetic, like <code>2.5 million / 4</code>.
                  </p>
                </form>
              ) : (
                <>
                  <FermiReveal question={question} result={run.currentResult} />
                  {run.currentResult.survives ? (
                    <div className="fermi-after-result">
                      <p>Your streak is now <strong>{run.streak}</strong>. Ready for another?</p>
                      <button className="primary" type="button" onClick={nextQuestion}>
                        Next question <ClubIcon name="arrow-right" size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="fermi-after-result fermi-run-ended">
                      <div>
                        <div className="eyebrow">Run summary</div>
                        <h3>{run.streak} {run.streak === 1 ? 'question' : 'questions'} survived</h3>
                        <p>
                          {newBest
                            ? 'That is a new best streak.'
                            : `Your best streak remains ${best}.`}
                        </p>
                      </div>
                      <button className="primary" type="button" onClick={startRun}>
                        Play again <ClubIcon name="repeat" size={16} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>

            <aside className="fermi-tools" hidden={!calculatorOpen}>
              <FermiCalculator
                value={draft}
                onChange={(value) => {
                  setDraft(value)
                  setSubmitError(null)
                }}
                onClose={() => setCalculatorOpen(false)}
              />
            </aside>
          </div>

          <div className="fermi-utility-row">
            <button
              className="fermi-tool-toggle"
              type="button"
              aria-pressed={calculatorOpen}
              onClick={() => setCalculatorOpen((open) => !open)}
            >
              <ClubIcon name="fermi-solo" size={16} />
              {calculatorOpen ? 'Hide calculator & scratchpad' : 'Open calculator & scratchpad'}
            </button>
            <span>Scratchpad notes stay on this device.</span>
          </div>
        </>
      ) : (
        <section className="fermi-start">
          <h2>This saved question is unavailable.</h2>
          <p>Start a new run to pick up a fresh question.</p>
          <button className="primary fermi-start-button" type="button" onClick={startRun}>
            Start a new run <ClubIcon name="arrow-right" size={16} />
          </button>
        </section>
      )}
    </div>
  )
}

function FermiRoomReveal({ game, playerId }) {
  const { question, results, mode, participants } = game
  const nameById = new Map(participants.map((participant) => [participant.id, participant.name]))
  const teamResult = results?.teamResult
  const teamEstimate = results?.teamEstimate
  const ownResult = results?.submissions.find((submission) => submission.playerId === playerId)
  const announcement = mode === 'cooperative'
    ? teamResult
      ? teamResult.survives
        ? 'The team survives this question.'
        : 'The team run ends here.'
      : 'Round results are ready.'
    : ownResult
      ? `${displayVerdict(ownResult)}. ${ownResult.survives ? 'You survive this question.' : 'Your race ends here.'}`
      : 'Round results are ready.'

  return (
    <section
      className="fermi-reveal"
      aria-label="Round results and answer"
    >
      <p className="fermi-room-announcement sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {teamResult && (
        <div className={`fermi-verdict ${teamResult.survives ? 'is-survivor' : 'is-miss'}`}>
          <div>
            <span className="fermi-verdict-label">Team estimate</span>
            <h3>{teamResult.survives ? 'The team survives' : 'The team run ends here'}</h3>
            <p className="fermi-team-method">Geometric mean of each active player’s estimate</p>
          </div>
          <strong className="fermi-factor">{formatFermiFactor(teamResult.errorLog10)} off</strong>
        </div>
      )}

      <div className="fermi-room-results" aria-label="Player estimates">
        {results?.submissions.map((submission) => (
          <article className="fermi-room-result" key={submission.playerId}>
            <div className="fermi-room-result-heading">
              <strong>{nameById.get(submission.playerId) || 'Departed player'}</strong>
              <span className={submission.survives ? 'is-survivor' : 'is-miss'}>
                {displayVerdict(submission)}
              </span>
            </div>
            <p>
              {numberFormat.format(submission.guess)} {question.unit}
              {' · '}{formatFermiFactor(submission.errorLog10)} off
              {' · '}{submission.direction === 'low'
                ? 'below answer'
                : submission.direction === 'high'
                  ? 'above answer'
                  : 'exact'}
            </p>
            {mode === 'competitive' && (
              <small>{submission.survives ? 'Survived this question' : 'Eliminated from the race'}</small>
            )}
          </article>
        ))}
      </div>

      <div className="fermi-answer-grid">
        <div>
          <span>Answer</span>
          <strong>{numberFormat.format(question.answer)} {question.unit}</strong>
        </div>
        {mode === 'cooperative' && teamEstimate !== undefined && (
          <div>
            <span>Team estimate · geometric mean</span>
            <strong>{numberFormat.format(teamEstimate)} {question.unit}</strong>
          </div>
        )}
      </div>
      <FermiSourceTrail question={question} />
    </section>
  )
}

function FermiRoom({ room, action, connected }) {
  const host = room.hostId === room.me
  const sendAction = typeof action === 'function' ? action : () => {}
  const players = Array.isArray(room.players) ? room.players : []
  const humanCount = players.filter((player) => !player.bot).length
  const canStart = host && connected && humanCount >= 2 && humanCount <= 10 &&
    players.every((player) => player.bot || player.connected)
  const [savedInput, setSavedInput] = useState({ roundKey: null, value: '' })
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const game = room.game
  const roundKey = game ? `${game.matchId}:${game.roundIndex}` : null
  const draft = getFermiRoomInput(savedInput, roundKey).value
  const question = game?.question
  const me = game?.participants?.find((participant) => participant.id === room.me)
  const submittedByMe = Boolean(game?.submittedByMe)
  const canSubmit = Boolean(
    connected && game?.phase === 'submitting' && me?.eligible && !submittedByMe,
  )
  const parsedGuess = useMemo(() => {
    try {
      return parseFermiExpression(draft)
    } catch {
      return null
    }
  }, [draft])
  const inputError = draft.trim() && parsedGuess === null
    ? 'Enter a positive finite number or arithmetic expression.'
    : null

  function setDraft(value) {
    setSavedInput({ roundKey, value })
  }

  function submitGuess(event) {
    event.preventDefault()
    if (!canSubmit || parsedGuess === null) return
    sendAction({
      type: 'fermi-submit',
      matchId: game.matchId,
      roundIndex: game.roundIndex,
      guess: draft,
    })
  }

  function advanceQuestion() {
    if (!host || !connected || game?.phase !== 'revealed') return
    sendAction({
      type: 'fermi-next',
      matchId: game.matchId,
      roundIndex: game.roundIndex,
    })
  }

  if (room.phase === 'lobby') {
    const startLabel = !host
      ? 'Waiting for the host'
      : !connected
        ? 'Reconnecting…'
        : humanCount < 2
          ? 'Invite one friend to begin'
          : humanCount > 10
            ? 'Room is full'
            : 'Start Fermi match'

    return (
      <div className="fermi-game fermi-room">
        <header className="fermi-heading">
          <div>
            <div className="eyebrow">Private room · Estimation</div>
            <h2>Fermi</h2>
            <p>Estimate together or race privately. No timer; twelve questions maximum.</p>
          </div>
          <span className="fermi-private-badge">Private</span>
        </header>
        <section className="fermi-start">
          <h3>Choose how to play</h3>
          <fieldset className="fermi-mode-selector" disabled={!host || !connected}>
            <legend>Play mode</legend>
            <label htmlFor="fermi-mode">Mode</label>
            <select
              id="fermi-mode"
              name="fermi-mode"
              value={room.fermiMode || 'competitive'}
              onChange={(event) => sendAction({
                type: 'fermi-options',
                mode: event.target.value,
              })}
            >
              <option value="competitive">Competitive · consecutive streaks</option>
              <option value="cooperative">Cooperative · one shared answer</option>
            </select>
          </fieldset>
          <p>
            Guesses stay hidden until every active player has submitted. A race eliminates each
            player who misses by more than a factor of ten; co-op combines estimates with a
            geometric mean.
          </p>
          <button className="primary wide" type="button" disabled={!canStart} onClick={() => sendAction({ type: 'start' })}>
            {startLabel}
          </button>
          <p className="hint">Requires 2–10 connected human players. This room is never public.</p>
        </section>
      </div>
    )
  }

  if (!game || !question) {
    return (
      <div className="fermi-game fermi-room">
        <p role="status">Waiting for the Fermi match state…</p>
      </div>
    )
  }

  const waitingOn = game.participants
    .filter((participant) => participant.eligible && !participant.submitted)
    .map((participant) => participant.name)
  const sharedStreak = game.standings[0]?.streak || 0
  const finalResults = game.phase === 'finished'
  const ownStreak = game.standings.find((standing) => standing.playerId === room.me)?.streak || 0

  return (
    <div className="fermi-game fermi-room">
      <header className="fermi-heading">
        <div>
          <div className="eyebrow">{game.mode === 'cooperative' ? 'Cooperative estimate' : 'Competitive estimate'}</div>
          <h2>{finalResults ? 'Match complete' : 'Make your estimate'}</h2>
          <p>
            {game.mode === 'cooperative'
              ? `Shared streak: ${sharedStreak}. The geometric mean decides whether the team survives.`
              : 'Each player builds an independent streak. Stay within a factor of ten to survive.'}
          </p>
        </div>
        <div className="fermi-best" aria-label={`Question ${game.roundIndex + 1} of ${game.roundCount}`}>
          <span>{finalResults ? 'Questions played' : 'Question'}</span>
          <strong>{finalResults ? game.roundIndex + 1 : `${game.roundIndex + 1}/${game.roundCount}`}</strong>
        </div>
      </header>

      <div className="fermi-run-meta" aria-label="Match progress">
        <span>Question <strong>{game.roundIndex + 1}</strong> of {game.roundCount}</span>
        <span className="fermi-tier">{question.tier}</span>
        <span>{game.mode === 'cooperative' ? 'Team streak' : 'Your streak'} <strong>{game.mode === 'cooperative' ? sharedStreak : ownStreak}</strong></span>
      </div>

      <div className={`fermi-layout ${calculatorOpen ? 'has-calculator' : ''}`}>
        <section className="fermi-round">
          <div className="fermi-question-meta">
            <span>{formatCategory(question.category)}</span>
            <span>Estimate in {question.unit}</span>
          </div>
          <h3 className="fermi-prompt">{question.prompt}</h3>

          {game.phase === 'submitting' && me?.eligible && (
            <form className="fermi-guess-form" onSubmit={submitGuess}>
              <label htmlFor="fermi-room-guess">Your estimate <span>({question.unit})</span></label>
              <div className="fermi-guess-row">
                <input
                  id="fermi-room-guess"
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck="false"
                  value={draft}
                  disabled={!connected || submittedByMe}
                  onChange={(event) => setDraft(event.target.value)}
                  aria-invalid={Boolean(inputError)}
                  aria-describedby={inputError ? 'fermi-room-input-error' : undefined}
                  placeholder="Try a number or expression"
                />
                <button className="primary" type="submit" disabled={!canSubmit || parsedGuess === null}>
                  {submittedByMe ? 'Estimate submitted' : 'Check estimate'}
                </button>
              </div>
              {inputError && (
                <p className="fermi-error" id="fermi-room-input-error" role="alert">{inputError}</p>
              )}
              {submittedByMe ? (
                <p className="fermi-room-wait" role="status">Your estimate is locked. Waiting for {waitingOn.join(', ') || 'the reveal'}.</p>
              ) : (
                <p className="fermi-input-hint">Your estimate remains private until everyone eligible has submitted.</p>
              )}
            </form>
          )}

          {game.phase === 'submitting' && !me?.eligible && (
            <p className="fermi-room-wait" role="status">
              {me?.left ? 'You have left this match.' : 'You are out of the race and can watch the remaining questions.'}
            </p>
          )}
          {!connected && game.phase === 'submitting' && (
            <p className="fermi-room-wait" role="status">Connection lost. Reconnecting…</p>
          )}

          {(game.phase === 'revealed' || finalResults) && (
            <>
              {game.results
                ? <FermiRoomReveal game={game} playerId={room.me} />
                : <p role="status">The match ended before this question received an estimate.</p>}
              {game.standings?.length > 0 && (
                <section className="fermi-standings" aria-label="Match standings">
                  <h3>{game.mode === 'cooperative' ? 'Team result' : finalResults ? 'Final streak standings' : 'Streak standings'}</h3>
                  <ol>
                    {game.standings.map((standing) => (
                      <li key={standing.playerId}>
                        <span>{standing.name}</span>
                        <strong>{standing.streak} {standing.streak === 1 ? 'question' : 'questions'}</strong>
                        {standing.eliminated && <small>Eliminated</small>}
                        {standing.left && <small>Left</small>}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {game.phase === 'revealed' && game.roundIndex < game.roundCount - 1 && (
                host ? (
                  <button className="primary fermi-room-next" type="button" disabled={!connected} onClick={advanceQuestion}>
                    Next question <ClubIcon name="arrow-right" size={16} />
                  </button>
                ) : (
                  <p className="fermi-room-wait" role="status">Waiting for the host to continue.</p>
                )
              )}
              {finalResults && (
                <div className="fermi-room-finish" role="status">
                  {game.mode === 'cooperative'
                    ? `The team survived ${sharedStreak} ${sharedStreak === 1 ? 'question' : 'questions'}.`
                    : 'The match is complete. Ties are allowed.'}
                </div>
              )}
            </>
          )}
        </section>

        <aside className="fermi-tools" hidden={!calculatorOpen}>
          <FermiCalculator
            value={draft}
            disabled={!canSubmit}
            onChange={(value) => {
              setDraft(value)
            }}
            onClose={() => setCalculatorOpen(false)}
          />
        </aside>
      </div>

      {game.phase === 'submitting' && (
        <section className="fermi-room-participants" aria-label="Player submission status">
          <h3>Players</h3>
          <ul>
            {game.participants.map((participant) => (
              <li key={participant.id}>
                <span>{participant.name}{participant.id === room.me ? ' (you)' : ''}</span>
                <small>
                  {participant.left
                    ? 'Left'
                    : participant.eliminated
                      ? 'Eliminated'
                      : participant.submitted
                        ? 'Estimate locked'
                        : participant.connected
                          ? 'Waiting'
                          : 'Reconnecting'}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}

      {game.phase !== 'finished' && (
        <div className="fermi-utility-row">
          <button
            className="fermi-tool-toggle"
            type="button"
            aria-pressed={calculatorOpen}
            onClick={() => setCalculatorOpen((open) => !open)}
          >
            <ClubIcon name="fermi" size={16} />
            {calculatorOpen ? 'Hide calculator & scratchpad' : 'Open calculator & scratchpad'}
          </button>
          <span>Scratchpad notes stay on this device and are never shared.</span>
        </div>
      )}
    </div>
  )
}

export default function Fermi({ room, action, connected = true } = {}) {
  return room
    ? <FermiRoom room={room} action={action} connected={connected} />
    : <FermiSolo />
}
