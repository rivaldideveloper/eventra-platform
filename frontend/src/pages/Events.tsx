import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getEvents, type EventItem } from '../services/events'

const money = (value: string | number | null) => value == null ? 'Belum tersedia' : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value))
const eventDate = (value: string) => new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(value.replace(' ', 'T')))

function Events() {
  const [params, setParams] = useSearchParams()
  const [events, setEvents] = useState<EventItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const query = params.get('q') || ''
  const category = params.get('category') || 'Semua'

  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    getEvents({ q: query, category }).then(({ events: rows }) => { if (active) setEvents(rows) })
      .catch((err: Error) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [query, category])

  const categories = useMemo(() => [...new Set(events.map((event) => event.category_name).filter(Boolean))], [events])

  return (
    <main className="page-shell">
      <div className="page-heading"><span className="section-label">JELAJAHI EVENT</span><h1>Temukan event berikutnya.</h1><p>Pilih pengalaman yang ingin kamu ikuti.</p></div>
      <div className="filter-bar">
        <input aria-label="Cari event" value={query} onChange={(e) => setParams((old) => { const next = new URLSearchParams(old); e.target.value ? next.set('q', e.target.value) : next.delete('q'); return next })} placeholder="Cari nama event, lokasi, kategori..." />
        <select aria-label="Filter kategori" value={category} onChange={(e) => setParams((old) => { const next = new URLSearchParams(old); e.target.value === 'Semua' ? next.delete('category') : next.set('category', e.target.value); return next })}>
          <option value="Semua">Semua kategori</option>{categories.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>
      <p className="result-count">{loading ? 'Memuat event...' : `${events.length} event ditemukan`}</p>
      {error && <div className="empty-state">{error}</div>}
      {!loading && !error && <div className="event-grid">
        {events.map((event) => <article className="event-card" key={event.id}>
          <Link to={`/events/${event.slug}`} className="event-image"><img src={event.image || 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=900'} alt={event.title} /><span className="event-category">{event.category_name.toUpperCase()}</span></Link>
          <div className="event-info"><span className="event-date">{eventDate(event.start_at)}</span><h3><Link to={`/events/${event.slug}`}>{event.title}</Link></h3><p>⌖ {event.venue_name || event.city || 'Lokasi menyusul'}</p><div className="event-bottom"><div><small>Mulai dari</small><strong>{money(event.min_price)}</strong></div><Link className="event-arrow" to={`/events/${event.slug}`}>↗</Link></div></div>
        </article>)}
      </div>}
      {!loading && !error && events.length === 0 && <div className="empty-state">Event tidak ditemukan atau belum dipublikasikan.</div>}
    </main>
  )
}
export default Events
