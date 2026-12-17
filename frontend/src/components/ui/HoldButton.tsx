import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Spinner } from './Spinner'

const HOLD_MS = 900

interface HoldButtonProps {
  label: string // spoken name of the action, for screen readers
  children: ReactNode
  onConfirm: () => void
  busy?: boolean
}

// A destructive action that needs the button held down: the fill grows while you hold,
// and drains back if you let go early. Space or Enter work too.
export default function HoldButton({ label, children, onConfirm, busy = false }: HoldButtonProps) {
  const [holding, setHolding] = useState(false)
  const timer = useRef(0)

  useEffect(() => {
    const pending = timer
    return () => window.clearTimeout(pending.current)
  }, [])

  function start() {
    if (busy || holding) return
    setHolding(true)
    timer.current = window.setTimeout(() => {
      setHolding(false)
      onConfirm()
    }, HOLD_MS)
  }

  function stop() {
    window.clearTimeout(timer.current)
    setHolding(false)
  }

  const filled = holding || busy
  return (
    <button
      type="button"
      aria-label={`${label}, hold to confirm`}
      disabled={busy}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          start()
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') stop()
      }}
      className="relative flex h-11 cursor-pointer touch-none items-center justify-center overflow-hidden rounded-full border border-danger/40 px-5 text-[15px] font-medium text-danger select-none disabled:cursor-not-allowed"
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 origin-left bg-danger/15"
        style={{
          transform: filled ? 'scaleX(1)' : 'scaleX(0)',
          transition: `transform ${holding ? HOLD_MS : 250}ms ${holding ? 'linear' : 'ease-out'}`,
        }}
      />
      <span className="relative flex items-center gap-2">
        {busy && <Spinner size={15} />}
        {busy ? 'Working…' : holding ? 'Keep holding…' : children}
      </span>
    </button>
  )
}
