import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Check, ChevronLeft, ImageOff, ShoppingCart, X } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { api, ApiError, describeError, type ProductDetail, type User } from '@/lib/api'
import { flyToCart } from '@/lib/flyToCart'
import { formatPrice, toneFor } from '@/lib/format'
import Picture from '@/components/ui/Picture'
import Stepper from '@/components/ui/Stepper'
import { Spinner } from '@/components/ui/Spinner'

type State =
  | { status: 'loading' }
  | { status: 'error'; notFound: boolean; message: string }
  | { status: 'ready'; product: ProductDetail }

// Distinct non-null values, in the order the variants arrive.
function unique(values: (string | null)[]): string[] {
  return [...new Set(values.filter((value): value is string => value !== null))]
}

// undefined while the session is still being restored, null when signed out
type Viewer = User | null | undefined

interface DetailProps {
  product: ProductDetail
  user: Viewer
  onAdded: () => void
}

const LETTER_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']

// Smallest first: letter sizes by the list above, everything else by number ("9" before "10", "40" before "41").
function compareSizes(a: string, b: string): number {
  const rankA = LETTER_SIZES.indexOf(a.toUpperCase())
  const rankB = LETTER_SIZES.indexOf(b.toUpperCase())
  if (rankA !== -1 && rankB !== -1) return rankA - rankB
  return a.localeCompare(b, undefined, { numeric: true })
}

