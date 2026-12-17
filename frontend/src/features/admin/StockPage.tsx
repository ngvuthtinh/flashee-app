import { useEffect, useState, type FormEvent } from 'react'
import { ChevronDown, Plus, Search, X } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { api, ApiError, describeError, type AdminProduct, type AdminVariant } from '@/lib/api'
import { LOW_STOCK } from './lib'
import { FilterTabs, PageHeader } from './ui'
import Drawer from '@/components/ui/Drawer'
import { Loading, Spinner } from '@/components/ui/Spinner'
import Switch from '@/components/ui/Switch'

const PAGE_SIZE = 50
const input = 'h-10 w-full rounded-xl border border-line bg-white px-3 text-[15px] placeholder:text-muted focus:border-brand'
const primaryButton =
  'flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand px-5 text-[15px] font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'low', label: `Low stock (${LOW_STOCK} or fewer)` },
  { key: 'hidden', label: 'Hidden' },
]

const variantName = (variant: AdminVariant) => [variant.color, variant.size].filter(Boolean).join(', ') || 'Single variant'

function ReceiveForm({ variant, onUpdated }: { variant: AdminVariant; onUpdated: (variant: AdminVariant) => void }) {
  const [quantity, setQuantity] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  // One reference per receipt. If the answer gets lost and the admin presses the button again, the same
  // reference makes the server skip the second addition; a new one is made only after a receipt went through.
  const [reference, setReference] = useState(() => `rcv-${crypto.randomUUID()}`)

  async function receive(e: FormEvent) {
    e.preventDefault()
    const amount = Number(quantity)
    if (!Number.isInteger(amount) || amount < 1 || amount > 10000) {
      setNote({ ok: false, text: 'Enter a whole number from 1 to 10000.' })
      return
    }
    setBusy(true)
    setNote(null)
    try {
      const result = await api.admin.receiveStock(variant.id, amount, reference)
      onUpdated(result.variant)
      setNote({
        ok: true,
        text: result.applied ? `Added ${amount}. Stock is now ${result.variant.stock_quantity}.` : 'This receipt was already recorded.',
      })
      setReference(`rcv-${crypto.randomUUID()}`)
      setQuantity('')
    } catch (err) {
      setNote({ ok: false, text: describeError(err) })
    }
    setBusy(false)
  }

  return (
    <form onSubmit={receive} noValidate>
      <p className="text-[15px] text-muted">
        In stock now <span className="ml-1 text-[19px] font-semibold text-ink tabular-nums">{variant.stock_quantity}</span>
      </p>
      <label htmlFor="receive-quantity" className="mt-4 block text-[15px] font-medium">
        Units received
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        {[10, 50, 100].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setQuantity(String(preset))}
            className="h-9 cursor-pointer rounded-full bg-canvas px-4 text-[14px] font-medium"
          >
            +{preset}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-3">
        <input
          id="receive-quantity"
          inputMode="numeric"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder="Number of units"
          className={input}
        />
        <button type="submit" disabled={busy} className={`${primaryButton} shrink-0`}>
          {busy && <Spinner size={16} />}
          Add to stock
        </button>
      </div>
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={`mt-3 text-[15px] ${note.ok ? 'text-muted' : 'text-danger'}`}>
          {note.text}
        </p>
      )}
    </form>
  )
}

