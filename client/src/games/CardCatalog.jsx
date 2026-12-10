import { useEffect, useRef, useState } from 'react'
import './card-catalog.css'
import { ClubIcon } from '../club/ClubIcon'
const serverUrl = import.meta.env.VITE_SERVER_URL || (import.meta.env.PROD ? location.origin : 'http://localhost:3001')

function CatalogDialog({ packIds, packs, onClose }) {
  const dialog = useRef(null)
  const [query, setQuery] = useState(''), [type, setType] = useState('all'), [offset, setOffset] = useState(0), [data, setData] = useState(null), [error, setError] = useState('')
  const selection = packIds.join(',')
  useEffect(() => { const el = dialog.current; el.showModal(); return () => el.close() }, [])
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ packs: selection, q: query, type, offset: String(offset) })
        const response = await fetch(`${serverUrl}/api/cards/catalog?${params}`, { signal: controller.signal, credentials: 'include' })
        const result = await response.json()
        if (!response.ok) throw Error(result.error || 'Card catalog unavailable.')
        setData(result); setError('')
      } catch (e) { if (e.name !== 'AbortError') { setError(e.message); setData(null) } }
    }, 120)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [selection, query, type, offset])
  return <dialog ref={dialog} className="card-catalog" aria-labelledby="card-catalog-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
    <div className="card-catalog-header"><div><h2 id="card-catalog-title">View cards</h2><p>{packIds.length} selected packs{data ? ` · ${data.blackCount.toLocaleString()} black · ${data.whiteCount.toLocaleString()} white` : ''}</p></div><button onClick={onClose} aria-label="Close card viewer">Close <ClubIcon name="close" size={16} /></button></div>
    <p className="hint">Browse the published cards in your selected packs. Repeated wording appears once; distinct Pick/Draw versions remain separate.</p>
    <div className="card-catalog-filters"><label>Search card text<input type="search" value={query} placeholder="Search every selected card…" onChange={(e) => { setQuery(e.target.value); setOffset(0) }} /></label><label>Card type<select value={type} onChange={(e) => { setType(e.target.value); setOffset(0) }}><option value="all">All cards</option><option value="black">Black · prompts</option><option value="white">White · answers</option></select></label></div>
    {error && <p className="notice" role="alert">{error}</p>}
    {data ? <><p role="status" className="hint">{data.total ? `${data.offset + 1}–${Math.min(data.offset + data.pageSize, data.total)} of ${data.total.toLocaleString()} matching cards` : 'No matching cards.'}</p><div className="card-catalog-grid">{data.cards.map((card) => <article key={`${card.type}-${card.sourceId}`} className={`catalog-card ${card.type}`}><p>{card.text}</p><small>{card.type === 'black' ? `${card.draw ? `Draw ${card.draw} · ` : ''}Pick ${card.pick}` : 'White card'}<span>{packs.find((p) => p.id === card.pack)?.name}</span></small></article>)}</div><div className="card-catalog-paging"><button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - data.pageSize))}><ClubIcon name="arrow-left" size={16} /> Previous cards</button><button disabled={offset + data.pageSize >= data.total} onClick={() => setOffset(offset + data.pageSize)}>Next cards <ClubIcon name="arrow-right" size={16} /></button></div></> : !error && <p role="status">Loading cards…</p>}
  </dialog>
}
export default function CardCatalog(props) {
  const [open, setOpen] = useState(false)
  return <><button onClick={() => setOpen(true)}>View cards</button>{open && <CatalogDialog {...props} onClose={() => setOpen(false)} />}</>
}
