import { useEffect, useState, type CSSProperties } from 'react'
import { ShoppingBag, ShoppingCart, Trash2 } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router'
import { api, describeError, type Cart, type CartItem } from '@/lib/api'
import { formatPrice, toneFor } from '@/lib/format'
import Picture from '@/components/ui/Picture'
import Stepper from '@/components/ui/Stepper'
import { Loading, Spinner } from '@/components/ui/Spinner'

const canBuy = (item: CartItem) => item.available && item.in_stock

const MAX_ORDER_ITEMS = 50 // same limit as the backend validation
const checkbox = 'h-5 w-5 shrink-0 cursor-pointer accent-brand disabled:cursor-not-allowed'

// Inline "are you sure", so a mis-tap never deletes something.
function Confirm(props: { question: string; busy: boolean; pending: boolean; onYes: () => void; onNo: () => void }) {
  const { question, busy, pending, onYes, onNo } = props
  return (
    <div role="alertdialog" aria-label={question} className="reveal flex flex-wrap items-center justify-end gap-3">
      <span className="mr-auto text-[15px] font-medium">{question}</span>
      <button type="button" onClick={onNo} className="h-9 cursor-pointer rounded-full bg-canvas px-4 text-[15px] font-medium">
        Keep
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onYes}
        className="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-danger px-4 text-[15px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending && <Spinner size={15} />}
        Remove
      </button>
    </div>
  )
}

interface RowProps {
  item: CartItem
  busy: boolean
  pending: boolean // this row is the one being changed
  onQuantity: (item: CartItem, quantity: number) => void
  onRemove: (item: CartItem) => void
  // Only rows that can be bought get a checkbox.
  selected?: boolean
  onSelect?: (item: CartItem, selected: boolean) => void
}

