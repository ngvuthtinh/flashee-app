import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, CircleCheck, CreditCard, LoaderCircle } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router'
import { api, ApiError, describeError, type CartItem, type Order, type Payment } from './api'
import { formatPrice, toneFor } from './format'
import Picture from './Picture'
import { Loading, Spinner } from './Spinner'

const page = 'mx-auto w-full max-w-[760px] px-5 pb-20 sm:px-8'
const card = 'rounded-[28px] bg-white p-6 sm:p-8'

function Line({ item }: { item: CartItem }) {
  const variant = [item.color, item.size].filter(Boolean).join(', ')
  return (
    <li className="flex gap-4 py-4">
      <div
        aria-hidden="true"
        className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/10"
        style={{ backgroundColor: toneFor(item.color).bg }}
      >
        <Picture src={item.image_url} alt="" className="h-full w-full object-cover" fallback={null} />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-[17px] leading-tight font-semibold">{item.product_name}</h3>
        {variant && <p className="mt-1 text-[15px] text-muted">{variant}</p>}
        <p className="text-[15px] text-muted tabular-nums">
          {formatPrice(item.unit_price)} × {item.quantity}
        </p>
      </div>
      <span className="text-[17px] font-medium tabular-nums">{formatPrice(item.line_total)}</span>
    </li>
  )
}

const PAYMENT_LABELS = { UNPAID: 'Not paid yet', PAID: 'Paid', REFUNDED: 'Refunded' } as const

function Placed({ order }: { order: Order }) {
  const [payment, setPayment] = useState<Payment | null>(null)
  const [paying, setPaying] = useState(false)
  const [payError, setPayError] = useState('')
  const payable = order.status === 'PENDING' && order.payment_status === 'UNPAID'

  async function pay() {
    setPaying(true)
    setPayError('')
    try {
      setPayment(await api.startPayment(order.id))
    } catch (err) {
      setPayError(describeError(err))
    }
    setPaying(false)
  }

  return (
    <main className={page}>
      <section role="status" className={`${card} reveal mt-14 flex flex-col items-start gap-4`}>
        <CircleCheck size={40} strokeWidth={1.6} className="text-brand" aria-hidden="true" />
        <h1 className="text-[32px] font-semibold tracking-tight">Order placed</h1>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[17px]">
          <dt className="text-muted">Order code</dt>
          <dd className="font-semibold tabular-nums">{order.order_code}</dd>
          <dt className="text-muted">Total</dt>
          <dd className="tabular-nums">{formatPrice(order.total_amount)}</dd>
          <dt className="text-muted">Ship to</dt>
          <dd className="break-words">{order.shipping_address}</dd>
          <dt className="text-muted">Payment</dt>
          <dd>{payment ? 'Waiting for confirmation' : PAYMENT_LABELS[order.payment_status]}</dd>
        </dl>

        {/* There is no endpoint to read an order back yet, so this screen cannot learn that the payment succeeded. */}
        {payment && (
          <div className="w-full rounded-2xl bg-canvas px-5 py-4 text-[15px]">
            <p className="font-semibold">Payment of {formatPrice(payment.amount)} started</p>
            <p className="mt-1 text-muted">Waiting for the payment gateway to confirm it. This is a test gateway, no money moves.</p>
            <p className="mt-2 break-all text-muted">
              Reference <span className="select-all text-ink tabular-nums">{payment.id}</span>
            </p>
          </div>
        )}
        {payError && (
          <p role="alert" className="text-[15px] text-danger">
            {payError}
          </p>
        )}

        <div className="mt-2 flex flex-wrap gap-3">
          {payable && (
            <button
              type="button"
              onClick={pay}
              disabled={paying}
              className={`flex cursor-pointer items-center gap-2 rounded-full px-6 py-3 text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                payment ? 'bg-canvas' : 'bg-brand text-white hover:bg-brand-hover'
              }`}
            >
              {paying ? <Spinner /> : <CreditCard size={18} aria-hidden="true" />}
              {paying ? 'Starting payment…' : payment ? 'Retry payment' : 'Pay now'}
            </button>
          )}
          <Link to="/" className="rounded-full bg-canvas px-6 py-3 text-[15px] font-medium">
            Continue shopping
          </Link>
          <Link to="/cart" className="rounded-full bg-canvas px-6 py-3 text-[15px] font-medium">
            Back to cart
          </Link>
        </div>
      </section>
    </main>
  )
}

