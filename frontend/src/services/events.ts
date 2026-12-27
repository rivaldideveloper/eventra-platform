const API_BASE = '/api/v1'

export type TicketType = {
  id: string
  name: string
  description: string | null
  price: string
  quota: string
  sold_count: string
  max_per_order: string
  sales_start_at: string | null
  sales_end_at: string | null
}

export type EventItem = {
  id: string
  title: string
  slug: string
  description: string | null
  organizer_name: string | null
  venue_name: string | null
  address: string | null
  city: string | null
  province: string | null
  start_at: string
  end_at: string | null
  category_name: string
  category_slug?: string
  min_price: string | null
  remaining_quota?: string | null
  image: string | null
  images?: { image_path: string; alt_text: string | null; is_cover: string }[]
  ticket_types?: TicketType[]
}

type ApiResponse<T> = { success: boolean; message?: string; data?: T }

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init)
  let result: ApiResponse<T>
  try { result = await response.json() as ApiResponse<T> }
  catch { throw new Error(`Server mengirim respons tidak valid (HTTP ${response.status}).`) }
  if (!response.ok || !result.success || !result.data) throw new Error(result.message || `Permintaan gagal (HTTP ${response.status}).`)
  return result.data
}

export function getEvents(params?: { q?: string; category?: string }) {
  const query = new URLSearchParams()
  if (params?.q) query.set('q', params.q)
  if (params?.category) query.set('category', params.category)
  return api<{ events: EventItem[] }>(`/events${query.size ? `?${query.toString()}` : ''}`)
}

export function getEvent(slug: string) {
  return api<{ event: EventItem }>(`/events/${encodeURIComponent(slug)}`)
}

export async function createCheckout(input: {
  ticket_type_id: number
  quantity: number
  buyer_name: string
  buyer_email: string
  buyer_phone: string
}) {
  const token = localStorage.getItem('eventra_token')
  if (!token) throw new Error('Silakan login terlebih dahulu.')
  return api<{
    order_code: string
    payment_url: string
    reference: string
    subtotal: number
    service_fee: number
    total_amount: number
    expires_at: string
  }>('/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  })
}

export function getOrderStatus(orderCode: string) {
  const token = localStorage.getItem('eventra_token')
  return api<{ order: { status: string; total_amount: string }; payment: { transaction_status: string } | null }>(`/checkout/${encodeURIComponent(orderCode)}`, {
    headers: { Authorization: `Bearer ${token || ''}` },
  })
}
