import { LoaderCircle } from 'lucide-react'

export function Spinner({ size = 18 }: { size?: number }) {
  return <LoaderCircle size={size} className="shrink-0 animate-spin" aria-hidden="true" />
}

// A whole page or section that is still waiting for the server.
export function Loading({ className = '' }: { className?: string }) {
  return (
    <p role="status" className={`flex items-center justify-center gap-2.5 text-[17px] text-muted ${className}`}>
      <Spinner size={22} />
      Loading…
    </p>
  )
}
