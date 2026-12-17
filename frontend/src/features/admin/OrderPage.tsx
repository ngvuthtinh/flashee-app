import { useEffect, useState } from 'react'
import { ChevronLeft, Truck, PackageCheck } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { api, describeError, type AdminOrderDetail, type Order } from '@/lib/api'
import { formatPrice, toneFor } from '@/lib/format'
import HoldButton from '@/components/ui/HoldButton'
import { formatDate, orderStatus } from '@/features/orders/orderStatus'
import Picture from '@/components/ui/Picture'
import { Loading, Spinner } from '@/components/ui/Spinner'

const card = 'rounded-[28px] bg-white p-6 sm:p-8'
const primary =
  'flex h-11 cursor-pointer items-center gap-2 rounded-full bg-brand px-5 text-[15px] font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50'

type Action = 'ship' | 'deliver' | 'cancel' | 'refund'

function Customer({ userId, email, bannedAt }: { userId: string; email: string; bannedAt: string | null }) {
  const [banned, setBanned] = useState(bannedAt !== null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function change(ban: boolean) {
    setBusy(true)
    setError('')
    try {
      if (ban) await api.admin.banUser(userId)
      else await api.admin.unbanUser(userId)
      setBanned(ban)
    } catch (err) {
      setError(describeError(err))
    }
    setBusy(false)
  }

  return (
    <section className={card}>
      <h2 className="text-[19px] font-semibold tracking-tight">Customer</h2>
      <p className="mt-2 text-[17px] break-words">{email}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {banned ? (
          <>
            <span className="rounded-full bg-danger/10 px-3 py-1 text-[13px] font-medium text-danger">Banned</span>
            <button
              type="button"
              onClick={() => change(false)}
              disabled={busy}
              className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-canvas px-5 text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy && <Spinner size={16} />}
              Unban
            </button>
          </>
        ) : (
          <HoldButton label="Ban customer" busy={busy} onConfirm={() => change(true)}>
            Hold to ban customer
          </HoldButton>
        )}
      </div>
      <p className="mt-3 text-[13px] text-muted">
        Banning signs them out on every device and blocks sign-in. Orders already placed are not touched.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-[15px] text-danger">
          {error}
        </p>
      )}
    </section>
  )
}

