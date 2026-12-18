import { useMemo, useState } from 'react'
import { FERMI_QUESTIONS } from '../../../shared/fermi-questions.mjs'
import {
  formatFermiFactor,
  parseFermiExpression,
} from '../../../shared/fermi-rules.mjs'
import { ClubIcon } from '../club/ClubIcon'
import { restoreFermiRun, updateFermiBest } from './fermi-storage.mjs'
import { advanceFermiRun, createFermiRun, submitFermiGuess } from './fermi-run.mjs'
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
          <strong>{numberFormat.format(result.answer)} {question.unit}</strong>
        </div>
      </div>
      <p className="fermi-direction">{direction}</p>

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
    </section>
  )
}

export default function Fermi() {
  const [run, setRun] = useState(restoreSavedRun)
  const [best, setBest] = useState(restoreBestScore)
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
      setDraft('')
      setSubmitError(null)
      saveRun(nextRun)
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
                          {run.streak >= best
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