function ProductForm({ productId, onSaved }: { productId: string; onSaved: () => void }) {
  const [product, setProduct] = useState<AdminProduct | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [visible, setVisible] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.admin
      .getProduct(productId)
      .then((loaded) => {
        if (cancelled) return
        setProduct(loaded)
        setName(loaded.name)
        setDescription(loaded.description ?? '')
        setVisible(loaded.is_active)
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err))
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('The product needs a name.')
      return
    }
    setBusy(true)
    setError('')
    try {
      // An empty description is left out, which clears it on the server.
      await api.admin.updateProduct(productId, {
        name: name.trim(),
        ...(description.trim() && { description: description.trim() }),
        is_active: visible,
      })
      onSaved()
    } catch (err) {
      setError(describeError(err))
      setBusy(false)
    }
  }

  if (!product) {
    return error ? (
      <p role="alert" className="text-[15px] text-danger">
        {error}
      </p>
    ) : (
      <Loading className="py-6" />
    )
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="product-name" className="text-[15px] font-medium">
          Name
        </label>
        <input id="product-name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={`${input} mt-2`} />
      </div>
      <div>
        <label htmlFor="product-description" className="text-[15px] font-medium">
          Description
        </label>
        <textarea
          id="product-description"
          rows={4}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-2 block w-full resize-y rounded-xl border border-line bg-white px-3 py-2.5 text-[15px] focus:border-brand"
        />
      </div>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[15px] font-medium">Visible in the store</p>
          <p className="text-[13px] text-muted">Off hides every variant of this product. Past orders keep it.</p>
        </div>
        <Switch checked={visible} onChange={setVisible} label="Visible in the store" />
      </div>
      {error && (
        <p role="alert" className="text-[15px] text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={`${primaryButton} self-start`}>
        {busy && <Spinner size={16} />}
        Save product
      </button>
    </form>
  )
}

interface ManageDrawerProps {
  variant: AdminVariant
  onClose: () => void
  onUpdated: (variant: AdminVariant) => void
  onProductSaved: () => void
}

function ManageDrawer({ variant, onClose, onUpdated, onProductSaved }: ManageDrawerProps) {
  return (
    <Drawer title={variant.product_name} onClose={onClose}>
      <p className="-mt-4 mb-6 text-[15px] text-muted">
        {variantName(variant)} · <span className="font-mono text-[13px]">{variant.sku}</span>
      </p>
      <section>
        <h3 className="mb-3 text-[19px] font-semibold tracking-tight">Receive stock</h3>
        <ReceiveForm variant={variant} onUpdated={onUpdated} />
      </section>
      <section className="mt-8 border-t border-line/60 pt-6">
        <h3 className="mb-4 text-[19px] font-semibold tracking-tight">Product</h3>
        <ProductForm productId={variant.product_id} onSaved={onProductSaved} />
      </section>
    </Drawer>
  )
}

interface VariantDraft {
  sku: string
  price: string
  stock: string
  color: string
  size: string
}

const emptyVariant = (): VariantDraft => ({ sku: '', price: '', stock: '0', color: '', size: '' })

function NewProductDrawer({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string) => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [variants, setVariants] = useState<VariantDraft[]>([emptyVariant()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const change = (index: number, field: keyof VariantDraft, value: string) =>
    setVariants((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const rows = variants.map((row) => ({
      sku: row.sku.trim(),
      price: Number(row.price),
      stock_quantity: Number(row.stock),
      ...(row.color.trim() && { color: row.color.trim() }),
      ...(row.size.trim() && { size: row.size.trim() }),
    }))
    const incomplete = rows.some((row) => !row.sku || row.price === 0 || Number.isNaN(row.price) || Number.isNaN(row.stock_quantity))
    if (!name.trim() || incomplete) {
      setError('A product needs a name, and every variant a SKU, a price and a stock number.')
      return
    }
    setBusy(true)
    try {
      const product = await api.admin.createProduct({
        name: name.trim(),
        ...(description.trim() && { description: description.trim() }),
        variants: rows,
      })
      onCreated(product.name)
    } catch (err) {
      const details = err instanceof ApiError ? Object.entries(err.fieldErrors).map(([field, text]) => `${field} ${text}`) : []
      setError([describeError(err), ...details].join(': '))
      setBusy(false)
    }
  }

  return (
    <Drawer title="New product" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <input aria-label="Product name" placeholder="Name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={input} />
        <textarea
          aria-label="Description"
          placeholder="Description (optional)"
          rows={3}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="block w-full resize-y rounded-xl border border-line bg-white px-3 py-2.5 text-[15px] placeholder:text-muted focus:border-brand"
        />
        <h3 className="mt-2 text-[17px] font-semibold tracking-tight">Variants</h3>
        <ul className="flex flex-col gap-3">
          {variants.map((row, index) => (
            <li key={index} className="grid grid-cols-2 gap-2 rounded-2xl bg-canvas p-3">
              <input aria-label="SKU" placeholder="SKU" value={row.sku} onChange={(e) => change(index, 'sku', e.target.value)} className={input} />
              <input aria-label="Price" placeholder="Price (VND)" inputMode="numeric" value={row.price} onChange={(e) => change(index, 'price', e.target.value)} className={input} />
              <input aria-label="Color" placeholder="Color" value={row.color} onChange={(e) => change(index, 'color', e.target.value)} className={input} />
              <input aria-label="Size" placeholder="Size" value={row.size} onChange={(e) => change(index, 'size', e.target.value)} className={input} />
              <input aria-label="Initial stock" placeholder="Initial stock" inputMode="numeric" value={row.stock} onChange={(e) => change(index, 'stock', e.target.value)} className={input} />
              <button
                type="button"
                disabled={variants.length === 1}
                onClick={() => setVariants((rows) => rows.filter((_, i) => i !== index))}
                className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-[14px] text-muted hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X size={15} aria-hidden="true" />
                Remove
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setVariants((rows) => [...rows, emptyVariant()])}
          disabled={variants.length >= 50}
          className="flex h-10 cursor-pointer items-center gap-1.5 self-start rounded-full bg-canvas px-4 text-[14px] font-medium disabled:opacity-50"
        >
          <Plus size={16} aria-hidden="true" />
          Add variant
        </button>
        {error && (
          <p role="alert" className="text-[15px] text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${primaryButton} self-start`}>
          {busy && <Spinner size={16} />}
          Create product
        </button>
      </form>
    </Drawer>
  )
}

interface VariantsProps {
  filter: string
  search: string
  onManage: (variant: AdminVariant) => void
  // Rows changed in the drawer (a receipt), by id. They replace what the list loaded.
  changed: Record<string, AdminVariant>
}

function Variants({ filter, search, onManage, changed }: VariantsProps) {
  const [variants, setVariants] = useState<AdminVariant[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.admin
      .listVariants(null, PAGE_SIZE)
      .then((data) => {
        if (cancelled) return
        setVariants(data.items)
        setCursor(data.pagination.next_cursor)
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function loadMore() {
    setLoadingMore(true)
    setError('')
    try {
      const data = await api.admin.listVariants(cursor, PAGE_SIZE)
      setVariants((current) => [...(current ?? []), ...data.items])
      setCursor(data.pagination.next_cursor)
    } catch (err) {
      setError(describeError(err))
    }
    setLoadingMore(false)
  }

  if (error && !variants) {
    return (
      <p role="alert" className="text-[15px] text-danger">
        {error}
      </p>
    )
  }
  if (!variants) return <Loading className="py-16" />

  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = variants.map((variant) => changed[variant.id] ?? variant).filter((variant) => {
    if (filter === 'low' && !(variant.is_active && variant.stock_quantity <= LOW_STOCK)) return false
    if (filter === 'hidden' && variant.is_active) return false
    const text = `${variant.product_name} ${variant.color ?? ''} ${variant.size ?? ''} ${variant.sku}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })

  return (
    <>
      {error && (
        <p role="alert" className="mb-3 text-[15px] text-danger">
          {error}
        </p>
      )}
      {shown.length === 0 ? (
        <p className="rounded-[28px] bg-white px-8 py-12 text-center text-[17px] text-muted">
          {filter === 'low' ? 'No variant is running low.' : 'No variant matches.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[28px] bg-white">
          <table className="w-full min-w-160 text-left text-[15px]">
            <thead className="text-[13px] text-muted">
              <tr>
                <th className="py-4 pr-3 pl-5 font-medium">Product</th>
                <th className="px-3 py-4 font-medium">SKU</th>
                <th className="px-3 py-4 text-right font-medium">Stock</th>
                <th className="w-28 py-4 pr-5 pl-3" />
              </tr>
            </thead>
            <tbody>
              {shown.map((variant) => (
                <tr key={variant.id} className="border-t border-line/60 hover:bg-[#fbfbfd]">
                  <td className="max-w-72 py-3 pr-3 pl-5">
                    <p className="truncate font-semibold">{variant.product_name}</p>
                    <p className="text-[13px] text-muted">
                      {variantName(variant)}
                      {!variant.is_active && <span className="ml-2 rounded-full bg-canvas px-2 py-0.5 text-[12px]">Hidden</span>}
                    </p>
                  </td>
                  <td className="px-3 py-3 font-mono text-[13px] text-muted">{variant.sku}</td>
                  <td className="px-3 py-3 text-right">
                    <span
                      className={`rounded-full px-3 py-1 text-[14px] font-medium tabular-nums ${
                        variant.stock_quantity === 0 ? 'bg-danger/10 text-danger' : variant.stock_quantity <= LOW_STOCK ? 'bg-ink text-white' : ''
                      }`}
                    >
                      {variant.stock_quantity === 0 ? 'Out' : variant.stock_quantity}
                    </span>
                  </td>
                  <td className="py-3 pr-5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onManage(variant)}
                      className="h-9 cursor-pointer rounded-full bg-canvas px-4 text-[14px] font-medium hover:bg-[#ededf0]"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cursor && (
        <>
          <p className="mt-4 text-center text-[13px] text-muted">
            {filter !== 'all' || words.length > 0 ? `Filters only look at the ${variants.length} variants loaded so far.` : ''}
          </p>
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="mx-auto mt-2 flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-6 text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loadingMore ? <Spinner /> : <ChevronDown size={18} aria-hidden="true" />}
            Show more
          </button>
        </>
      )}
    </>
  )
}

export default function AdminStockPage() {
  const [params, setParams] = useSearchParams()
  const filter = TABS.find((tab) => tab.key === params.get('filter'))?.key ?? 'all'
  const [search, setSearch] = useState('')
  const [managing, setManaging] = useState<AdminVariant | null>(null)
  const [changed, setChanged] = useState<Record<string, AdminVariant>>({})
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState('')
  // Bumped after the product list changes in a way a single row cannot show, so the table loads again.
  const [version, setVersion] = useState(0)

  return (
    <section>
      <PageHeader title="Stock">
        <button type="button" onClick={() => setCreating(true)} className={primaryButton}>
          <Plus size={17} aria-hidden="true" />
          New product
        </button>
      </PageHeader>
      {notice && (
        <p role="status" className="mb-4 text-[15px] text-muted">
          {notice}
        </p>
      )}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <FilterTabs
          label="Stock view"
          tabs={TABS}
          value={filter}
          onChange={(key) => setParams(key === 'all' ? {} : { filter: key }, { replace: true })}
        />
        <div className="relative ml-auto w-full sm:w-64">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search stock"
            placeholder="Search product or SKU"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${input} pl-9`}
          />
        </div>
      </div>
      <Variants key={version} filter={filter} search={search} onManage={setManaging} changed={changed} />

      {managing && (
        <ManageDrawer
          variant={managing}
          onClose={() => setManaging(null)}
          onUpdated={(fresh) => {
            setManaging(fresh)
            setChanged((current) => ({ ...current, [fresh.id]: fresh }))
          }}
          onProductSaved={() => {
            setManaging(null)
            setNotice('Product saved.')
            setChanged({})
            setVersion((value) => value + 1)
          }}
        />
      )}
      {creating && (
        <NewProductDrawer
          onClose={() => setCreating(false)}
          onCreated={(name) => {
            setCreating(false)
            setNotice(`Created ${name}.`)
            setChanged({})
            setVersion((value) => value + 1)
          }}
        />
      )}
    </section>
  )
}
