import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Truck } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { api, describeError, type AdminOrder } from '@/lib/api'
import { FilterTabs, PageHeader } from './ui'
import { formatPrice } from '@/lib/format'
import { formatDate, orderStatus } from '@/features/orders/orderStatus'
import { Loading, Spinner } from '@/components/ui/Spinner'

const PAGE_SIZE = 20

interface Filter {
  key: string
  label: string
  query: { status?: string; fulfillment_status?: string }
}

// The first one is what the page opens on: the orders waiting for the admin to act.
const FILTERS: Filter[] = [
  { key: 'to-ship', label: 'To ship', query: { status: 'PAID', fulfillment_status: 'UNFULFILLED' } },
  { key: 'pending', label: 'Awaiting payment', query: { status: 'PENDING' } },
  { key: 'shipped', label: 'Shipped', query: { status: 'PAID', fulfillment_status: 'SHIPPED' } },
  { key: 'delivered', label: 'Delivered', query: { status: 'PAID', fulfillment_status: 'DELIVERED' } },
  { key: 'cancelled', label: 'Cancelled', query: { status: 'CANCELLED' } },
  { key: 'all', label: 'All', query: {} },
]

const canShip = (order: AdminOrder) => order.status === 'PAID' && (order.fulfillment_status ?? 'UNFULFILLED') === 'UNFULFILLED'

// Does the order still belong in the view after it changed?
function matches(query: Filter['query'], order: AdminOrder): boolean {
  if (query.status && order.status !== query.status) return false
  if (query.fulfillment_status && (order.fulfillment_status ?? 'UNFULFILLED') !== query.fulfillment_status) return false
  return true
}

const checkbox = 'h-5 w-5 cursor-pointer accent-brand'

