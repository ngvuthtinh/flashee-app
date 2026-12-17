import { useLayoutEffect, useRef } from 'react'
import { Boxes, ChartColumn, ListChecks, Package, type LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router'

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/admin', label: 'To do', icon: ListChecks, end: true },
  { to: '/admin/orders', label: 'Orders', icon: Package },
  { to: '/admin/stock', label: 'Stock', icon: Boxes },
  { to: '/admin/reports', label: 'Reports', icon: ChartColumn },
]

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'

function useActiveIndex(): number {
  const { pathname } = useLocation()
  const index = NAV.findIndex((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)))
  return Math.max(0, index)
}

// The dark pill behind the current item glides to the new one: the edge it moves towards leaves first,
// the other edge catches up a moment later. Moved by hand (not through React state) so it can animate.
function Sidebar() {
  const active = useActiveIndex()
  const nav = useRef<HTMLElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const links = useRef<(HTMLAnchorElement | null)[]>([])
  const previous = useRef(active)

  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const link = links.current[active]
      if (!nav.current || !pill.current || !link) return
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const down = previous.current <= active
      pill.current.style.transition =
        animate && !reduced ? `top ${down ? 380 : 220}ms ${EASE}, bottom ${down ? 220 : 380}ms ${EASE}` : 'none'
      pill.current.style.top = `${link.offsetTop}px`
      pill.current.style.bottom = `${nav.current.clientHeight - link.offsetTop - link.offsetHeight}px`
    }
    place(previous.current !== active)
    previous.current = active
    const onResize = () => place(false)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [active])

  return (
    <nav
      ref={nav}
      aria-label="Admin"
      className="relative hidden flex-col gap-1 self-start rounded-[28px] bg-white p-2 lg:sticky lg:top-20 lg:flex"
    >
      <span ref={pill} aria-hidden="true" className="absolute inset-x-2 rounded-2xl bg-ink" />
      {NAV.map((item, index) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          ref={(el) => {
            links.current[index] = el
          }}
          className={`relative z-10 flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-medium transition-colors duration-300 ${
            index === active ? 'text-white' : 'text-muted hover:text-ink'
          }`}
        >
          <item.icon size={18} aria-hidden="true" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

// Small screens: the same links as a row of pills above the page.
function TopNav() {
  const active = useActiveIndex()
  return (
    <nav aria-label="Admin" className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 lg:hidden">
      {NAV.map((item, index) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium ${
            index === active ? 'bg-ink text-white' : 'bg-white text-muted'
          }`}
        >
          <item.icon size={16} aria-hidden="true" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

// Shared frame of the admin screens. Who may see it is decided in App.tsx, and again by the server.
export default function AdminLayout() {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 pt-8 pb-20 sm:px-8">
      <TopNav />
      <div className="grid items-start gap-8 lg:grid-cols-[210px_minmax(0,1fr)]">
        <Sidebar />
        <main className="min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