function Review({ ids, onOrdered }: { ids: string[]; onOrdered: () => void }) {
  const [items, setItems] = useState<CartItem[] | null>(null)
  const [address, setAddress] = useState('')
  const [addressMissing, setAddressMissing] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState<Order | null>(null)
  const [error, setError] = useState('')
  // One key per distinct request: a retry of the same order reuses it, a changed order gets a new one.
  const attempt = useRef<{ payload: string; key: string } | null>(null)

  // Read the cart again here, so the invoice shows the server's current prices and stock.
  useEffect(() => {
    let cancelled = false
    api
      .getCart()
      .then((cart) => {
        if (!cancelled) setItems(cart.items)
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (placed) return <Placed order={placed} />

  const lines = (items ?? []).filter((item) => ids.includes(item.id) && item.available && item.in_stock)
  const changed = items !== null && lines.length !== ids.length
  const subtotal = lines.reduce((sum, item) => sum + Number(item.line_total), 0)

  async function placeOrder(e: FormEvent) {
    e.preventDefault()
    if (!address.trim()) {
      setAddressMissing(true)
      return
    }
    setPlacing(true)
    setError('')
    const itemIds = lines.map((item) => item.id)
    const payload = JSON.stringify([[...itemIds].sort(), address.trim()])
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: crypto.randomUUID() }
    try {
      const order = await api.createOrder(itemIds, address.trim(), attempt.current.key)
      setPlaced(order)
      onOrdered()
      window.scrollTo(0, 0)
    } catch (err) {
      setError(describeError(err))
      // Stock or item changed: reload so the invoice shows it. Not on a network or server error: the order may
      // have been created with the response lost, and the items must stay here so the user can retry it.
      if (err instanceof ApiError && (err.status === 404 || err.status === 409)) {
        await api
          .getCart()
          .then((cart) => setItems(cart.items))
          .catch(() => undefined)
      }
    }
    setPlacing(false)
  }

  return (
    <main className={page}>
      <Link to="/cart" state={{ ids }} className="inline-flex items-center gap-1 py-6 text-[17px] text-brand">
        <ChevronLeft size={20} aria-hidden="true" />
        Back to cart
      </Link>
      <h1 className="reveal pb-8 text-5xl leading-[1.05] font-semibold tracking-[-0.035em] sm:text-[56px]">Check out.</h1>

      {error && (
        <p role="alert" className="mb-5 text-[15px] text-danger">
          {error}
        </p>
      )}
      {!items && !error && <Loading className="py-16" />}
      {changed && (
        <p role="alert" className="mb-5 rounded-2xl bg-danger/8 px-5 py-4 text-[15px] text-danger">
          Some items you picked can no longer be ordered. Go back to your cart and choose again.
        </p>
      )}

      {items && (
        <form onSubmit={placeOrder} noValidate className="reveal flex flex-col gap-5">
          <section className={card}>
            <label htmlFor="shipping-address" className="text-[19px] font-semibold tracking-tight">
              Shipping address
            </label>
            <textarea
              id="shipping-address"
              rows={3}
              maxLength={500}
              autoComplete="street-address"
              placeholder="House number, street, ward, city"
              value={address}
              aria-invalid={addressMissing || undefined}
              onChange={(e) => {
                setAddress(e.target.value)
                setAddressMissing(false)
              }}
              className="mt-3 block w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] placeholder:text-muted focus:border-brand aria-invalid:border-danger"
            />
            {addressMissing && <p className="mt-2 text-[13px] text-danger">Enter a shipping address.</p>}
          </section>

          <section aria-labelledby="summary-heading" className={card}>
            <h2 id="summary-heading" className="text-[19px] font-semibold tracking-tight">
              Order summary
            </h2>
            <ul className="mt-2 divide-y divide-line/60">
              {lines.map((item) => (
                <Line key={item.id} item={item} />
              ))}
            </ul>

            {/* The backend charges no shipping fee and has no discounts yet, so total = subtotal. */}
            <dl className="mt-2 flex flex-col gap-2 border-t border-dashed border-line pt-5 text-[17px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Shipping fee</dt>
                <dd className="tabular-nums">{formatPrice(0)}</dd>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-line/60 pt-4">
                <dt className="font-semibold">Total</dt>
                <dd className="text-[32px] leading-tight font-semibold tracking-tight tabular-nums">{formatPrice(subtotal)}</dd>
              </div>
            </dl>
          </section>

          <button
            type="submit"
            disabled={placing || changed || lines.length === 0}
            className="flex h-13 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand text-[17px] font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            {placing && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
            {placing ? 'Placing order…' : 'Place order'}
          </button>
        </form>
      )}
    </main>
  )
}

export default function CheckoutPage({ onOrdered }: { onOrdered: () => void }) {
  // The cart page passes the ticked cart item ids along with the navigation.
  const ids = (useLocation().state as { ids?: string[] } | null)?.ids
  if (!ids?.length) return <Navigate to="/cart" replace />
  return <Review ids={ids} onOrdered={onOrdered} />
}
