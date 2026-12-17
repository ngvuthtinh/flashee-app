import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Package } from 'lucide-react'
import { Link } from 'react-router'
import { api, describeError, type Order } from '@/lib/api'
import { formatPrice } from '@/lib/format'
import { formatDate, orderStatus } from './orderStatus'
import { Loading, Spinner } from '@/components/ui/Spinner'

const PAGE_SIZE = 10

function Row({ order }: { order: Order }) {
  const status = orderStatus(order)
  return (
    <li>
      <Link to={`/orders/${order.id}`} className="flex items-center gap-4 rounded-[28px] bg-white p-6 hover:bg-[#fbfbfd]">
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold tabular-nums">{order.order_code}</p>
          <p className="text-[15px] text-muted">{formatDate(order.created_at)}</p>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-[13px] font-medium ${status.className}`}>
            {status.label}
          </span>
        </div>
        <span className="text-[17px] font-medium tabular-nums">{formatPrice(order.total_amount)}</span>
        <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </li>
  )
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api
      .listOrders(null, PAGE_SIZE)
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
  }, [])

  async function loadMore() {
    setLoadingMore(true)
    setError('')
    try {
      const data = await api.listOrders(cursor, PAGE_SIZE)
      setOrders((current) => [...(current ?? []), ...data.items])
      setCursor(data.pagination.next_cursor)
    } catch (err) {
      setError(describeError(err))
    }
    setLoadingMore(false)
  }

  return (
    <main className="mx-auto w-full max-w-[760px] px-5 pb-20 sm:px-8">
      <h1 className="reveal pt-14 pb-8 text-5xl leading-[1.05] font-semibold tracking-[-0.035em] sm:text-[56px]">
        Your orders.
      </h1>

      {error && (
        <p role="alert" className="mb-5 text-[15px] text-danger">
          {error}
        </p>
      )}
      {!orders && !error && <Loading className="py-16" />}

      {orders?.length === 0 && (
        <section className="reveal flex flex-col items-start gap-4 rounded-[28px] bg-white p-8">
          <Package size={36} strokeWidth={1.6} className="text-muted" aria-hidden="true" />
          <p className="text-[19px] font-semibold">No orders yet.</p>
          <Link to="/" className="rounded-full bg-brand px-6 py-3 text-[15px] font-medium text-white hover:bg-brand-hover">
            Start shopping
          </Link>
        </section>
      )}

      {orders && orders.length > 0 && (
        <ul className="reveal flex flex-col gap-3">
          {orders.map((order) => (
            <Row key={order.id} order={order} />
          ))}
        </ul>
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
    </main>
  )
}
