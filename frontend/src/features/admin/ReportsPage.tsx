import { useEffect, useState, type FormEvent } from 'react'
import { api, describeError, type DailyRevenue, type ProductRevenue } from '@/lib/api'
import { formatPrice } from '@/lib/format'
import { Loading } from '@/components/ui/Spinner'

// Local calendar date as YYYY-MM-DD (toISOString would shift it to UTC).
function ymd(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function lastDays(days: number): { from: string; to: string } {
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - (days - 1))
  return { from: ymd(from), to: ymd(to) }
}

const dateInput = 'h-10 rounded-xl border border-line bg-white px-3 text-[15px] focus:border-brand'

function Report({ from, to }: { from: string; to: string }) {
  const [days, setDays] = useState<DailyRevenue[] | null>(null)
  const [products, setProducts] = useState<ProductRevenue[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([api.admin.dailyRevenue(from, to), api.admin.productRevenue(from, to, 10)])
      .then(([daily, top]) => {
        if (cancelled) return
        setDays(daily.days)
        setProducts(top.products)
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err))
      })
    return () => {
      cancelled = true
    }
  }, [from, to])

  if (error) {
    return (
      <p role="alert" className="text-[15px] text-danger">
        {error}
      </p>
    )
  }
  if (!days || !products) return <Loading className="py-16" />

  const revenue = days.reduce((sum, day) => sum + Number(day.revenue), 0)
  const orders = days.reduce((sum, day) => sum + day.orders, 0)
  const best = Math.max(1, ...days.map((day) => Number(day.revenue)))

  return (
    <div className="reveal grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
      <section className="rounded-[28px] bg-white p-6 sm:p-8">
        <p className="text-[15px] text-muted">Revenue</p>
        <p className="text-[40px] leading-tight font-semibold tracking-tight tabular-nums">{formatPrice(revenue)}</p>
        <p className="text-[15px] text-muted">{orders} paid {orders === 1 ? 'order' : 'orders'}</p>

        {days.length === 0 ? (
          <p className="mt-6 text-[17px] text-muted">No paid orders in this period.</p>
        ) : (
          <ul className="mt-6 flex flex-col gap-2">
            {days.map((day) => (
              <li key={day.day} className="grid grid-cols-[90px_1fr_auto] items-center gap-3 text-[14px]">
                <span className="text-muted tabular-nums">{day.day}</span>
                <span className="h-3 rounded-full bg-canvas" title={`${day.orders} orders`}>
                  <span className="block h-full rounded-full bg-brand" style={{ width: `${(Number(day.revenue) / best) * 100}%` }} />
                </span>
                <span className="text-right font-medium tabular-nums">{formatPrice(day.revenue)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[28px] bg-white p-6 sm:p-8">
        <h2 className="text-[19px] font-semibold tracking-tight">Top products</h2>
        {products.length === 0 ? (
          <p className="mt-3 text-[15px] text-muted">Nothing sold in this period.</p>
        ) : (
          <ol className="mt-3 divide-y divide-line/60">
            {products.map((product, index) => (
              <li key={product.product_id} className="flex items-center gap-3 py-3">
                <span className="w-5 text-[15px] text-muted tabular-nums">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{product.name}</p>
                  <p className="text-[13px] text-muted tabular-nums">{product.units_sold} sold</p>
                </div>
                <span className="text-[15px] font-medium tabular-nums">{formatPrice(product.revenue)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}

export default function AdminReportsPage() {
  const initial = lastDays(30)
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  // What is on screen: changes only when the admin applies the dates.
  const [applied, setApplied] = useState(initial)

  function apply(e: FormEvent) {
    e.preventDefault()
    if (from && to) setApplied({ from, to })
  }

  return (
    <section>
      <form onSubmit={apply} className="mb-5 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[13px] text-muted">
          From
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={dateInput} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-muted">
          To
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={dateInput} />
        </label>
        <button type="submit" className="h-10 cursor-pointer rounded-full bg-ink px-5 text-[15px] font-medium text-white">
          Apply
        </button>
        {[7, 30, 90].map((days) => (
          <button
            key={days}
            type="button"
            onClick={() => {
              const range = lastDays(days)
              setFrom(range.from)
              setTo(range.to)
              setApplied(range)
            }}
            className="h-10 cursor-pointer rounded-full bg-white px-4 text-[14px] font-medium text-muted hover:text-ink"
          >
            Last {days} days
          </button>
        ))}
      </form>
      <p className="mb-5 text-[13px] text-muted">Only paid orders count. A refunded or cancelled order is not revenue.</p>
      <Report key={`${applied.from}${applied.to}`} from={applied.from} to={applied.to} />
    </section>
  )
}
