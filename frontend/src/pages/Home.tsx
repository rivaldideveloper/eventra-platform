import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getEvents, type EventItem } from '../services/events'

const categories = [
  ['♫', 'Musik', 'Konser & festival'],
  ['◈', 'Teknologi', 'Tech & innovation'],
  ['✧', 'Seni', 'Art & exhibition'],
  ['⚽', 'Olahraga', 'Sports & competition'],
  ['◎', 'Bisnis', 'Business & networking'],
]
const money = (value: string | null) => value == null ? 'Belum tersedia' : new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value))
const eventDate = (value: string) => new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value.replace(' ', 'T'))).toUpperCase()

function Home() {
  const [events, setEvents] = useState<EventItem[]>([])
  useEffect(() => { getEvents().then(({ events: rows }) => setEvents(rows.slice(0, 3))).catch(() => setEvents([])) }, [])
  return <main>
    <section className="hero"><div className="hero-content">
      <div className="eyebrow"><span className="live-dot" />PLATFORM EVENT & TIKET INDONESIA</div>
      <h1>Temukan pengalaman<br /><span>yang tak terlupakan.</span></h1>
      <p>Dari konser musik hingga konferensi bisnis. Temukan event menarik dan pesan tiketmu dengan mudah di satu tempat.</p>
      <form className="search-box" action="/events" method="get"><span>⌕</span><input type="search" name="q" placeholder="Cari event, konser, atau lokasi..." aria-label="Cari event" /><button type="submit">Jelajahi</button></form>
      <div className="hero-meta"><span>✦ Event pilihan</span><span>✦ Tiket digital</span><span>✦ Pembayaran mudah</span></div>
    </div><div className="hero-visual"><img src="https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=1200" alt="Suasana festival musik" /><div className="visual-overlay" /><div className="floating-card"><span>EVENT PILIHAN</span><strong>Live the moment.</strong><small>Discover something extraordinary.</small></div></div></section>
    <section className="categories" id="categories"><div className="section-heading"><div><span className="section-label">TEMUKAN MINATMU</span><h2>Jelajahi kategori</h2></div><Link to="/events">Semua kategori →</Link></div>
      <div className="category-grid">{categories.map(([icon, name, description]) => <Link to={`/events?category=${encodeURIComponent(name)}`} className="category-card" key={name}><span className="category-icon">{icon}</span><strong>{name}</strong><small>{description}</small></Link>)}</div>
    </section>
    <section className="events-section" id="explore"><div className="section-heading"><div><span className="section-label">JANGAN LEWATKAN</span><h2>Event pilihan</h2><p>Temukan pengalaman menarik berikutnya.</p></div><Link to="/events">Lihat semua event →</Link></div>
      <div className="event-grid">{events.map((event) => <article className="event-card" key={event.id}><Link to={`/events/${event.slug}`} className="event-image"><img src={event.image || 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=900'} alt={event.title} /><span className="event-category">{event.category_name?.toUpperCase()}</span></Link><div className="event-info"><span className="event-date">{eventDate(event.start_at)}</span><h3><Link to={`/events/${event.slug}`}>{event.title}</Link></h3><p>⌖ {event.venue_name || event.city}</p><div className="event-bottom"><div><small>Mulai dari</small><strong>{money(event.min_price)}</strong></div><Link className="event-arrow" to={`/events/${event.slug}`} aria-label={`Lihat ${event.title}`}>↗</Link></div></div></article>)}</div>
      {events.length === 0 && <div className="empty-state">Event pilihan akan tampil setelah tersedia.</div>}
    </section>
    <section className="organizer-section" id="organizer"><div><span className="section-label">UNTUK PENYELENGGARA</span><h2>Wujudkan event hebat bersama Eventra.</h2><p>Kelola event, jual tiket, pantau transaksi, dan kelola peserta melalui satu dashboard.</p><Link className="organizer-cta" to="/register">Mulai sebagai Organizer ↗</Link></div><div className="organizer-symbol" aria-hidden="true">e.</div></section>
  </main>
}
export default Home
