import { useEffect, useState, type ReactNode } from 'react'
import { CreditCard } from 'lucide-react'
import { api, describeError, type Order, type Payment } from '@/lib/api'
import { formatPrice } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'

const POLL_MS = 3000

const isPayable = (order: Order) => order.status === 'PENDING' && order.payment_status === 'UNPAID'

interface PaymentPanelProps {
  order: Order
  onChange: (order: Order) => void
  secondary?: ReactNode // another action shown beside the pay button
}

// "Pay now" for an unpaid order. The result arrives at the server through the gateway's webhook,
// so after starting a payment we keep asking for the order until its state changes.
export default function PaymentPanel({ order, onChange, secondary }: PaymentPanelProps) {
  const [payment, setPayment] = useState<Payment | null>(null)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const payable = isPayable(order)
  const waiting = payment !== null && payable

  useEffect(() => {
    if (!waiting) return
    let cancelled = false
    let timer: number
    const poll = async () => {
      try {
        const fresh = await api.getOrder(order.id)
        if (cancelled) return
        if (!isPayable(fresh)) return onChange(fresh)
      } catch {
        // A missed check is harmless, the next one will try again.
      }
      if (!cancelled) timer = window.setTimeout(poll, POLL_MS)
    }
    timer = window.setTimeout(poll, POLL_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [waiting, order.id, onChange])

  async function pay() {
    setPaying(true)
    setError('')
    try {
      setPayment(await api.startPayment(order.id))
    } catch (err) {
      setError(describeError(err))
      // Most likely paid or cancelled in the meantime: show the current state.
      await api.getOrder(order.id).then(onChange, () => undefined)
    }
    setPaying(false)
  }

  // `secondary` stays at the same place in the tree when the order stops being payable, so it keeps its own state.
  return (
    <div className="flex w-full flex-col items-start gap-3 empty:hidden">
      {payable && payment && (
        <div role="status" className="w-full rounded-2xl bg-canvas px-5 py-4 text-[15px]">
          <p className="flex items-center gap-2 font-semibold">
            <Spinner size={16} />
            Waiting for payment of {formatPrice(payment.amount)}
          </p>
          <p className="mt-1 text-muted">This page updates when the gateway confirms it. Test gateway, no money moves.</p>
          <p className="mt-2 break-all text-muted">
            Reference <span className="select-all text-ink tabular-nums">{payment.id}</span>
          </p>
        </div>
      )}
      {payable && error && (
        <p role="alert" className="text-[15px] text-danger">
          {error}
        </p>
      )}
      <div className="flex w-full flex-wrap items-center gap-3 empty:hidden">
        {payable && (
          <button
            type="button"
            onClick={pay}
            disabled={paying}
            className={`flex cursor-pointer items-center gap-2 rounded-full border border-transparent px-6 py-3 text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
              payment ? 'bg-canvas' : 'bg-brand text-white hover:bg-brand-hover'
            }`}
          >
            {paying ? <Spinner /> : <CreditCard size={18} aria-hidden="true" />}
            {paying ? 'Starting payment…' : payment ? 'Retry payment' : 'Pay now'}
          </button>
        )}
        {secondary}
      </div>
    </div>
  )
}
