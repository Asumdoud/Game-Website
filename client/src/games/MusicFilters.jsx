export function MusicFilterGroup({ label, allLabel, items, selected, onChange }) {
  function toggle(item) {
    onChange(
      selected.includes(item)
        ? selected.filter((value) => value !== item)
        : [...selected, item],
    )
  }

  return (
    <section className="music-filter-group">
      <div className="music-filter-heading">
        <h3>{label}</h3>
        <span>{selected.length ? `${selected.length} selected` : 'All included'}</span>
      </div>
      <div className="music-filter-choices" role="group" aria-label={`Include ${label.toLowerCase()}`}>
        <button
          type="button"
          className="music-filter-all"
          aria-pressed={selected.length === 0}
          onClick={() => onChange([])}
        >
          {allLabel}
        </button>
        {items.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={selected.includes(item)}
            onClick={() => toggle(item)}
          >
            {item}
          </button>
        ))}
      </div>
    </section>
  )
}
