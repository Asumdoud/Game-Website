import { filterShelfSections } from '../../shared/catalog.mjs'
import { ClubIcon } from './club/ClubIcon'

const filters = [
  { id: 'all', label: 'All' },
  { id: 'solo', label: 'Solo' },
  { id: 'multiplayer', label: 'Multiplayer' },
  { id: 'special', label: 'Special' },
]

function getCountLabel(game, counts, countsStatus) {
  if (countsStatus === 'loading') return 'Loading plays'
  if (countsStatus !== 'ready') return 'Plays unavailable'

  const count = Number.isSafeInteger(counts?.[game.id]) && counts[game.id] >= 0
    ? counts[game.id]
    : 0
  return game.id === 'openfront' ? `Launches: ${count}` : `Plays: ${count}`
}

function GameCard({
  game,
  counts,
  countsStatus,
  onSelectGame,
  onOpenFront,
  openFrontUrl,
  pending,
}) {
  const className = `game-card ${game.category === 'Drawing' ? 'blue' : game.multi ? 'purple' : 'orange'}`
  const countLabel = getCountLabel(game, counts, countsStatus)

  return (
    <article className={className}>
      <div className="game-icon" aria-hidden="true">
        <ClubIcon name={game.id} size={20} />
      </div>
      <span className="game-label">
        {game.category} ·{' '}
        {game.id === 'openfront'
          ? 'Solo + multiplayer · separate app'
          : game.multi
            ? `${game.min}–${game.max} players`
            : 'Solo'}
      </span>
      <h3>{game.name}</h3>
      <p>{game.description}</p>
      {game.reference && (
        <small className="reference-label">
          {game.reference === 'Original territory game'
            ? 'Original territory game'
            : `Based on ${game.reference} rules · original code`}
        </small>
      )}
      {game.id === 'openfront' && (
        <>
          <small className="reference-label">
            OpenFrontIO fork · AGPL-3.0 · separate from Frontier
          </small>
          <small className="reference-label">
            Launches count outbound clicks; external matches are not observed.
          </small>
        </>
      )}
      <div className="game-card-footer">
        <span className="game-count">{countLabel}</span>
        {game.id === 'openfront' ? (
          <a
            className="game-link game-action"
            href={openFrontUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onOpenFront(game)}
          >
            {import.meta.env.VITE_OPENFRONT_URL
              ? 'Play OpenFront fork'
              : 'Open official OpenFront'}{' '}
            <ClubIcon name="arrow-up-right" size={16} />
          </a>
        ) : (
          <button
            className="game-action"
            type="button"
            disabled={pending && game.multi}
            onClick={() => onSelectGame(game)}
          >
            {game.multi ? 'Create room' : 'Play game'}{' '}
            <ClubIcon name={game.multi ? 'arrow-up-right' : 'arrow-right'} size={16} />
          </button>
        )}
      </div>
    </article>
  )
}

export default function GameShelf({
  query,
  sectionFilter,
  counts,
  countsStatus,
  onQueryChange,
  onSectionChange,
  onSelectGame,
  onOpenFront,
  openFrontUrl,
  connectionStatus,
  pending = false,
}) {
  const sections = filterShelfSections({ section: sectionFilter, query })
  const resultCount = sections.reduce((total, section) => total + section.games.length, 0)

  return (
    <div className="catalog">
      <div className="catalog-head">
        <div>
          <div className="eyebrow">Pick a game</div>
          <h2>The game shelf</h2>
        </div>
        <p>Choose a game for tonight</p>
      </div>
      <div className="shelf-tools">
        <label>
          Search games
          <input
            aria-label="Search games"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search"
          />
        </label>
        <div className="filter-tabs" role="group" aria-label="Filter games">
          {filters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              aria-pressed={sectionFilter === filter.id}
              onClick={() => onSectionChange(filter.id)}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <p className="shelf-connection-status" role="status">
          {connectionStatus}
        </p>
      </div>
      <p className="shelf-results" role="status" aria-live="polite">
        {resultCount} {resultCount === 1 ? 'game' : 'games'}
      </p>
      {sections.length ? (
        sections.map((section) => {
          const headingId = `game-shelf-${section.id}-heading`
          return (
            <section
              className={`shelf-section shelf-section--${section.id}`}
              aria-labelledby={headingId}
              key={section.id}
            >
              <div className="shelf-section-heading">
                <span className="shelf-section-badge">{section.title}</span>
                <h3 id={headingId}>{section.title}</h3>
              </div>
              <div className="game-grid expanded-shelf">
                {section.games.map((game) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    counts={counts}
                    countsStatus={countsStatus}
                    onSelectGame={onSelectGame}
                    onOpenFront={onOpenFront}
                    openFrontUrl={openFrontUrl}
                    pending={pending}
                  />
                ))}
              </div>
            </section>
          )
        })
      ) : (
        <p className="shelf-empty">No games match your search.</p>
      )}
      <p className="shelf-note">Pick a game, bring your people, and make a night of it.</p>
    </div>
  )
}
