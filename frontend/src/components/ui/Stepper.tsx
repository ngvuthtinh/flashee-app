import { Minus, Plus } from 'lucide-react'

export const MAX_QUANTITY = 99 // same limit as the backend validation

interface StepperProps {
  value: number
  label: string // what is being counted, for screen readers
  disabled?: boolean
  onChange: (value: number) => void
  // Pressing minus at 1: if given, the button stays enabled and calls this (the cart asks to remove).
  onBelowMin?: () => void
}

const button =
  'grid h-9 w-9 cursor-pointer place-items-center rounded-full hover:bg-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent'

export default function Stepper({ value, label, disabled = false, onChange, onBelowMin }: StepperProps) {
  return (
    <div className="flex w-fit items-center rounded-full bg-canvas p-0.5 ring-1 ring-black/5">
      <button
        type="button"
        aria-label={`Decrease quantity of ${label}`}
        disabled={disabled || (value <= 1 && !onBelowMin)}
        onClick={() => (value <= 1 ? onBelowMin?.() : onChange(Math.min(value - 1, MAX_QUANTITY)))}
        className={button}
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <span className="min-w-8 text-center text-[15px] font-medium tabular-nums">{value}</span>
      <button
        type="button"
        aria-label={`Increase quantity of ${label}`}
        disabled={disabled || value >= MAX_QUANTITY}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