function Table({ filter }: { filter: Filter }) {
  const navigate = useNavigate()
  const query = filter.query
  const [orders, setOrders] = useState<AdminOrder[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [shipping, setShipping] = useState<ReadonlySet<string>>(new Set())
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.admin
      .listOrders(query, null, PAGE_SIZE)
      .then((data) => {
        if (cancelled) return
        setOrders(data.items)
        setCursor(data.pagination.next_cursor)
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err))
      })
    return () => {
      cancelled = true
    }
    // The page remounts this table (key) whenever the view changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function loadMore() {
    setLoadingMore(true)
    setError('')
    try {
      const data = await api.admin.listOrders(query, cursor, PAGE_SIZE)
      setOrders((current) => [...(current ?? []), ...data.items])
      setCursor(data.pagination.next_cursor)
    } catch (err) {
      setError(describeError(err))
    }
    setLoadingMore(false)
  }

  // Ships one order and returns whether it worked. The row is updated, or dropped if it left this view.
  async function ship(id: string): Promise<boolean> {
    setShipping((current) => new Set(current).add(id))
    try {
      const fresh = await api.admin.changeOrder(id, 'ship')
      setOrders((current) =>
        (current ?? []).map((row) => (row.id === id ? { ...row, ...fresh } : row)).filter((row) => matches(query, row)),
      )
      setSelected((current) => {
        const next = new Set(current)
        next.delete(id)
        return next
      })
      return true
    } catch (err) {
      setError(describeError(err))
      return false
    } finally {
      setShipping((current) => {
        const next = new Set(current)
        next.delete(id)
        return next
      })
    }
  }

  async function shipSelected() {
    const ids = (orders ?? []).filter((order) => selected.has(order.id) && canShip(order)).map((order) => order.id)
    setError('')
    let failed = 0
    // One after the other, so a problem shows up on the first order instead of fifty times.
    for (const [index, id] of ids.entries()) {
      setBulk({ done: index, total: ids.length })
      if (!(await ship(id))) failed++
    }
    setBulk(null)
    if (failed > 0) setError(`${failed} of ${ids.length} orders could not be shipped. They are still selected.`)
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  if (error && !orders) {
    return (
      <p role="alert" className="text-[15px] text-danger">
        {error}
      </p>
    )
  }
  if (!orders) return <Loading className="py-16" />

  const allSelected = orders.length > 0 && orders.every((order) => selected.has(order.id))
  const shippable = orders.filter((order) => selected.has(order.id) && canShip(order)).length

  return (
    <>
      {selected.size > 0 && (
        <div role="region" aria-label="Selected orders" className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl bg-ink px-5 py-3 text-white">
          <span className="mr-auto text-[15px] font-medium">{selected.size} selected</span>
          <button
            type="button"
            onClick={shipSelected}
            disabled={bulk !== null || shippable === 0}
            className="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-[14px] font-medium text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {bulk ? <Spinner size={15} /> : <Truck size={16} aria-hidden="true" />}
            {bulk ? `Shipping ${bulk.done + 1} of ${bulk.total}…` : `Mark ${shippable} as shipped`}
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            disabled={bulk !== null}
            className="h-9 cursor-pointer rounded-full px-3 text-[14px] text-white/80 hover:text-white disabled:opacity-50"
          >
            Clear
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mb-3 text-[15px] text-danger">
          {error}
        </p>
      )}

      {orders.length === 0 ? (
        <p className="rounded-[28px] bg-white px-8 py-12 text-center text-[17px] text-muted">
          {filter.key === 'to-ship' ? 'Nothing to ship. All caught up.' : 'No orders here.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[28px] bg-white">
          <table className="w-full min-w-[760px] text-left text-[15px]">
            <thead className="text-[13px] text-muted">
              <tr>
                <th className="w-12 py-4 pr-0 pl-5">
                  <input
                    type="checkbox"
                    aria-label="Select all orders"
                    className={checkbox}
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(orders.map((order) => order.id)))}
                  />
                </th>
                <th className="px-3 py-4 font-medium">Order</th>
                <th className="px-3 py-4 font-medium">Customer</th>
                <th className="px-3 py-4 font-medium">Date</th>
                <th className="px-3 py-4 font-medium">Status</th>
                <th className="px-3 py-4 text-right font-medium">Total</th>
                <th className="w-32 py-4 pr-5 pl-3" />
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const status = orderStatus(order)
                return (
                  <tr
                    key={order.id}
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('button, input, a')) navigate(`/admin/orders/${order.id}`)
                    }}
                    className={`cursor-pointer border-t border-line/60 hover:bg-[#fbfbfd] ${selected.has(order.id) ? 'bg-brand/5' : ''}`}
                  >
                    <td className="py-3 pr-0 pl-5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${order.order_code}`}
                        className={checkbox}
                        checked={selected.has(order.id)}
                        onChange={() => toggle(order.id)}
                      />
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums">{order.order_code}</td>
                    <td className="max-w-56 truncate px-3 py-3 text-muted">
                      {order.customer_email}
                      {order.customer_banned_at && <span className="ml-2 rounded-full bg-danger/10 px-2 py-0.5 text-[12px] text-danger">Banned</span>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-muted">{formatDate(order.created_at)}</td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-3 py-1 text-[13px] font-medium whitespace-nowrap ${status.className}`}>{status.label}</span>
                    </td>
                    <td className="px-3 py-3 text-right font-medium whitespace-nowrap tabular-nums">{formatPrice(order.total_amount)}</td>
                    <td className="py-3 pr-5 pl-3 text-right">
                      {canShip(order) ? (
                        <button
                          type="button"
                          onClick={() => ship(order.id)}
                          disabled={shipping.has(order.id)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-brand px-4 text-[14px] font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {shipping.has(order.id) ? <Spinner size={15} /> : <Truck size={15} aria-hidden="true" />}
                          Ship
                        </button>
                      ) : (
                        <ChevronRight size={18} className="ml-auto text-muted" aria-hidden="true" />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {cursor && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
          className="mx-auto mt-6 flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-6 text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loadingMore ? <Spinner /> : <ChevronDown size={18} aria-hidden="true" />}
          Show more
        </button>
      )}
    </>
  )
}

export default function AdminOrdersPage() {
  const [params, setParams] = useSearchParams()
  const current = FILTERS.find((filter) => filter.key === params.get('filter')) ?? FILTERS[0]!

  return (
    <section>
      <PageHeader title="Orders" />
      <div className="mb-5">
        <FilterTabs
          label="Order view"
          tabs={FILTERS}
          value={current.key}
          onChange={(key) => setParams(key === FILTERS[0]!.key ? {} : { filter: key }, { replace: true })}
        />
      </div>
      <Table key={current.key} filter={current} />
    </section>
  )
}
