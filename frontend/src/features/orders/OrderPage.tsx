import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { api, describeError, type Order, type OrderDetail } from '@/lib/api'
import { formatPrice, toneFor } from '@/lib/format'
import { formatDate, orderStatus } from './orderStatus'
import PaymentPanel from './PaymentPanel'
import Picture from '@/components/ui/Picture'
import { Loading, Spinner } from '@/components/ui/Spinner'

const card = 'rounded-[28px] bg-white p-6 sm:p-8'

// A quiet button next to "Pay now"; the red action only appears in the dialog that asks once more.
function CancelOrder({ order, onChange }: { order: Order; onChange: (order: Order) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [cancelling, setCancelling] = useState(false)
  const [error, setError] = useState('')
  const cancellable = order.status === 'PENDING' && order.payment_status === 'UNPAID'

  async function cancel() {
    setCancelling(true)
    setError('')
    try {
      onChange(await api.cancelOrder(order.id))
    } catch (err) {
      setError(describeError(err))
      // Most likely paid or already cancelled in the meantime: show the current state.
      await api.getOrder(order.id).then(onChange, () => undefined)
    }
    setCancelling(false)
  }

  const alert = error && (
    <p role="alert" className="w-full text-[15px] text-danger">
      {error}
    </p>
  )

  // No longer cancellable: the dialog is gone, so a refusal from the server is explained on the page.
  if (!cancellable) return alert

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError('')
          dialog.current?.showModal()
        }}
        className="cursor-pointer rounded-full border border-line px-6 py-3 text-[15px] font-medium hover:bg-canvas"
      >
        Cancel order
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        // Escape must not hide a request that is still running.
        onCancel={(e) => cancelling && e.preventDefault()}
        className="m-auto w-[min(400px,calc(100%-40px))] rounded-[28px] bg-white p-7 text-ink backdrop:bg-black/40"
      >
        <h2 id="cancel-title" className="text-[21px] font-semibold tracking-tight">
          Cancel this order?
        </h2>
        <p className="mt-2 text-[15px] text-muted">
          Order {order.order_code} of {formatPrice(order.total_amount)} will be cancelled. This cannot be undone.
        </p>
        {alert && <div className="mt-3">{alert}</div>}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            disabled={cancelling}
            className="h-11 cursor-pointer rounded-full bg-canvas px-5 text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            Keep order
          </button>
          <button
            type="button"
            onClick={cancel}
            disabled={cancelling}
            className="flex h-11 cursor-pointer items-center gap-2 rounded-full bg-danger px-5 text-[15px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelling && <Spinner size={15} />}
            Cancel order
          </button>
        </div>
      </dialog>
    </>
  )
}

function Detail({ id }: { id: string }) {
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api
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

  // The items never change, only the state fields do.
  const update = useCallback((fresh: Order) => setOrder((current) => current && { ...current, ...fresh }), [])

  if (error) {
    return (
      <p role="alert" className="text-[15px] text-danger">
        {error}
      </p>
    )
  }
  if (!order) return <Loading className="py-16" />

  const status = orderStatus(order)
  return (
    <div className="reveal flex flex-col gap-5">
      <section className={`${card} flex flex-col items-start gap-4`}>
        <div>
          <h1 className="text-[32px] font-semibold tracking-tight tabular-nums">{order.order_code}</h1>
          <p className="text-[15px] text-muted">{formatDate(order.created_at)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-[13px] font-medium ${status.className}`}>{status.label}</span>
        <div className="text-[17px]">
          <p className="text-muted">Ship to</p>
          <p className="break-words">{order.shipping_address}</p>
        </div>
        <PaymentPanel order={order} onChange={update} secondary={<CancelOrder order={order} onChange={update} />} />
      </section>

      <section aria-label="Items" className={card}>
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
    </div>
  )
}

export default function OrderPage() {
  const { id = '' } = useParams()
  return (
    <main className="mx-auto w-full max-w-[760px] px-5 pb-20 sm:px-8">
      <Link to="/orders" className="inline-flex items-center gap-1 py-6 text-[17px] text-brand">
        <ChevronLeft size={20} aria-hidden="true" />
        Your orders
      </Link>
      <Detail key={id} id={id} />
    </main>
  )
}
