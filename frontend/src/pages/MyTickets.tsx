import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const API_BASE = '/api/v1'

type Order = {
  order_code: string
  status: string
  subtotal: number
  service_fee: number
  total_amount: number
  expires_at: string
  paid_at: string | null
  created_at: string
  ticket_name: string
  quantity: number
  event_title: string
  event_slug: string
  start_at: string
  venue_name: string | null
  city: string | null
  payment_url: string | null
  payment_status: string | null
}

type Ticket = {
  ticket_code: string
  status: string
  attendee_name: string | null
  event_title: string
  event_slug: string
  start_at: string
  venue_name: string | null
  city: string | null
  ticket_name: string
  order_code: string
}

const dateTime = (value: string) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value.replace(' ', 'T')))

const money = (value: number) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(Number(value || 0))

const statusLabel: Record<string, string> = {
  pending: 'Menunggu pembayaran',
  paid: 'Lunas',
  cancelled: 'Dibatalkan',
  expired: 'Kedaluwarsa',
  failed: 'Gagal',
}

function MyTickets() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [paymentMessage, setPaymentMessage] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (authLoading) return
    if (!user) { navigate('/login', { replace: true }); return }
    const token = localStorage.getItem('eventra_token')
    const orderCode = searchParams.get('order')

    const load = async () => {
      try {
        if (orderCode) {
          const response = await fetch(`${API_BASE}/checkout/${encodeURIComponent(orderCode)}`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          const result = await response.json()
          if (response.ok && result.success) {
            const status = result.data?.order?.status
            setPaymentMessage(status === 'paid'
              ? 'Pembayaran berhasil. Tiket digital kamu sudah diterbitkan.'
              : `Status pesanan ${orderCode}: ${statusLabel[status] || status || 'belum diketahui'}.`)
          }
        }

        const response = await fetch(`${API_BASE}/my-tickets`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const result = await response.json()
        if (!response.ok || !result.success) throw new Error(result.messages?.error || result.message || 'Gagal memuat pesanan.')
        setOrders((result.data?.orders || []) as Order[])
        setTickets((result.data?.tickets || []) as Ticket[])
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat pesanan.')
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [authLoading, user, navigate, searchParams])

  return (
    <main className="page-shell">
      <div className="page-heading">
        <span className="section-label">AKUN EVENTRA</span>
        <h1>Pesanan &amp; Tiket Saya</h1>
        <p>Semua pesanan, termasuk yang belum dibayar, dan tiket digital yang sudah diterbitkan.</p>
      </div>

      {paymentMessage && <div className="checkout-message">{paymentMessage}</div>}
      {loading && <div className="empty-state">Memuat pesanan...</div>}
      {error && <div className="empty-state">{error}</div>}

      {!loading && !error && orders.length === 0 && (
        <div className="empty-state">Belum ada pesanan. <Link to="/events">Jelajahi event</Link></div>
      )}

      {!loading && !error && orders.length > 0 && (
        <section className="my-ticket-list">
          <h2>Riwayat Pesanan</h2>
          {orders.map((order) => (
            <article className="my-ticket" key={order.order_code}>
              <div>
                <span className="section-label">{order.ticket_name} · {order.quantity} tiket</span>
                <h2>{order.event_title}</h2>
                <p>{dateTime(order.start_at)}</p>
                <p>{order.venue_name}{order.city ? `, ${order.city}` : ''}</p>
                <p><small>Kode pesanan: {order.order_code}</small></p>
                <p><strong>Total: {money(order.total_amount)}</strong></p>
                <p>Status: <strong>{statusLabel[order.status] || order.status}</strong></p>
                {order.status === 'pending' && order.payment_url && (
                  <a className="register-btn" href={order.payment_url}>Lanjutkan pembayaran</a>
                )}
                {order.status === 'pending' && <p><small>Batas pembayaran: {dateTime(order.expires_at)}</small></p>}
              </div>
            </article>
          ))}
        </section>
      )}

      {!loading && !error && tickets.length > 0 && (
        <section className="my-ticket-list">
          <h2>Tiket Digital</h2>
          {tickets.map((ticket) => (
            <article className="my-ticket" key={ticket.ticket_code}>
              <div>
                <span className="section-label">{ticket.ticket_name}</span>
                <h2>{ticket.event_title}</h2>
                <p>{dateTime(ticket.start_at)}</p>
                <p>{ticket.venue_name}{ticket.city ? `, ${ticket.city}` : ''}</p>
              </div>
              <div className="ticket-code">
                <small>KODE TIKET</small>
                <strong>{ticket.ticket_code}</strong>
                <small>{ticket.status.toUpperCase()}</small>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  )
}

export default MyTickets