function Detail({ product, user, onAdded }: DetailProps) {
  const { variants } = product
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [quantity, setQuantity] = useState(1)
  // Set when "Add to cart" is pressed before a size is chosen: points at what is missing.
  const [sizeMissing, setSizeMissing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [toastId, setToastId] = useState(0) // restarts the timer when the same message repeats
  const stageRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const sizeRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast, toastId])
  const colors = unique(variants.map((v) => v.color))
  const sizes = unique(variants.map((v) => v.size)).sort(compareSizes)

  // Start on the first colour that still has stock, so the page never opens on a sold-out colour by accident.
  const defaultColor = colors.find((c) => variants.some((v) => v.color === c && v.in_stock)) ?? colors[0] ?? null
  const [pickedColor, setPickedColor] = useState<string | null>(null)
  const [pickedSize, setPickedSize] = useState<string | null>(null)
  const color = pickedColor ?? defaultColor

  const find = (c: string | null, s: string | null) => variants.find((v) => v.color === c && v.size === s)

  // The picture follows the chosen colour; clicking a thumbnail can show another one.
  const [pickedImage, setPickedImage] = useState<string | null>(null)
  const colorImage =
    product.images.find((i) => i.color === color) ?? product.images.find((i) => i.is_thumbnail) ?? product.images[0]
  const shownImage = pickedImage ?? colorImage?.image_url ?? null

  function chooseColor(next: string) {
    setPickedImage(null)
    setError('')
    setPickedColor(next)
    // Keep the chosen size only if this colour comes in it and it is in stock.
    if (pickedSize && !find(next, pickedSize)?.in_stock) setPickedSize(null)
  }

  const needsSize = sizes.length > 0
  const variant = needsSize ? (pickedSize ? find(color, pickedSize) : undefined) : find(color, null)
  const colorHasStock = variants.some((v) => v.color === color && v.in_stock)

  let status = 'In stock'
  let statusClass = 'text-muted'
  if (!colorHasStock || (variant && !variant.in_stock)) {
    status = 'Sold out'
    statusClass = 'text-danger'
  } else if (needsSize && !pickedSize) {
    status = 'Select a size'
  }

  const prices = variants.map((v) => Number(v.price))
  const lowest = Math.min(...prices)
  const priceText = variant
    ? formatPrice(variant.price)
    : prices.every((p) => p === lowest)
      ? formatPrice(lowest)
      : `From ${formatPrice(lowest)}`

  const tone = toneFor(color)

  const soldOut = status === 'Sold out'

  async function addToCart() {
    // Like Shopee: the button stays pressable, and pressing it too early shows what to choose.
    if (!variant) {
      setSizeMissing(true)
      sizeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sizeRef.current?.animate({ translate: ['0px', '-7px', '7px', '-4px', '0px'] }, { duration: 360 })
      }
      return
    }
    // The cart belongs to an account: sign in first, then come back to this product.
    if (!user) {
      navigate('/account', { state: { from: pathname } })
      return
    }
    setAdding(true)
    setError('')
    try {
      await api.addCartItem(variant.id, quantity)
    } catch (err) {
      setError(describeError(err))
      setAdding(false)
      return
    }

    const summary = [product.name, variant.color, variant.size].filter(Boolean).join(', ')
    await flyToCart(stageRef.current, buttonRef.current, tone.bg, shownImage)
    // The badge and the message update when the item "arrives".
    onAdded()
    setToast(`${quantity} × ${summary}`)
    setToastId((n) => n + 1)
    setAdding(false)
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-14">
      <div className="reveal flex min-w-0 flex-col gap-3 lg:sticky lg:top-[72px] lg:self-start">
        {/* The colour field stays behind the photo, and is all that shows if there is no photo. */}
        <div
          ref={stageRef}
          className="aspect-square overflow-hidden rounded-[28px] transition-colors duration-500 motion-reduce:transition-none"
          style={{ backgroundColor: tone.bg, color: tone.fg }}
        >
          <Picture
            key={shownImage}
            src={shownImage}
            alt={[product.name, color].filter(Boolean).join(', ')}
            className="reveal h-full w-full object-cover"
            fallback={
              <div className="grid h-full place-items-center opacity-40">
                <ImageOff size={56} strokeWidth={1.2} aria-hidden="true" />
              </div>
            }
          />
        </div>

        {product.images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto p-1">
            {product.images.map((image) => (
              <button
                key={image.image_url}
                type="button"
                aria-label={`Show picture${image.color ? `, ${image.color}` : ''}`}
                aria-pressed={image.image_url === shownImage}
                onClick={() => {
                  if (image.color && colors.includes(image.color)) chooseColor(image.color)
                  setPickedImage(image.image_url)
                }}
                className={`h-18 w-18 shrink-0 cursor-pointer overflow-hidden rounded-2xl ${
                  image.image_url === shownImage ? 'ring-2 ring-brand' : 'ring-1 ring-black/10'
                }`}
                style={{ backgroundColor: toneFor(image.color).bg }}
              >
                <Picture src={image.image_url} alt="" className="h-full w-full object-cover" fallback={null} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ '--i': 2 } as CSSProperties} className="reveal flex flex-col gap-8 lg:pt-4">
        <h1 className="text-4xl leading-[1.08] font-semibold tracking-[-0.03em] text-balance sm:text-5xl">{product.name}</h1>

        {product.description && <p className="max-w-[44ch] text-xl leading-snug text-muted">{product.description}</p>}

        {colors.length > 0 && (
          <section aria-labelledby="color-label" className="flex flex-col gap-3">
            <h2 id="color-label" className="text-[17px] font-semibold">
              Color <span className="font-normal text-muted">{color}</span>
            </h2>
            <div className="flex flex-wrap gap-3">
              {colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  aria-pressed={c === color}
                  onClick={() => chooseColor(c)}
                  style={{ backgroundColor: toneFor(c).bg }}
                  className={`h-9 w-9 cursor-pointer rounded-full ring-1 ring-black/15 transition-transform duration-200 hover:scale-110 active:scale-95 motion-reduce:transition-none ${
                    c === color ? 'ring-2 ring-brand ring-offset-2 ring-offset-canvas' : ''
                  }`}
                />
              ))}
            </div>
          </section>
        )}

        {needsSize && (
          <section
            ref={sizeRef}
            aria-labelledby="size-label"
            className={`-m-3 flex flex-col gap-3 rounded-2xl p-3 transition-colors ${sizeMissing ? 'bg-danger/8' : ''}`}
          >
            <h2 id="size-label" className="text-[17px] font-semibold">
              Size
              {sizeMissing && (
                <span role="alert" className="ml-2 text-[15px] font-normal text-danger">
                  Choose a size first
                </span>
              )}
            </h2>
            <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(72px,1fr))]">
              {sizes.map((s) => {
                const option = find(color, s)
                const available = option?.in_stock ?? false
                const selected = s === pickedSize
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!available}
                    aria-pressed={selected}
                    onClick={() => {
                      setError('')
                      setSizeMissing(false)
                      setPickedSize(s)
                    }}
                    // Unavailable sizes are greyed and say why. A strikethrough would cross out the letter itself
                    // (a struck "L" reads as a different character).
                    className={`flex h-14 cursor-pointer flex-col items-center justify-center rounded-xl border text-[17px] leading-tight font-medium disabled:cursor-not-allowed disabled:border-transparent disabled:bg-[#e8e8ed] disabled:text-muted ${
                      selected ? 'border-2 border-brand bg-white' : 'border-line bg-white hover:border-ink'
                    }`}
                  >
                    {s}
                    {!available && (
                      <span className="text-[11px] font-normal">{option ? 'Sold out' : 'Unavailable'}</span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>
        )}

        <section aria-labelledby="quantity-label" className="flex items-center justify-between gap-4">
          <h2 id="quantity-label" className="text-[17px] font-semibold">
            Quantity
          </h2>
          <Stepper value={quantity} label={product.name} disabled={soldOut} onChange={setQuantity} />
        </section>

        <div className="flex flex-col gap-1 border-t border-line pt-6">
          <span className="text-[32px] leading-tight font-semibold tracking-tight tabular-nums">{priceText}</span>
          <span aria-live="polite" className={`text-[17px] ${statusClass}`}>
            {status}
          </span>
          <button
            ref={buttonRef}
            type="button"
            onClick={addToCart}
            disabled={soldOut || adding || user === undefined}
            className="mt-4 flex h-13 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand text-[17px] font-medium text-white transition-transform duration-200 hover:bg-brand-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
          >
            {adding ? <Spinner size={20} /> : <ShoppingCart size={20} aria-hidden="true" />}
            {adding ? 'Adding…' : 'Add to cart'}
          </button>
          <p role="alert" className="min-h-6 pt-2 text-[15px] text-danger">
            {error}
          </p>
        </div>
      </div>

      {/* Drops down under the header's cart icon, where the item just landed. */}
      <div role="status" className="fixed top-14 right-4 z-40 w-[min(340px,calc(100vw-2rem))]">
        {toast && (
          <div className="reveal flex gap-3 rounded-2xl bg-white p-4 shadow-[0_12px_40px_rgba(0,0,0,0.16)]">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-white">
              <Check size={16} strokeWidth={3} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">Added to cart</p>
              <p className="truncate text-[13px] text-muted">{toast}</p>
              <Link to="/cart" className="mt-1 inline-block text-[15px] text-brand">
                View cart
              </Link>
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => setToast(null)} className="h-6 cursor-pointer text-muted">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// Route element for /product/:id. The key remounts the loader per product, so it always starts from 'loading'.
export default function ProductView({ user, onAdded }: Omit<DetailProps, 'product'>) {
  const { id = '' } = useParams()
  return <ProductLoader key={id} id={id} user={user} onAdded={onAdded} />
}

function ProductLoader({ id, user, onAdded }: { id: string } & Omit<DetailProps, 'product'>) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    api
      .getProduct(id)
      .then((product) => {
        if (!cancelled) setState({ status: 'ready', product })
      })
      .catch((err) => {
        if (!cancelled) setState({ status: 'error', notFound: err instanceof ApiError && err.status === 404, message: describeError(err) })
      })
    return () => {
      cancelled = true
    }
  }, [id])

  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 pb-20 sm:px-8">
      <Link to="/" className="inline-flex items-center gap-1 py-6 text-[17px] text-brand">
        <ChevronLeft size={20} aria-hidden="true" />
        All products
      </Link>

      {state.status === 'loading' && (
        <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-14" aria-busy="true">
          <div className="aspect-square animate-pulse rounded-[28px] bg-[#ebebed]" />
        </div>
      )}

      {state.status === 'error' && (
        <div className="flex flex-col items-start gap-3 rounded-[28px] bg-white p-8">
          <h1 className="text-2xl font-semibold tracking-tight">
            {state.notFound ? 'This product is not available' : 'Product did not load'}
          </h1>
          <p className="max-w-[48ch] text-[17px] leading-snug text-muted">
            {state.notFound ? 'It may have been removed or is no longer on sale.' : state.message}
          </p>
        </div>
      )}

      {state.status === 'ready' && <Detail product={state.product} user={user} onAdded={onAdded} />}
    </main>
  )
}
