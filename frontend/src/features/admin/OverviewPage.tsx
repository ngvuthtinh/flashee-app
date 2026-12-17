import { useState, type ReactNode } from 'react'
import { ArrowRight, CircleCheck, Truck } from 'lucide-react'
import { Link } from 'react-router'
import { api, describeError, type AdminOrder, type AdminVariant } from '@/lib/api'
import { LOW_STOCK, useLoad } from './lib'
import { PageHeader } from './ui'
import { formatPrice } from '@/lib/format'
import { Loading, Spinner } from '@/components/ui/Spinner'

const SCAN_PAGES = 4 // 4 pages of 50 variants

function Card({ title, to, link, children }: { title: string; to: string; link: string; children: ReactNode }) {
  return (
    <section className="rounded-[28px] bg-white p-6 sm:p-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[19px] font-semibold tracking-tight">{title}</h2>
        <Link to={to} className="flex items-center gap-1 text-[14px] text-brand">
          {link}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {children}
    </section>
  )
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2 text-[15px] text-muted">
    <CircleCheck size={18} className="text-brand" aria-hidden="true" />
    {children}
  </p>
)

function ToShip({ initial, hasMore }: { initial: AdminOrder[]; hasMore: boolean }) {
  const [orders, setOrders] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function ship(id: string) {
    setBusy(id)
    setError('')
    try {
      await api.admin.changeOrder(id, 'ship')
      setOrders((current) => current.filter((order) => order.id !== id))
    } catch (err) {
      setError(describeError(err))
    }
    setBusy(null)
  }

  return (
    <Card title="Orders to ship" to="/admin/orders" link="All orders">
      <p className="text-[40px] leading-none font-semibold tracking-tight tabular-nums">
        {orders.length}
        {hasMore && '+'}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-[15px] text-danger">
          {error}
        </p>
      )}
      {orders.length === 0 ? (
        <div className="mt-4">
          <Empty>Nothing to ship. All caught up.</Empty>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line/60">
          {orders.slice(0, 5).map((order) => (
            <li key={order.id} className="flex items-center gap-3 py-3">
              <Link to={`/admin/orders/${order.id}`} className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold tabular-nums">{order.order_code}</p>
                <p className="truncate text-[13px] text-muted">{order.customer_email}</p>
              </Link>
              <span className="text-[15px] font-medium tabular-nums">{formatPrice(order.total_amount)}</span>
              <button
                type="button"
                onClick={() => ship(order.id)}
                disabled={busy !== null}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-brand px-4 text-[14px] font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === order.id ? <Spinner size={15} /> : <Truck size={15} aria-hidden="true" />}
                Ship
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// There is no "count low stock" endpoint, so read the first pages of variants and count here.
async function scanStock(): Promise<{ low: AdminVariant[]; scanned: number; complete: boolean }> {
  const found: AdminVariant[] = []
  let cursor: string | null = null
  let scanned = 0
  for (let page = 0; page < SCAN_PAGES; page++) {
    const data = await api.admin.listVariants(cursor, 50)
    scanned += data.items.length
    found.push(...data.items.filter((variant) => variant.is_active && variant.stock_quantity <= LOW_STOCK))
    cursor = data.pagination.next_cursor
    if (!cursor) return { low: found, scanned, complete: true }
  }
  return { low: found, scanned, complete: false }
}

function LowStock() {
  const { data, error } = useLoad(scanStock)
  const lowest = data ? [...data.low].sort((a, b) => a.stock_quantity - b.stock_quantity) : []

  return (
    <Card title="Running low" to="/admin/stock?filter=low" link="Stock">
      {error && (
        <p role="alert" className="text-[15px] text-danger">
          {error}
        </p>
      )}
      {!data && !error && <Loading className="py-6" />}
      {data && (
        <>
          <p className="text-[40px] leading-none font-semibold tracking-tight tabular-nums">
            {data.low.length}
            <span className="ml-2 text-[15px] font-normal tracking-normal text-muted">
              {data.low.length === 1 ? 'variant' : 'variants'} with {LOW_STOCK} or fewer
            </span>
          </p>
          {lowest.length === 0 ? (
            <div className="mt-4">
              <Empty>Every variant has enough stock.</Empty>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line/60">
              {lowest.slice(0, 5).map((variant) => (
                <li key={variant.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{variant.product_name}</p>
                    <p className="text-[13px] text-muted">{[variant.color, variant.size].filter(Boolean).join(', ') || variant.sku}</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[13px] font-medium tabular-nums ${
                      variant.stock_quantity === 0 ? 'bg-danger/10 text-danger' : 'bg-canvas'
                    }`}
                  >
                    {variant.stock_quantity === 0 ? 'Out' : `${variant.stock_quantity} left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!data.complete && <p className="mt-3 text-[13px] text-muted">Checked the first {data.scanned} variants only.</p>}
        </>
      )}
    </Card>
  )
}

function lastDays(days: number): { from: string; to: string } {
  const pad = (n: number) => String(n).padStart(2, '0')
  const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - (days - 1))
  return { from: ymd(from), to: ymd(to) }
}

function Revenue() {
  const { data, error } = useLoad(() => {
    const { from, to } = lastDays(7)
    return api.admin.dailyRevenue(from, to)
  })
  const revenue = data?.days.reduce((sum, day) => sum + Number(day.revenue), 0) ?? 0
  const orders = data?.days.reduce((sum, day) => sum + day.orders, 0) ?? 0

  return (
    <Card title="Last 7 days" to="/admin/reports" link="Reports">
      {error && (
        <p role="alert" className="text-[15px] text-danger">
          {error}
        </p>
      )}
      {!data && !error && <Loading className="py-6" />}
      {data && (
        <>
          <p className="text-[40px] leading-none font-semibold tracking-tight tabular-nums">{formatPrice(revenue)}</p>
          <p className="mt-2 text-[15px] text-muted">
            {orders} paid {orders === 1 ? 'order' : 'orders'}
          </p>
        </>
      )}
    </Card>
  )
}

export default function AdminOverviewPage() {
  const shipments = useLoad(() => api.admin.listOrders({ status: 'PAID', fulfillment_status: 'UNFULFILLED' }, null, 50))

  return (
    <section>
      <PageHeader title="To do" />
      <div className="reveal grid items-start gap-5 xl:grid-cols-2">
        <div className="xl:col-span-2">
          {shipments.error && (
            <p role="alert" className="text-[15px] text-danger">
              {shipments.error}
            </p>
          )}
          {!shipments.data && !shipments.error && (
            <div className="rounded-[28px] bg-white p-8">
              <Loading className="py-6" />
            </div>
          )}
          {shipments.data && <ToShip initial={shipments.data.items} hasMore={shipments.data.pagination.has_more} />}
        </div>
        <LowStock />
        <Revenue />
      </div>
    </section>
  )
}