function Detail({ id }: { id: string }) {
  const [order, setOrder] = useState<AdminOrderDetail | null>(null)
  const [busy, setBusy] = useState<Action | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.admin
      .getOrder(id)
      .then((result) => {
        if (!cancelled) setOrder(result)
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err))
      })
    return () => {
      cancelled = true
    }
  }, [id])

  async function run(action: Action) {
    setBusy(action)
    setError('')
    try {
      const fresh: Order =
        action === 'refund' ? await api.admin.refundOrder(id) : await api.admin.changeOrder(id, action)
      setOrder((current) => current && { ...current, ...fresh })
    } catch (err) {
      setError(describeError(err))
      // The order moved on (paid, shipped...) while this page was open: show where it is now.
      await api.admin.getOrder(id).then(setOrder, () => undefined)
    }
    setBusy(null)
  }

  if (!order) {
    return error ? (
      <p role="alert" className="text-[15px] text-danger">
        {error}
      </p>
    ) : (
      <Loading className="py-16" />
    )
  }

  const status = orderStatus(order)
  const fulfilment = order.fulfillment_status ?? 'UNFULFILLED'
  const canShip = order.status === 'PAID' && fulfilment === 'UNFULFILLED'
  const canDeliver = fulfilment === 'SHIPPED'
  const canCancel = order.status === 'PENDING' && order.payment_status === 'UNPAID'
  // A paid order that has not shipped is cancelled and refunded in one go; a cancelled one that was paid still owes money.
  const canRefund =
    (order.status === 'PAID' && fulfilment === 'UNFULFILLED') ||
    (order.status === 'CANCELLED' && order.payment_status === 'PAID')
  const refundLabel = order.status === 'PAID' ? 'Cancel and refund' : 'Refund'

  return (
    <div className="reveal grid items-start gap-5 lg:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-5">
        <section className={card}>
          <ul className="divide-y divide-line/60">
            {order.items.map((item, index) => (
              <li key={index} className="flex items-center gap-4 py-4 first:pt-0">
                <div
                  aria-hidden="true"
                  className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/10"
                  style={{ backgroundColor: toneFor(item.color).bg }}
                >
                  <Picture src={item.image_url} alt="" className="h-full w-full object-cover" fallback={null} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] leading-tight font-semibold">{item.product_name}</p>
                  <p className="text-[15px] text-muted tabular-nums">
                    {[item.color, item.size].filter(Boolean).join(', ')} · {formatPrice(item.unit_price)} × {item.quantity}
                  </p>
                </div>
                <span className="text-[17px] font-medium tabular-nums">{formatPrice(item.subtotal)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-baseline justify-between gap-4 border-t border-dashed border-line pt-5">
            <span className="text-[17px] font-semibold">Total</span>
            <span className="text-[28px] font-semibold tracking-tight tabular-nums">{formatPrice(order.total_amount)}</span>
          </div>
        </section>

        <section className={card}>
          <h2 className="text-[19px] font-semibold tracking-tight">Ship to</h2>
          <p className="mt-2 text-[17px] break-words">{order.shipping_address}</p>
        </section>

        <Customer userId={order.user_id} email={order.customer_email} bannedAt={order.customer_banned_at} />
      </div>

      <aside className={`${card} flex flex-col items-start gap-4`}>
        <div>
          <h2 className="text-[24px] font-semibold tracking-tight tabular-nums">{order.order_code}</h2>
          <p className="text-[15px] text-muted">{formatDate(order.created_at)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-[13px] font-medium ${status.className}`}>{status.label}</span>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
          <dt className="text-muted">Order</dt>
          <dd>{order.status}</dd>
          <dt className="text-muted">Payment</dt>
          <dd>{order.payment_status}</dd>
          <dt className="text-muted">Delivery</dt>
          <dd>{fulfilment}</dd>
        </dl>

        {error && (
          <p role="alert" className="text-[15px] text-danger">
            {error}
          </p>
        )}

        <div className="flex w-full flex-col items-stretch gap-3 border-t border-line/60 pt-4 empty:hidden">
          {canShip && (
            <button type="button" onClick={() => run('ship')} disabled={busy !== null} className={primary}>
              {busy === 'ship' ? <Spinner size={18} /> : <Truck size={18} aria-hidden="true" />}
              Mark as shipped
            </button>
          )}
          {canDeliver && (
            <button type="button" onClick={() => run('deliver')} disabled={busy !== null} className={primary}>
              {busy === 'deliver' ? <Spinner size={18} /> : <PackageCheck size={18} aria-hidden="true" />}
              Mark as delivered
            </button>
          )}
          {canCancel && (
            <HoldButton label="Cancel order" busy={busy === 'cancel'} onConfirm={() => run('cancel')}>
              Hold to cancel
            </HoldButton>
          )}
          {canRefund && (
            <HoldButton label={refundLabel} busy={busy === 'refund'} onConfirm={() => run('refund')}>
              Hold to {refundLabel.toLowerCase()}
            </HoldButton>
          )}
          {(canShip || canRefund) && (
            <p className="text-[13px] text-muted">
              {canShip ? 'Once shipped, the order can no longer be cancelled or refunded.' : 'Money goes back through the gateway.'}
            </p>
          )}
        </div>
        {!canShip && !canDeliver && !canCancel && !canRefund && <p className="text-[15px] text-muted">Nothing left to do for this order.</p>}
      </aside>
    </div>
  )
}

export default function AdminOrderPage() {
  const { id = '' } = useParams()
  return (
    <section>
      <Link to="/admin/orders" className="mb-5 inline-flex items-center gap-1 text-[17px] text-brand">
        <ChevronLeft size={20} aria-hidden="true" />
        All orders
      </Link>
      <Detail key={id} id={id} />
    </section>
  )
}
