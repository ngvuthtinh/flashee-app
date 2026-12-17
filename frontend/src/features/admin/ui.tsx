import type { ReactNode } from 'react'

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-[32px] leading-tight font-semibold tracking-tight">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  )
}

interface FilterTabsProps {
  label: string
  tabs: { key: string; label: string }[]
  value: string
  onChange: (key: string) => void
}

// Views of the same list ("To ship", "Shipped"...): one is always selected.
export function FilterTabs({ label, tabs, value, onChange }: FilterTabsProps) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === value}
          onClick={() => onChange(tab.key)}
          className={`h-9 cursor-pointer rounded-full px-4 text-[14px] font-medium ${
            tab.key === value ? 'bg-ink text-white' : 'bg-white text-muted hover:text-ink'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

