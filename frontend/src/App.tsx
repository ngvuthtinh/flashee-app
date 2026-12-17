import { useCallback, useEffect, useState, type ReactElement } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router'
import { api, type User } from '@/lib/api'
import LoginPage from '@/features/auth/LoginPage'
import AccountPage from '@/features/auth/AccountPage'
import CartPage from '@/features/cart/CartPage'
import AdminLayout from '@/features/admin/AdminLayout'
import AdminOrderPage from '@/features/admin/OrderPage'
import AdminOrdersPage from '@/features/admin/OrdersPage'
import AdminOverviewPage from '@/features/admin/OverviewPage'
import AdminReportsPage from '@/features/admin/ReportsPage'
import AdminStockPage from '@/features/admin/StockPage'
import CheckoutPage from '@/features/checkout/CheckoutPage'
import OrderPage from '@/features/orders/OrderPage'
import OrdersPage from '@/features/orders/OrdersPage'
import ProductList from '@/features/catalog/ProductList'
import ProductView from '@/features/catalog/ProductView'
import StoreHeader from '@/components/layout/StoreHeader'
import { Loading } from '@/components/ui/Spinner'

type Session = { status: 'loading' } | { status: 'out' } | { status: 'in'; user: User }

// After a failed Google login the backend redirects to /login?error=<reason>.
// Read it once at module load (not inside a component, so StrictMode can't read it twice).
const GENERIC_OAUTH_ERROR = 'Google sign-in failed. Please try again.'

const OAUTH_ERRORS: Record<string, string> = {
  google_denied: 'Google sign-in was cancelled.',
  invalid_state: 'Google sign-in could not be verified. Please try again.',
  email_taken: 'This email is already registered with a password. Please sign in with your password.',
  email_not_verified: 'Your Google email is not verified.',
  account_banned: 'This account has been banned.',
  google_failed: GENERIC_OAUTH_ERROR,
}

function readOAuthError(): string | null {
  const code = new URLSearchParams(window.location.search).get('error')
  if (!code) return null
  // The error is shown on the sign-in screen, which lives at /account while logged out.
  window.history.replaceState(null, '', '/account')
  return OAUTH_ERRORS[code] ?? GENERIC_OAUTH_ERROR
}

const initialOAuthError = readOAuthError()

// Returning from "Connect Google" lands on /?linked=google (or ?link_error=...): move it to the account page,
// which reads and clears those query params itself. Runs before the router mounts, so the router starts there.
{
  const params = new URLSearchParams(window.location.search)
  if (params.has('linked') || params.has('link_error')) {
    window.history.replaceState(null, '', `/account${window.location.search}`)
  }
}

// Shared frame of the public storefront: header on top, the matched child route below.
function StoreLayout({ user, cartCount }: { user: User | null | undefined; cartCount: number }) {
  return (
    <div className="flex min-h-svh flex-col">
      <StoreHeader user={user} cartCount={cartCount} />
      <Outlet />
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' })
  const navigate = useNavigate()
  const { pathname, state } = useLocation()
  // Set by pages that sent a signed-out visitor to sign in, so they can be returned afterwards.
  const returnTo = (state as { from?: string } | null)?.from ?? '/'

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Restore the session on page load: the access token is memory-only, so ask /refresh for a new one
  // (it uses the httpOnly refresh cookie), then load the user.
  useEffect(() => {
    let cancelled = false
    api
      .refresh()
      .then(() => api.me())
      .then((result) => {
        if (!cancelled) setSession({ status: 'in', user: result.body.data.user })
      })
      .catch(() => {
        if (!cancelled) setSession({ status: 'out' })
      })
    return () => {
      cancelled = true
    }
  }, [])

  // The header badge: loaded once signed in, then refreshed after each add.
  const [cartCount, setCartCount] = useState(0)
  const refreshCartCount = useCallback(() => {
    api
      .getCart()
      .then((cart) => setCartCount(cart.items.length))
      .catch(() => {
        // The badge is a convenience; the cart page reports real errors.
      })
  }, [])

  const signedIn = session.status === 'in'
  useEffect(() => {
    if (signedIn) refreshCartCount()
  }, [signedIn, refreshCartCount])

  // The storefront is public: it renders right away, without waiting for the session check.
  const headerUser = session.status === 'loading' ? undefined : session.status === 'in' ? session.user : null

  let account
  if (session.status === 'loading') {
    account = <Loading className="min-h-svh" />
  } else if (session.status === 'out') {
    account = (
      <LoginPage
        initialError={initialOAuthError}
        onAuthenticated={(user) => {
          setSession({ status: 'in', user })
          navigate(returnTo)
        }}
      />
    )
  } else {
    account = (
      <AccountPage
        user={session.user}
        cartCount={cartCount}
        onUserChange={(user) => setSession({ status: 'in', user })}
        onLoggedOut={() => {
          setSession({ status: 'out' })
          navigate('/')
        }}
      />
    )
  }

  let cart
  if (session.status === 'loading') {
    cart = <Loading className="p-8" />
  } else if (session.status === 'out') {
    cart = <Navigate to="/account" replace state={{ from: '/cart' }} />
  } else {
    cart = <CartPage onCount={setCartCount} />
  }

  let checkout
  if (session.status === 'loading') {
    checkout = <Loading className="p-8" />
  } else if (session.status === 'out') {
    checkout = <Navigate to="/account" replace state={{ from: '/cart' }} />
  } else {
    checkout = <CheckoutPage onOrdered={refreshCartCount} />
  }

  // Order pages need a session; after signing in, come back to the same address.
  const orderRoute = (element: ReactElement) => {
    if (session.status === 'loading') return <Loading className="p-8" />
    if (session.status === 'out') return <Navigate to="/account" replace state={{ from: pathname }} />
    return element
  }

  // Admin screens: signed out goes to sign in, a customer goes home. The server checks the role again on every call.
  const adminRoute = (element: ReactElement) => {
    if (session.status === 'loading') return <Loading className="p-8" />
    if (session.status === 'out') return <Navigate to="/account" replace state={{ from: pathname }} />
    if (session.user.role !== 'ADMIN') return <Navigate to="/" replace />
    return element
  }

  return (
    <Routes>
      {/* A signed-out visitor shows no badge, even if a previous account had items. */}
      <Route element={<StoreLayout user={headerUser} cartCount={signedIn ? cartCount : 0} />}>
        <Route index element={<ProductList />} />
        <Route path="product/:id" element={<ProductView user={headerUser} onAdded={refreshCartCount} />} />
        <Route path="cart" element={cart} />
        <Route path="checkout" element={checkout} />
        <Route path="orders" element={orderRoute(<OrdersPage />)} />
        <Route path="orders/:id" element={orderRoute(<OrderPage />)} />
        <Route path="admin" element={adminRoute(<AdminLayout />)}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="orders/:id" element={<AdminOrderPage />} />
          <Route path="stock" element={<AdminStockPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
        </Route>
      </Route>
      <Route path="account" element={account} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
