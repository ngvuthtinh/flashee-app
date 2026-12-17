import { LayoutDashboard, ShoppingCart, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import type { User } from '@/lib/api'

interface StoreHeaderProps {
  // undefined while the session is still being restored
  user: User | null | undefined
  cartCount: number // number of different items in the cart
}

export default function StoreHeader({ user, cartCount }: StoreHeaderProps) {
  return (
    <header className="sticky top-0 z-10 border-b border-line/60 bg-canvas">
      <div className="mx-auto flex h-12 w-full max-w-[1120px] items-center justify-between px-5 sm:px-8">
        <Link to="/" className="text-[19px] font-semibold tracking-tight">
          flashee
        </Link>
        {user !== undefined && (
          <nav className="flex items-center gap-6">
            {user?.role === 'ADMIN' && (
              <Link to="/admin" className="flex items-center gap-1.5 text-sm text-muted hover:text-ink">
                <LayoutDashboard size={18} aria-hidden="true" />
                Admin
              </Link>
            )}
            <Link to="/cart" aria-label={cartCount > 0 ? `Cart, ${cartCount} items` : 'Cart'} className="p-1">
              {/* data-cart-target is where flyToCart lands */}
              <span data-cart-target className="relative block">
                <ShoppingCart size={22} strokeWidth={1.8} aria-hidden="true" />
                {cartCount > 0 && (
                  <span className="absolute -top-2 -right-2.5 h-[18px] min-w-[18px] rounded-full bg-brand px-1 text-center text-[11px] leading-[18px] font-semibold text-white tabular-nums">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </span>
            </Link>
            <Link to="/account" className="flex items-center gap-1.5 text-sm text-muted hover:text-ink">
              <UserRound size={18} aria-hidden="true" />
              {user ? 'Account' : 'Sign in'}
            </Link>
          </nav>
        )}
      </div>
    </header>
  )
}
