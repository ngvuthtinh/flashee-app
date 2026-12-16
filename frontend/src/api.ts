// Thin client for the backend auth API. All calls use relative `/api/...` URLs:
// in dev the Vite proxy forwards them to the backend, so the browser sees ONE origin
// (no CORS, and the httpOnly refresh cookie travels automatically).

// Older versions kept the refresh token in localStorage, where any script on the page (e.g. via XSS) can read it.
// It now lives only in the httpOnly cookie, so drop any copy left behind in this browser.
try {
  localStorage.removeItem('flashee.refreshToken')
} catch {
  // storage unavailable (private mode, blocked): nothing to clean up
}

export type UserRole = 'CUSTOMER' | 'ADMIN'

export interface User {
  id: string
  user_name: string
  email_address: string
  phone_number: string | null
  role: UserRole
  created_at: string
}

export interface RegisterInput {
  user_name: string
  email_address: string
  phone_number: string
  password: string
}

export interface LoginInput {
  email_address: string
  password: string
}

// Public catalog (GET /api/product). Prices are DECIMAL columns, which Postgres returns as strings.
export interface ProductListItem {
  id: string
  name: string
  description: string | null
  price_from: string
  in_stock: boolean
  thumbnail_url: string | null
}

export interface ProductImage {
  color: string | null
  image_url: string
  is_thumbnail: boolean
}

export interface ProductVariant {
  id: string
  color: string | null
  size: string | null
  price: string
  in_stock: boolean
}

export interface ProductDetail {
  id: string
  name: string
  description: string | null
  variants: ProductVariant[]
  images: ProductImage[] // thumbnail first
}

export interface ProductPage {
  items: ProductListItem[]
  pagination: { limit: number; has_more: boolean; next_cursor: string | null }
}

export interface CartItem {
  id: string
  product_variant_id: string
  product_id: string
  product_name: string
  color: string | null
  size: string | null
  image_url: string | null
  unit_price: string
  quantity: number
  line_total: string
  available: boolean // false when the product or variant is no longer sold
  in_stock: boolean
}

export interface Cart {
  items: CartItem[]
  subtotal: string
}

export interface Order {
  id: string
  order_code: string
  status: 'PENDING' | 'PAID' | 'CANCELLED'
  payment_status: 'UNPAID' | 'PAID' | 'REFUNDED'
  total_amount: string
  shipping_address: string
  created_at: string
}

export interface OrderItem {
  product_name: string
  image_url: string | null
  color: string | null
  size: string | null
  quantity: number
  unit_price: string
  subtotal: string
}

export interface OrderDetail extends Order {
  items: OrderItem[]
}

export interface OrderPage {
  items: Order[]
  pagination: { limit: number; has_more: boolean; next_cursor: string | null }
}

// The pending payment of an order. Only the gateway's signed webhook can move it on, never the browser.
export interface Payment {
  id: string
  order_id: string
  amount: string
  status: 'PENDING'
}

interface Envelope<T> {
  success: boolean
  message?: string
  data: T
  errors?: Record<string, string>
}

export interface ApiResult<T> {
  status: number
  body: Envelope<T>
}

// The refresh token never appears in a response body: the backend sets it as an httpOnly cookie.
interface AuthData {
  user: User
  accessToken: string
}

interface RefreshData {
  accessToken: string
}

export class ApiError extends Error {
  status: number
  body: unknown
  fieldErrors: Record<string, string>

  constructor(message: string, status: number, body: unknown, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
    this.fieldErrors = fieldErrors
  }
}

// The access token lives in memory only: a page reload loses it and we re-obtain it via /refresh.
let accessToken: string | null = null

function saveSession(data: { accessToken: string }) {
  accessToken = data.accessToken
}

function clearSession() {
  accessToken = null
}

async function request<T>(
  method: string,
  path: string,
  opts: { body?: unknown; auth?: boolean; headers?: Record<string, string> } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { ...opts.headers }
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.auth && accessToken) headers['Authorization'] = `Bearer ${accessToken}`

  const res = await fetch(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })

  const body = (await res.json().catch(() => ({ success: false, message: res.statusText }))) as Envelope<T>
  if (!res.ok) throw new ApiError(body.message ?? 'Request failed', res.status, body, body.errors)
  return { status: res.status, body }
}

// Refresh tokens are single-use (rotation), so two concurrent refreshes with the same token would
// trip reuse detection and revoke the whole session. Share one in-flight call between all callers
// (React StrictMode runs effects twice in dev, which would otherwise do exactly that).
let refreshing: Promise<ApiResult<RefreshData>> | null = null

