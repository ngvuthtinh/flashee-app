import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

// A side sheet for forms that belong to one row of a list. Mount it to open it; it calls onClose
// when closed by the X, by Escape or by a click on the dimmed page.
export default function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="drawer-title"
      onClose={onClose}
      // The inner div fills the whole sheet, so a click that lands on the dialog itself is a click on the backdrop.
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close()
      }}
      className="sheet fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(520px,100%)] max-w-none overflow-y-auto rounded-l-[28px] bg-white p-0 text-ink backdrop:bg-black/30"
    >
      <div className="min-h-full px-7 py-7">
        <div className="flex items-center justify-between gap-4">
          <h2 id="drawer-title" className="text-[24px] font-semibold tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-muted hover:bg-canvas"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </dialog>
  )
}