function Row({ item, busy, pending, onQuantity, onRemove, selected = false, onSelect }: RowProps) {
  const [confirming, setConfirming] = useState(false)
  const buyable = canBuy(item)
  const variant = [item.color, item.size].filter(Boolean).join(', ')

  return (
    <li className="flex gap-4 p-5 sm:gap-6 sm:p-7">
      {onSelect && (
        <input
          type="checkbox"
          aria-label={`Select ${[item.product_name, variant].filter(Boolean).join(', ')}`}
          checked={selected}
          disabled={busy}
          onChange={(e) => onSelect(item, e.target.checked)}
          className={`${checkbox} mt-6 sm:mt-8`}
        />
      )}
      {/* The variant colour sits behind the picture and stands in if it does not load. */}
      <div
        aria-hidden="true"
        className={`h-16 w-16 shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/10 sm:h-20 sm:w-20 ${buyable ? '' : 'opacity-35 grayscale'}`}
        style={{ backgroundColor: toneFor(item.color).bg }}
      >
        <Picture src={item.image_url} alt="" className="h-full w-full object-cover" fallback={null} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className={`min-w-0 ${buyable ? '' : 'text-muted'}`}>
            <h2 className="text-[19px] leading-tight font-semibold tracking-tight">
              {/* A product that is no longer sold has no page to open. */}
              {item.available ? <Link to={`/product/${item.product_id}`}>{item.product_name}</Link> : item.product_name}
            </h2>
            <p className="mt-1 text-[15px] text-muted">
              {variant && <span className="block">{variant}</span>}
              <span className="block tabular-nums">{formatPrice(item.unit_price)}</span>
            </p>
          </div>
          {buyable ? (
            <span className="text-[19px] font-semibold tabular-nums">{formatPrice(item.line_total)}</span>
          ) : (
            <span className="rounded-full bg-[#e8e8ed] px-3 py-1 text-[13px] font-medium text-muted">
              {item.available ? 'Sold out' : 'No longer sold'}
            </span>
          )}
        </div>

        {confirming ? (
          <Confirm question="Remove this item?" busy={busy} pending={pending} onYes={() => onRemove(item)} onNo={() => setConfirming(false)} />
        ) : (
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
            {buyable ? (
              <Stepper
                value={item.quantity}
                label={item.product_name}
                disabled={busy}
                onChange={(quantity) => onQuantity(item, quantity)}
                onBelowMin={() => setConfirming(true)}
              />
            ) : (
              <span className="text-[15px] text-muted tabular-nums">Quantity {item.quantity}</span>
            )}
            {pending && (
              <span role="status" aria-label="Updating" className="text-muted">
                <Spinner />
              </span>
            )}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(true)}
              className="flex cursor-pointer items-center gap-1.5 text-[15px] text-muted hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 size={17} aria-hidden="true" />
              Remove
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

export default function CartPage({ onCount }: { onCount: (count: number) => void }) {
  const [cart, setCart] = useState<Cart | null>(null)
  // What is being changed right now: a cart item id, or 'unavailable' for "remove all".
  const [pending, setPending] = useState<string | null>(null)
  const busy = pending !== null
  const [error, setError] = useState('')
  const [clearing, setClearing] = useState(false)
  const navigate = useNavigate()
  // Coming back from checkout, the same items stay ticked.
  const returned = (useLocation().state as { ids?: string[] } | null)?.ids
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(returned))

  useEffect(() => {
    let cancelled = false
    api
      .getCart()
      .then((data) => {
        if (!cancelled) setCart(data)
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Keep the header badge in step with what this page shows.
  useEffect(() => {
    if (cart) onCount(cart.items.length)
  }, [cart, onCount])

  // Change the cart on the server, then reload it: prices and stock shown are always the server's.
  // The reload also runs after a failure, so a row that is already gone disappears.
  async function mutate(target: string, change: () => Promise<void>) {
    setPending(target)
    setError('')
    try {
      await change()
    } catch (err) {
      setError(describeError(err))
    }
    try {
      setCart(await api.getCart())
    } catch (err) {
      setError(describeError(err))
    }
    setPending(null)
  }

  const changeQuantity = (item: CartItem, quantity: number) => mutate(item.id, () => api.updateCartItem(item.id, quantity))
  const remove = (item: CartItem) => mutate(item.id, () => api.removeCartItem(item.id))

  const items = cart?.items ?? []
  const buyable = items.filter(canBuy)
  const unavailable = items.filter((item) => !canBuy(item))
  // Derived from what is buyable now, so a removed or sold-out item drops out of the selection by itself.
  const selected = buyable.filter((item) => picked.has(item.id))
  // Computed here rather than using cart.subtotal, which counts items that are not selected.
  const total = selected.reduce((sum, item) => sum + Number(item.line_total), 0)
  const allSelected = buyable.length > 0 && selected.length === buyable.length
  const tooMany = selected.length > MAX_ORDER_ITEMS

  function select(item: CartItem, on: boolean) {
    setPicked((current) => {
      const next = new Set(current)
      if (on) next.add(item.id)
      else next.delete(item.id)
      return next
    })
  }

  function checkOut() {
    const ids = selected.map((item) => item.id)
    // Remember the ticks on this history entry too, so the browser's Back button restores them.
    navigate('/cart', { replace: true, state: { ids } })
    navigate('/checkout', { state: { ids } })
  }

  async function removeUnavailable() {
    await mutate('unavailable', async () => {
      for (const item of unavailable) await api.removeCartItem(item.id)
    })
    setClearing(false)
  }

  const rows = (list: CartItem[], selectable: boolean) =>
    list.map((item) => (
      <Row
        key={item.id}
        item={item}
        busy={busy}
        pending={pending === item.id}
        onQuantity={changeQuantity}
        onRemove={remove}
        selected={picked.has(item.id)}
        onSelect={selectable ? select : undefined}
      />
    ))

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 pb-20 sm:px-8">
      <h1 className="reveal pt-14 pb-10 text-5xl leading-[1.05] font-semibold tracking-[-0.035em] sm:pt-20 sm:text-[72px]">
        Your cart.
      </h1>

      {error && (
        <p role="alert" className="mb-5 text-[15px] text-danger">
          {error}
        </p>
      )}

      {!cart && !error && <Loading className="py-16" />}

      {cart && items.length === 0 && (
        <div className="reveal flex flex-col items-center gap-4 rounded-[28px] bg-white px-8 py-16 text-center">
          <ShoppingCart size={56} strokeWidth={1.2} className="text-line" aria-hidden="true" />
          <p className="text-[17px] text-muted">Your cart is empty.</p>
          <Link
            to="/"
            className="flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-[15px] font-medium text-white hover:bg-brand-hover"
          >
            <ShoppingBag size={18} aria-hidden="true" />
            Shop all products
          </Link>
        </div>
      )}

      {items.length > 0 && (
        <div style={{ '--i': 1 } as CSSProperties} className="reveal grid items-start gap-5 lg:grid-cols-[1fr_320px]">
          <div className="flex min-w-0 flex-col gap-5">
            {buyable.length > 0 && (
              <div className="divide-y divide-line/60 rounded-[28px] bg-white">
                <label className="flex cursor-pointer items-center gap-4 px-5 py-4 text-[15px] font-medium sm:gap-6 sm:px-7">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    disabled={busy}
                    onChange={(e) => setPicked(new Set(e.target.checked ? buyable.map((item) => item.id) : []))}
                    className={checkbox}
                  />
                  Select all ({buyable.length})
                </label>
                <ul className="divide-y divide-line/60">{rows(buyable, true)}</ul>
              </div>
            )}

            {unavailable.length > 0 && (
              <section aria-labelledby="unavailable-heading" className="flex flex-col gap-3">
                <div className="flex flex-col gap-2 px-2 pt-3">
                  <h2 id="unavailable-heading" className="text-[19px] font-semibold tracking-tight">
                    Unavailable right now
                  </h2>
                  {clearing ? (
                    <Confirm
                      question={`Remove all ${unavailable.length} unavailable?`}
                      busy={busy}
                      pending={pending === 'unavailable'}
                      onYes={removeUnavailable}
                      onNo={() => setClearing(false)}
                    />
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[15px] text-muted">Keep them for later or remove them. They are not in your total.</p>
                      <button
                        type="button"
                        onClick={() => setClearing(true)}
                        className="flex cursor-pointer items-center gap-1.5 text-[15px] text-brand"
                      >
                        <Trash2 size={17} aria-hidden="true" />
                        Remove all
                      </button>
                    </div>
                  )}
                </div>
                <ul className="divide-y divide-line/60 rounded-[28px] bg-white/55">{rows(unavailable, false)}</ul>
              </section>
            )}
          </div>

          <aside className="rounded-[28px] bg-white p-7 lg:sticky lg:top-[72px]">
            <p className="text-[15px] text-muted">
              Subtotal, {selected.length} {selected.length === 1 ? 'item' : 'items'} selected
            </p>
            <p aria-live="polite" className="mt-1 text-[32px] leading-tight font-semibold tracking-tight tabular-nums">
              {formatPrice(total)}
            </p>

            {tooMany && <p className="mt-3 text-[13px] text-danger">Order at most {MAX_ORDER_ITEMS} items at a time.</p>}
            <button
              type="button"
              onClick={checkOut}
              disabled={busy || selected.length === 0 || tooMany}
              className="mt-5 flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-brand text-[17px] font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              Check out
            </button>
            {selected.length === 0 && <p className="mt-3 text-[13px] text-muted">Tick the items you want to order.</p>}
          </aside>
        </div>
      )}
    </main>
  )
}