async function doRefresh(): Promise<ApiResult<RefreshData>> {
  try {
    // No body: the browser sends the httpOnly refresh cookie by itself.
    const result = await request<RefreshData>('POST', '/api/auth/refresh')
    saveSession(result.body.data)
    return result
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) clearSession()
    throw err
  }
}

function refresh(): Promise<ApiResult<RefreshData>> {
  refreshing ??= doRefresh().finally(() => {
    refreshing = null
  })
  return refreshing
}

// Call a protected endpoint; if the access token expired (401), refresh once and retry.
async function authed<T>(
  method: string,
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
): Promise<ApiResult<T>> {
  try {
    return await request<T>(method, path, { auth: true, body, headers })
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      await refresh()
      return request<T>(method, path, { auth: true, body, headers })
    }
    throw err
  }
}

export const api = {
  async register(input: RegisterInput) {
    const result = await request<AuthData>('POST', '/api/auth/register', { body: input })
    saveSession(result.body.data)
    return result
  },

  async login(input: LoginInput) {
    const result = await request<AuthData>('POST', '/api/auth/login', { body: input })
    saveSession(result.body.data)
    return result
  },

  refresh,

  me() {
    return authed<{ user: User }>('GET', '/api/auth/me')
  },

  async logout() {
    try {
      return await request<null>('POST', '/api/auth/logout', { auth: true })
    } finally {
      clearSession()
    }
  },

  // Keyset pagination: pass the previous page's next_cursor as `after` to get the next page.
  async listProducts(after: string | null, limit = 9) {
    const params = new URLSearchParams({ limit: String(limit) })
    if (after) params.set('after', after)
    const result = await request<ProductPage>('GET', `/api/product?${params}`)
    return result.body.data
  },

  async getProduct(id: string) {
    const result = await request<{ product: ProductDetail }>('GET', `/api/product/${encodeURIComponent(id)}`)
    return result.body.data.product
  },

  async getCart() {
    const result = await authed<Cart>('GET', '/api/cart')
    return result.body.data
  },

  // Adding a variant that is already in the cart increases its quantity.
  async addCartItem(variantId: string, quantity: number) {
    await authed('POST', '/api/cart/items', { product_variant_id: variantId, quantity })
  },

  async updateCartItem(itemId: string, quantity: number) {
    await authed('PATCH', `/api/cart/items/${encodeURIComponent(itemId)}`, { quantity })
  },

  async removeCartItem(itemId: string) {
    await authed('DELETE', `/api/cart/items/${encodeURIComponent(itemId)}`)
  },

  // Checkout: only the listed cart items are ordered, the rest stay in the cart.
  // Sending the same idempotencyKey again returns the order already created instead of making a second one.
  async createOrder(cartItemIds: string[], shippingAddress: string, idempotencyKey: string) {
    const result = await authed<{ order: Order }>(
      'POST',
      '/api/orders',
      { cart_item_ids: cartItemIds, shipping_address: shippingAddress },
      { 'Idempotency-Key': idempotencyKey },
    )
    return result.body.data.order
  },

  // Own orders, newest first, keyset pagination like the catalog.
  async listOrders(after: string | null, limit = 10) {
    const params = new URLSearchParams({ limit: String(limit) })
    if (after) params.set('after', after)
    const result = await authed<OrderPage>('GET', `/api/orders?${params}`)
    return result.body.data
  },

  async getOrder(id: string) {
    const result = await authed<{ order: OrderDetail }>('GET', `/api/orders/${encodeURIComponent(id)}`)
    return result.body.data.order
  },

  // Only an unpaid order can be cancelled (409 otherwise); its items go back to stock.
  async cancelOrder(id: string) {
    const result = await authed<{ order: Order }>('POST', `/api/orders/${encodeURIComponent(id)}/cancel`)
    return result.body.data.order
  },

  // The server takes the amount from the order. Calling again returns the same pending payment.
  async startPayment(orderId: string) {
    const result = await authed<{ payment: Payment }>('POST', `/api/orders/${encodeURIComponent(orderId)}/payments`)
    return result.body.data.payment
  },

  // Full-page navigation (not fetch): the browser must follow the redirect chain through Google.
  startGoogleLogin() {
    window.location.assign('/api/auth/google')
  },

  // Linking needs the Bearer token, which a plain navigation can't send: ask for the Google URL via
  // fetch (this also sets the oauth_state/oauth_link cookies), then navigate to it.
  async startGoogleLink() {
    const result = await authed<{ url: string }>('POST', '/api/auth/google/link')
    window.location.assign(result.body.data.url)
    return result
  },
}

export function describeError(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return 'Cannot reach the server. Is the backend running?'
}
