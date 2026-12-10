import { useState } from 'react'
import CardCatalog from './CardCatalog'
import { ClubIcon } from '../club/ClubIcon'
const serverUrl =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.PROD ? location.origin : 'http://localhost:3001')
export function CardLobby({ room, action, connected }) {
  const [packQuery, setPackQuery] = useState('')
  const host = room.me === room.hostId,
    options = room.cardOptions,
    bots = room.players.filter((p) => p.bot).length,
    people = room.players.length - bots
  function change(value) {
    action({ type: 'card-options', options: { ...options, ...value } })
  }
  return (
    <>
      <div className="section-title">
        <div>
          <div className="eyebrow">Your card table</div>
          <h2>Make room for a good hand</h2>
        </div>
        <span className="pill">{room.players.length} / 10 seats</span>
      </div>
      <p>
        Play the original black-card / white-card game. Ten white cards each, an anonymous
        answer from every player except the Card Czar, and one Awesome Point for the favorite.
        Computer players and practice are optional additions.
      </p>
      <fieldset className="lobby-settings card-settings" disabled={!host || !connected}>
        <legend>How you’re playing</legend>
        <label>
          Mode
          <select value={options.mode} onChange={(e) => change({ mode: e.target.value })}>
            <option value="classic">Classic · friends & computer players</option>
            <option value="practice">Solo practice workshop</option>
          </select>
        </label>
        {options.mode === 'classic' && (
          <>
            <label>
              Computer players
              <select
                aria-label="Computer players"
                value={bots}
                onChange={(e) => action({ type: 'card-bots', count: Number(e.target.value) })}
              >
                {Array.from({ length: 11 - people }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Points to win
              <select
                value={options.target}
                onChange={(e) => change({ target: Number(e.target.value) })}
              >
                {[1, 3, 5, 7, 10, 15, 20, 30, 0].map((n) => (
                  <option key={n} value={n}>
                  {n || 'No fixed goal · original rules'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={options.packingHeat}
                onChange={(e) => change({ packingHeat: e.target.checked })}
              />
              Packing Heat · extra card on Pick 2
            </label>
            <label>
              <input
                type="checkbox"
                checked={options.meritocracy}
                onChange={(e) => change({ meritocracy: e.target.checked })}
              />
              Meritocracy · winner judges next
            </label>
          </>
        )}
      </fieldset>
      <p className="hint">
        {options.mode === 'practice'
          ? 'Practice is for one person: preview ordered answers, try another prompt and save combinations on this device.'
          : 'A classic match needs three seats. Playing alone? Add at least two Rando bots. They choose answers and winners randomly, following the Rando house-rule idea; they do not evaluate humor.'}
      </p>
      <button
        className="primary wide"
        disabled={
          !host || !connected || (options.mode === 'classic' && room.players.length < 3)
        }
        onClick={() => action({ type: 'start' })}
      >
        {host
          ? options.mode === 'practice'
            ? <>Open practice hand <ClubIcon name="arrow-right" size={16} /></>
            : <>Deal the cards <ClubIcon name="arrow-right" size={16} /></>
          : 'Waiting for the host'}
      </button>
      <div className="pack-list">
        <h3>Choose the card packs</h3>
        <p>
          The live Xyzzy US base deck is selected by default. All 52 packs from its current
          card viewer are available, plus the preserved 2017 archive, official printable
          cards and optional club originals. Duplicate wording appears once across packs;
          distinct Pick/Draw versions are preserved. Small bonus packs may need a base deck.
        </p>
        <div className="card-pack-bulk"><button disabled={!host || !connected} onClick={() => action({ type: 'packs', enabled: room.packs.filter((p) => p.collection === 'xyzzy-live').map((p) => p.id) })}>Select all 52 Xyzzy packs</button><button disabled={!host || !connected} onClick={() => action({ type: 'packs', enabled: ['pyx-live-2'] })}>Use US base only</button><CardCatalog packIds={room.enabled} packs={room.packs} /></div>
        <label className="card-pack-search">
          Find a deck · {room.enabled.length} selected
          <input type="search" value={packQuery} placeholder="Base, Red Box, holiday…"
            onChange={(e) => setPackQuery(e.target.value)} />
        </label>
        <div className="card-pack-options">
        {room.packs.filter((pack) => pack.name.toLowerCase().includes(packQuery.toLowerCase())).map((pack) => (
          <div key={pack.id} className="card-pack">
            <label className="pack">
              <span>
                <strong>{pack.name}</strong>
                <small>
                  {pack.license ? `${pack.author} · ${pack.license}` : 'Original club cards'}
                </small>
                <small>{pack.promptCount} black · {pack.answerCount} white</small>
              </span>
              <input
                type="checkbox"
                checked={room.enabled.includes(pack.id)}
                disabled={!host || !connected}
                onChange={() =>
                  action({
                    type: 'packs',
                    enabled: room.enabled.includes(pack.id)
                      ? room.enabled.filter((id) => id !== pack.id)
                      : [...room.enabled, pack.id],
                  })
                }
              />
            </label>
            {pack.license && (
              <details className="card-attribution">
                <summary>Source & license · {pack.edition || 'historic printable'}</summary>
                <p>Card content credited above; noncommercial, share alike.{' '}
                <a href={pack.licenseUrl} target="_blank" rel="noreferrer">
                  License
                </a>{' '}
                ·{' '}
                <a href={pack.source} target="_blank" rel="noreferrer">
                  Source
                </a>{' '}
                · <a href={serverUrl + pack.download}>Download attributed card data</a>. Not the
                latest retail edition; no affiliation is claimed.</p>
              </details>
            )}
          </div>
        ))}
        </div>
      </div>
    </>
  )
}
function FilledPrompt({ prompt, texts }) {
  const parts = prompt.split(/_{3,}/)
  return (
    <div className="filled-prompt">
      {parts.length === 1 ? (
        <>
          <p>{prompt}</p>
          <ol>
            {texts.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ol>
        </>
      ) : (
        <p>
          {parts.map((part, i) => (
            <span key={i}>
              {part}
              {i < parts.length - 1 && <mark>{texts[i] || '____'}</mark>}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
function readFavorites() {
  try {
    const value = JSON.parse(localStorage.getItem('afterhours-card-favorites'))
    return Array.isArray(value)
      ? value
          .filter(
            (v) =>
              typeof v?.prompt === 'string' &&
              Array.isArray(v.texts) &&
              v.texts.every((t) => typeof t === 'string'),
          )
          .slice(0, 40)
      : []
  } catch {
    return []
  }
}
export default function CardGame({ room, action, connected }) {
  const g = room.game,
    [ids, setIds] = useState([]),
    [favorites, setFavorites] = useState(readFavorites),
    [message, setMessage] = useState(''),
    [wager, setWager] = useState(false),
    [temporaryMode, setTemporaryMode] = useState(false),
    [temporaryTexts, setTemporaryTexts] = useState(() => Array(g.pick).fill('')),
    [previousRound, setPreviousRound] = useState(() => ({ roundId: g.roundId, pick: g.pick }))
  const selected = ids.filter((id) => g.hand.some((c) => c.id === id)),
    texts = selected.map((id) => g.hand.find((c) => c.id === id).text),
    practice = g.mode === 'practice',
    judge = g.czarId === room.me,
    needed = g.pick * (wager && !practice ? 2 : 1),
    ownScore = room.players.find((p) => p.id === room.me)?.score || 0,
    temporaryChoicePending =
      !practice && room.phase === 'submit' && g.temporaryPlaysEnabled === null,
    temporaryPlaySelected =
      !practice && g.temporaryPlaysEnabled === true && temporaryMode,
    trimmedTemporaryTexts = temporaryTexts.map((text) => text.trim()),
    temporaryInsufficient = ownScore < g.temporaryWager,
    temporarySubmissionDisabled =
      !connected || temporaryTexts.length !== g.pick ||
      trimmedTemporaryTexts.some((text) => !text) ||
      temporaryInsufficient
  const name = (id) => room.players.find((p) => p.id === id)?.name || 'Departed player'
  const send = (data) => action({ ...data, roundId: g.roundId })
  if (previousRound.roundId !== g.roundId || previousRound.pick !== g.pick) {
    setPreviousRound({ roundId: g.roundId, pick: g.pick })
    setIds([])
    setWager(false)
    setTemporaryTexts(Array(g.pick).fill(''))
  }
  function selectPlayMode(useTemporaryPlay) {
    setTemporaryMode(useTemporaryPlay)
    setIds([])
    if (useTemporaryPlay) setWager(false)
  }
  function toggle(id) {
    setMessage('')
    setIds(
      selected.includes(id)
        ? selected.filter((value) => value !== id)
        : selected.length < needed
          ? [...selected, id]
          : selected,
    )
  }
  function move(index, direction) {
    const next = [...selected]
    ;[next[index], next[index + direction]] = [next[index + direction], next[index]]
    setIds(next)
  }
  function favorite() {
    const next = [{ prompt: g.prompt, texts: g.preview }, ...favorites].slice(0, 40)
    try {
      localStorage.setItem('afterhours-card-favorites', JSON.stringify(next))
      setFavorites(next)
      setMessage('Combination saved on this device.')
    } catch {
      setMessage('Device storage is unavailable. This combination could not be saved.')
    }
  }
  return (
    <div className="card-game">
      <div className="section-title">
        <div>
          <div className="eyebrow">
            {practice ? 'Solo workshop' : `Round ${g.round} · Card Czar: ${name(g.czarId)}`}
          </div>
          <h2>
            {room.phase === 'finished'
              ? `${g.championName || name(g.champion)} wins the match`
              : practice
                ? 'Try something unexpected.'
                : room.phase === 'judge'
                  ? 'The plays are in.'
                  : room.phase === 'result'
                    ? 'A point well played.'
                    : 'Make it memorable.'}
          </h2>
        </div>
        <span className="pill">
          {practice ? 'No score' : `${g.submittedCount} / ${g.requiredCount} plays`}
        </span>
      </div>
      <CardCatalog packIds={room.enabled} packs={room.packs} />
      {practice && (
        <label className="practice-prompt-picker">
          Choose a practice prompt
          <select
            aria-label="Practice prompt"
            value={g.promptId}
            disabled={!connected}
            onChange={(e) => send({ type: 'practice-prompt', promptId: e.target.value })}
          >
            {g.practicePrompts.map((p) => (
              <option key={p.id} value={p.id}>
                Pick {p.pick} · {p.text}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="prompt-card">
        <span>
          {g.draw ? `Draw ${g.draw} · ` : ''}Pick {g.pick}
        </span>
        <strong>{g.prompt}</strong>
      </div>
      {g.copies > 1 && (
        <p className="hint">
          This small pack uses {g.copies} shuffled copies to fill the table. The full classic
          deck uses one copy.
        </p>
      )}
      {g.draw > 0 && room.phase === 'submit' && !judge && (
        <p className="notice">
          This prompt gives you {g.draw} extra cards before choosing {g.pick}.
        </p>
      )}
      {temporaryChoicePending && (
        <section className="temporary-choice" aria-label="Temporary-play decision">
          {room.me === room.hostId ? (
            <>
              <h3>Choose the play rules for this match</h3>
              <p className="hint">This decision stays in place for the rest of the match.</p>
              <div className="game-controls">
                <button
                  className="primary"
                  disabled={!connected}
                  onClick={() => send({ type: 'temporary-choice', allow: true })}
                >
                  Allow temporary plays
                </button>
                <button
                  disabled={!connected}
                  onClick={() => send({ type: 'temporary-choice', allow: false })}
                >
                  Use normal hands only
                </button>
              </div>
            </>
          ) : (
            <p className="notice temporary-choice-wait" role="status">
              Waiting for the host to decide whether temporary plays are on.
            </p>
          )}
        </section>
      )}
      {!practice && typeof g.temporaryPlaysEnabled === 'boolean' && (
        <p className="notice" role="status">
          {g.temporaryPlaysEnabled
            ? 'Temporary plays enabled for this match'
            : 'Normal hands only for this match'}
        </p>
      )}
      {(practice ||
        (room.phase === 'submit' && !judge && !g.submitted && !temporaryChoicePending)) && (
        <>
          {g.temporaryPlaysEnabled === true && !practice && (
            <fieldset className="temporary-mode-selector">
              <legend>Choose your play</legend>
              <label>
                <input
                  type="radio"
                  name={`card-play-mode-${g.roundId}`}
                  value="hand"
                  checked={!temporaryMode}
                  onChange={() => selectPlayMode(false)}
                />
                Use cards from my hand
              </label>
              <label>
                <input
                  type="radio"
                  name={`card-play-mode-${g.roundId}`}
                  value="temporary"
                  checked={temporaryMode}
                  onChange={() => selectPlayMode(true)}
                />
                Write a temporary play
              </label>
            </fieldset>
          )}
          <h3>
            {temporaryPlaySelected
              ? `Write ${g.pick === 1 ? 'your answer' : `${g.pick} answers`}`
              : g.pick === 1
                ? 'Choose your answer'
                : `Choose ${g.pick} cards in reading order`}
          </h3>
          {temporaryPlaySelected ? (
            <div className="temporary-play-form">
              <div className="notice temporary-play-wager" role="status">
                <p>
                  <strong>
                    Temporary stake: {g.temporaryWager} point{g.temporaryWager === 1 ? '' : 's'}.
                  </strong>{' '}
                  Your current score: {ownScore}.
                </p>
                <p className="hint">
                  Stake is set after {g.roundsPlayed ?? 0} completed round
                  {(g.roundsPlayed ?? 0) === 1 ? '' : 's'}.
                </p>
                {temporaryInsufficient && (
                  <p className="temporary-play-feedback">
                    Insufficient score: earn {g.temporaryWager - ownScore} more point
                    {g.temporaryWager - ownScore === 1 ? '' : 's'} to submit this play.
                  </p>
                )}
                {!connected && (
                  <p className="temporary-play-feedback">Reconnect to submit this play.</p>
                )}
              </div>
              {Array.from({ length: g.pick }, (_, i) => (
                <label className="temporary-answer" key={i}>
                  Answer {i + 1}
                  <input
                    type="text"
                    autoComplete="off"
                    maxLength={500}
                    value={temporaryTexts[i] ?? ''}
                    onChange={(e) => {
                      const value = e.target.value
                      setTemporaryTexts((previous) => {
                        const next = Array.from({ length: g.pick }, (_, index) => previous[index] ?? '')
                        next[i] = value
                        return next
                      })
                    }}
                  />
                </label>
              ))}
              <div className="game-controls">
                <button
                  className="primary"
                  disabled={temporarySubmissionDisabled}
                  onClick={() => send({ type: 'temporary-submit', texts: trimmedTemporaryTexts })}
                >
                  Submit temporary play
                </button>
                <button
                  disabled={!temporaryTexts.some((text) => text.length > 0)}
                  onClick={() => setTemporaryTexts(Array(g.pick).fill(''))}
                >
                  Clear answers
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="hint">
                Tap cards to select them. Selection numbers show how they will be read.
              </p>
              {!practice && ownScore > 0 && (
                <label className="card-wager">
                  <input
                    type="checkbox"
                    checked={wager}
                    onChange={(e) => {
                      setWager(e.target.checked)
                      setIds([])
                    }}
                  />
                  Bet one point to submit a second play. The winner receives wagered points; your
                  own stake returns if you win.
                </label>
              )}
              {wager && (
                <p className="notice">
                  Choose {needed} cards: the first {g.pick} form play one; the next {g.pick} form
                  play two. One point is staked when you submit.
                </p>
              )}
              <div className="card-hand">
                {g.hand.map((card) => (
                  <button
                    key={card.id}
                    className={'card-choice ' + (selected.includes(card.id) ? 'selected' : '')}
                    disabled={
                      !connected || (!selected.includes(card.id) && selected.length >= needed)
                    }
                    aria-pressed={selected.includes(card.id)}
                    onClick={() => toggle(card.id)}
                  >
                    <span>{card.text}</span>
                    <small>
                      {selected.includes(card.id) ? (
                        `Answer ${selected.indexOf(card.id) + 1}`
                      ) : (
                        <ClubIcon name="cards" size={14} />
                      )}
                    </small>
                  </button>
                ))}
              </div>
              {selected.length > 0 && (
                <div className="card-order">
                  <h3>Your reading order</h3>
                  <ol>
                    {selected.map((id, i) => (
                      <li key={id}>
                        <span>{texts[i]}</span>
                        <button
                          aria-label={`Move answer ${i + 1} earlier`}
                          disabled={!i}
                          onClick={() => move(i, -1)}
                        >
                          ↑
                        </button>
                        <button
                          aria-label={`Move answer ${i + 1} later`}
                          disabled={i === selected.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          ↓
                        </button>
                      </li>
                    ))}
                  </ol>
                  <FilledPrompt prompt={g.prompt} texts={texts.slice(0, g.pick)} />
                  {wager && texts.length > g.pick && (
                    <>
                      <div className="eyebrow">SECOND PLAY</div>
                      <FilledPrompt prompt={g.prompt} texts={texts.slice(g.pick)} />
                    </>
                  )}
                </div>
              )}
              <div className="game-controls">
                <button
                  className="primary"
                  disabled={!connected || selected.length !== needed}
                  onClick={() =>
                    send({
                      type: practice ? 'practice-preview' : 'submit',
                      cardIds: selected.slice(0, g.pick),
                      ...(wager && !practice ? { extraCardIds: selected.slice(g.pick) } : {}),
                    })
                  }
                >
                  {practice
                    ? 'Preview combination'
                    : wager
                      ? 'Submit two plays · bet 1 point'
                      : `Submit ${g.pick === 1 ? 'answer' : `${g.pick} answers`}`}
                </button>
                <button disabled={!selected.length} onClick={() => setIds([])}>
                  Clear selection
                </button>
              </div>
            </>
          )}
        </>
      )}
      {room.phase === 'submit' && !temporaryChoicePending && (judge || g.submitted) && (
        <p className="notice">
          {judge
            ? 'You’re judging this round. Everyone else is choosing their play.'
            : 'Your play is in. It stays anonymous until the reveal.'}
        </p>
      )}
      {room.phase === 'judge' && (
        <>
          <h3>{judge ? 'Pick the funniest combination.' : 'The Card Czar is choosing…'}</h3>
          <div className="card-plays">
            {g.submissions.map((play, i) => (
              <button
                key={play.id}
                className="card-play"
                disabled={!judge || !connected}
                onClick={() => send({ type: 'judge', submissionId: play.id })}
              >
                <small>Play {i + 1}</small>
                <FilledPrompt prompt={g.prompt} texts={play.texts} />
              </button>
            ))}
          </div>
          <p className="hint">
            Answer order is preserved; author identities remain hidden until the result.
          </p>
        </>
      )}
      {['result', 'finished'].includes(room.phase) && g.winner && (
        <div className="card-result" role="status">
          <div className="eyebrow">{name(g.winner.playerId)} · Winning play</div>
          <FilledPrompt prompt={g.prompt} texts={g.winner.texts} />
          <p>
            One normal round point awarded
            {g.winnerPot > 0
              ? ` plus ${g.winnerPot} point${g.winnerPot === 1 ? '' : 's'} from the ordinary wager pot`
              : ''}
            {g.winner.temporaryWager > 0
              ? ` · ${g.winner.temporaryWager} point${g.winner.temporaryWager === 1 ? '' : 's'} returned from the temporary stake`
              : ''}
            {room.cardOptions.target ? ` · first to ${room.cardOptions.target} wins` : ''}.
          </p>
        </div>
      )}
      {room.phase === 'result' && room.me === room.hostId && (
        <button className="primary" onClick={() => send({ type: 'next' })}>
          Deal next round <ClubIcon name="arrow-right" size={16} />
        </button>
      )}
      {room.phase === 'finished' && (
        <p className="notice">
          Match complete. Return to the lobby to change packs, players or the goal and play
          again.
        </p>
      )}
      {practice && (
        <>
          <div className="game-controls">
            <button disabled={!connected} onClick={() => send({ type: 'practice-next' })}>
              New prompt
            </button>
            <button
              disabled={!connected}
              onClick={() => {
                setIds([])
                send({ type: 'practice-redeal' })
              }}
            >
              Redeal hand
            </button>
          </div>
          {g.preview && (
            <div className="card-result">
              <div className="eyebrow">Your combination</div>
              <FilledPrompt prompt={g.prompt} texts={g.preview} />
              <button onClick={favorite}>Save this combination</button>
            </div>
          )}
          {message && (
            <p role="status" className="notice">
              {message}
            </p>
          )}
          <details className="card-favorites">
            <summary>Saved combinations ({favorites.length})</summary>
            {favorites.map((entry, i) => (
              <FilledPrompt key={i} prompt={entry.prompt} texts={entry.texts} />
            ))}
          </details>
        </>
      )}
      <p className="hint">
        {practice
          ? 'Practice does not consume a match score. Favorites stay in this browser.'
          : 'Hands refill to ten each round. Read the black card aloud, then read every anonymous answer before choosing. Rando computer players choose randomly; human Card Czars decide their own favorites.'}
      </p>
    </div>
  )
}
