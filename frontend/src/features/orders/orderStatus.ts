import type { Order } from '@/lib/api'

// One label for the pair (status, payment_status).
export function orderStatus(order: Order): { label: string; className: string } {
  if (order.status === 'PAID') {
    if (order.fulfillment_status === 'DELIVERED') return { label: 'Delivered', className: 'bg-brand/10 text-brand' }
    if (order.fulfillment_status === 'SHIPPED') return { label: 'Shipped', className: 'bg-brand/10 text-brand' }
    return { label: 'Paid', className: 'bg-brand/10 text-brand' }
  }
  if (order.status === 'PENDING') return { label: 'Awaiting payment', className: 'bg-ink text-white' }
  // Cancelled: money that arrived anyway is still owed back to the customer.
  if (order.payment_status === 'PAID') return { label: 'Cancelled, refund pending', className: 'bg-danger/10 text-danger' }
  if (order.payment_status === 'REFUNDED') return { label: 'Cancelled, refunded', className: 'bg-canvas text-muted' }
  return { label: 'Cancelled', className: 'bg-canvas text-muted' }
}

export function formatDate(value: string): string {
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}
