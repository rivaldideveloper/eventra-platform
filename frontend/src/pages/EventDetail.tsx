import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { createCheckout, getEvent, type EventItem, type TicketType } from '../services/events'


const money = (value: string | number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value))
const dateTime = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(value.replace(' ', 'T')))

function EventDetail() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const [event, setEvent] = useState<EventItem | null>(null)
  const [ticketId, setTicketId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [buyerName, setBuyerName] = useState(user?.name || '')
  const [buyerEmail, setBuyerEmail] = useState(user?.email || '')
  const [buyerPhone, setBuyerPhone] = useState('')
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getEvent(slug).then(({ event: row }) => { if (active) { setEvent(row); setTicketId(row.ticket_types?.[0]?.id || '') } })
      .catch((err: Error) => { if (active) setError(err.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug])

  useEffect(() => { if (user) { setBuyerName(user.name); setBuyerEmail(user.email) } }, [user])

  const selected: TicketType | undefined = event?.ticket_types?.find((ticket) => ticket.id === ticketId)
  const subtotal = selected ? Number(selected.price) * quantity : 0
  const fee = Math.round(subtotal * 0.05)
  const total = subtotal + fee
  const remaining = selected ? Math.max(0, Number(selected.quota) - Number(selected.sold_count)) : 0

  async function handleCheckout(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError('')
    if (!user) { navigate('/login', { state: { from: `/events/${slug}` } }); return }
    if (!selected) { setError('Pilih jenis tiket terlebih dahulu.'); return }
    setPaying(true)
    try {
      const checkout = await createCheckout({ ticket_type_id: Number(ticketId), quantity, buyer_name: buyerName, buyer_email: buyerEmail, buyer_phone: buyerPhone })
      if (!checkout.payment_url) throw new Error('Duitku tidak mengembalikan URL pembayaran.')
      window.location.assign(checkout.payment_url)
      return
    } catch (err) { setError(err instanceof Error ? err.message : 'Checkout gagal.') }
    finally { setPaying(false) }
  }


  if (loading || authLoading) return <main className="page-shell"><div className="empty-state">Memuat detail event...</div></main>
  if (error && !event) return <main className="page-shell"><div className="empty-state">{error} <Link to="/events">Kembali ke event</Link></div></main>
  if (!event) return <main className="page-shell"><div className="empty-state">Event tidak ditemukan. <Link to="/events">Kembali ke daftar event</Link></div></main>

  return <main className="page-shell">
    <Link className="back-link" to="/events">← Kembali ke event</Link>
    <div className="detail-hero"><img src={event.images?.[0]?.image_path || event.image || ''} alt={event.title} /><span>{event.category_name?.toUpperCase()}</span></div>
    <div className="detail-grid">
      <section className="detail-content"><span className="section-label">DETAIL EVENT</span><h1>{event.title}</h1>
        <div className="detail-meta"><span>◷ {dateTime(event.start_at)}</span><span>⌖ {event.venue_name}{event.city ? `, ${event.city}` : ''}</span></div>
        <h2>Tentang event</h2><p>{event.description || 'Informasi event akan diperbarui oleh penyelenggara.'}</p>
      </section>
      <aside className="booking-card"><span className="section-label">PESAN TIKET</span>
        {event.ticket_types?.length ? <form className="checkout-form" onSubmit={handleCheckout}>
          <label>Jenis tiket<select value={ticketId} onChange={(e) => { setTicketId(e.target.value); setQuantity(1) }}>{event.ticket_types.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.name} — {money(ticket.price)}</option>)}</select></label>
          {selected && <><small>{remaining} tiket tersedia · Maks. {selected.max_per_order} per transaksi</small><label>Jumlah tiket<input type="number" min="1" max={Math.min(10, Number(selected.max_per_order), remaining)} value={quantity} onChange={(e) => setQuantity(Math.max(1, Math.min(Number(e.target.value) || 1, 10, Number(selected.max_per_order), Math.max(1, remaining))))} /></label></>}
          <label>Nama pemesan<input required value={buyerName} onChange={(e) => setBuyerName(e.target.value)} maxLength={150} /></label>
          <label>Email<input required type="email" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} maxLength={150} /></label>
          <label>Nomor WhatsApp<input required type="tel" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} placeholder="08xxxxxxxxxx" maxLength={25} /></label>
          <div className="checkout-summary"><div><span>Subtotal</span><strong>{money(subtotal)}</strong></div><div><span>Biaya layanan (5%)</span><strong>{money(fee)}</strong></div><div className="checkout-total"><span>Total</span><strong>{money(total)}</strong></div></div>
          {error && <p className="checkout-error">{error}</p>}
          {!user && <p>Silakan login untuk melanjutkan pemesanan.</p>}
          <button type="submit" disabled={paying || remaining < 1}>{paying ? 'Menyiapkan pembayaran...' : user ? 'Lanjutkan pembayaran' : 'Login untuk memesan'}</button>
          <small>Pembayaran diproses melalui Duitku. Pesanan otomatis kedaluwarsa setelah 15 menit jika belum dibayar.</small>
        </form> : <p>Belum ada tiket yang tersedia untuk event ini.</p>}
      </aside>
    </div>
  </main>
}
export default EventDetail
