import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Link2,
  LogOut,
  Mail,
  Package,
  Phone,
  RefreshCw,
  RotateCw,
  ShoppingBag,
  ShoppingCart,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { api, ApiError, describeError, type ApiResult, type User } from '@/lib/api'
import StoreHeader from '@/components/layout/StoreHeader'
import { Spinner } from '@/components/ui/Spinner'

interface AccountPageProps {
  user: User
  cartCount: number
  onUserChange: (user: User) => void
  onLoggedOut: () => void
}

interface Notice {
  ok: boolean
  text: string
}

const GENERIC_LINK_ERROR = 'Could not link Google. Please try again.'

// Reason codes sent by the backend in ?link_error=<code>
const LINK_ERRORS: Record<string, string> = {
  google_denied: 'Google linking was cancelled.',
  invalid_state: 'Google linking could not be verified. Please try again.',
  google_taken: 'That Google account is already linked to another user.',
  google_already_linked: 'Your account is already linked to a different Google account.',
  google_failed: GENERIC_LINK_ERROR,
}

const panel = 'rounded-[28px] bg-white'
const actionRow =
  'flex min-h-16 w-full cursor-pointer items-center gap-4 px-6 text-left text-[17px] first:rounded-t-[28px] last:rounded-b-[28px] hover:bg-[#fbfbfd] disabled:cursor-not-allowed disabled:opacity-50'
const devButton =
  'flex h-10 cursor-pointer items-center gap-2 rounded-full bg-canvas px-4 text-[15px] font-medium hover:bg-[#ededf0] disabled:cursor-not-allowed disabled:opacity-60'

function RowContent({ icon: Icon, label, note }: { icon: LucideIcon; label: string; note?: ReactNode }) {
  return (
    <>
      <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
      <span className="flex-1">{label}</span>
      {note && <span className="text-[15px] text-muted">{note}</span>}
      <ChevronRight size={18} className="text-muted" aria-hidden="true" />
    </>
  )
}

function Fact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string | null }) {
  return (
    <div className="flex items-center gap-4 py-4">
      <Icon size={20} strokeWidth={1.8} className="text-muted" aria-hidden="true" />
      <dt className="w-16 text-[15px] text-muted">{label}</dt>
      <dd className={`min-w-0 flex-1 text-[17px] break-words ${value ? '' : 'text-muted'}`}>{value ?? 'Not added'}</dd>
    </div>
  )
}

function memberSince(createdAt: string | undefined): string | null {
  const date = new Date(createdAt ?? '')
  if (Number.isNaN(date.getTime())) return null
  return `Member since ${date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`
}

export default function AccountPage({ user, cartCount, onUserChange, onLoggedOut }: AccountPageProps) {
  const [pending, setPending] = useState<'google' | 'logout' | 'api' | null>(null)
  const busy = pending !== null
  const [confirmingLogout, setConfirmingLogout] = useState(false)
  const [last, setLast] = useState<{ status: number; body: unknown } | null>(null)
  // The OAuth callback redirects back here with ?linked=google or ?link_error=<reason>.
  const [notice, setNotice] = useState<Notice | null>(() => {
    const params = new URLSearchParams(window.location.search)
    const error = params.get('link_error')
    if (error) return { ok: false, text: LINK_ERRORS[error] ?? GENERIC_LINK_ERROR }
    if (params.get('linked') === 'google') return { ok: true, text: 'Google account linked.' }
    return null
  })

  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function connectGoogle() {
    setPending('google')
    setNotice(null)
    try {
      await api.startGoogleLink() // leaves the page on success
    } catch (err) {
      setNotice({ ok: false, text: describeError(err) })
      setPending(null)
    }
  }

  async function logout() {
    setPending('logout')
    try {
      await api.logout()
    } catch {
      // The local session is cleared either way; nothing more the user can do about a failed revoke.
    }
    onLoggedOut()
  }

  // Developer tools: run one API call and show whatever the server answered.
  async function run(call: () => Promise<ApiResult<unknown>>) {
    setPending('api')
    try {
      const result = await call()
      setLast({ status: result.status, body: result.body })
      return result
    } catch (err) {
      if (err instanceof ApiError) setLast({ status: err.status, body: err.body })
      else setLast({ status: 0, body: { message: describeError(err) } })
    } finally {
      setPending(null)
    }
  }

  async function reloadAccount() {
    const result = await run(() => api.me())
    const fresh = (result?.body.data as { user?: User } | undefined)?.user
    if (fresh) onUserChange(fresh)
  }

  const since = memberSince(user.created_at)

  return (
    <div className="flex min-h-svh flex-col">
      <StoreHeader user={user} cartCount={cartCount} />

      <main className="mx-auto w-full max-w-[1120px] px-5 pb-20 sm:px-8">
        <h1 className="reveal pt-14 pb-10 text-5xl leading-[1.05] font-semibold tracking-[-0.035em] sm:pt-20 sm:text-[72px]">
          Your account.
        </h1>

        {notice && (
          <div role={notice.ok ? 'status' : 'alert'} className={`${panel} mb-5 flex items-center gap-3 px-6 py-4`}>
            {notice.ok ? (
              <CircleCheck size={20} className="text-brand" aria-hidden="true" />
            ) : (
              <CircleAlert size={20} className="text-danger" aria-hidden="true" />
            )}
            <p className="flex-1 text-[15px]">{notice.text}</p>
            <button type="button" aria-label="Dismiss" onClick={() => setNotice(null)} className="cursor-pointer text-muted">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        <div style={{ '--i': 1 } as CSSProperties} className="reveal grid items-start gap-5 lg:grid-cols-2">
          <section aria-label="Profile" className={`${panel} p-7 sm:p-8`}>
            <div className="flex items-center gap-5">
              <div
                aria-hidden="true"
                className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-ink text-[32px] font-semibold text-canvas"
              >
                {user.user_name.trim().charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h2 className="text-[28px] leading-tight font-semibold tracking-tight break-words">{user.user_name}</h2>
                {since && <p className="mt-1 text-[15px] text-muted">{since}</p>}
                {user.role === 'ADMIN' && (
                  <span className="mt-2 inline-block rounded-full bg-canvas px-3 py-1 text-[13px] font-medium">Admin</span>
                )}
              </div>
            </div>
            <dl className="mt-6 divide-y divide-line/60 border-t border-line/60">
              <Fact icon={Mail} label="Email" value={user.email_address} />
              <Fact icon={Phone} label="Phone" value={user.phone_number} />
            </dl>
          </section>

          <div className="flex flex-col gap-5">
            <nav aria-label="Shopping" className={`${panel} divide-y divide-line/60`}>
              <Link to="/cart" className={actionRow}>
                <RowContent
                  icon={ShoppingCart}
                  label="Your cart"
                  note={cartCount > 0 ? `${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Empty'}
                />
              </Link>
              <Link to="/orders" className={actionRow}>
                <RowContent icon={Package} label="Your orders" />
              </Link>
              <Link to="/" className={actionRow}>
                <RowContent icon={ShoppingBag} label="Continue shopping" />
              </Link>
            </nav>

            <div className={`${panel} divide-y divide-line/60`}>
              <button type="button" onClick={connectGoogle} disabled={busy} className={actionRow}>
                <RowContent icon={Link2} label="Connect Google" note={pending === 'google' ? <Spinner /> : 'Sign in faster'} />
              </button>
              {confirmingLogout ? (
                <div role="alertdialog" aria-label="Log out?" className="flex min-h-16 flex-wrap items-center gap-3 px-6 py-3">
                  <span className="mr-auto text-[17px] font-medium">Log out of flashee?</span>
                  <button
                    type="button"
                    onClick={() => setConfirmingLogout(false)}
                    className="h-9 cursor-pointer rounded-full bg-canvas px-4 text-[15px] font-medium"
                  >
                    Stay
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={logout}
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-danger px-4 text-[15px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {pending === 'logout' && <Spinner size={15} />}
                    Log out
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmingLogout(true)} className={`${actionRow} text-danger`}>
                  <RowContent icon={LogOut} label="Log out" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Session test tools from the learning side of the project, closed by default. */}
        <details className={`${panel} group mt-5`}>
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between px-6 text-[17px] text-muted [&::-webkit-details-marker]:hidden">
            Developer tools
            <ChevronDown size={18} className="transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="flex flex-col gap-4 px-6 pb-6">
            <p className="text-[15px] text-muted">
              Access token lasts about 15 minutes. The refresh token lives in an httpOnly cookie.
            </p>
            {pending === 'api' && (
              <span role="status" aria-label="Waiting for the server" className="text-muted">
                <Spinner />
              </span>
            )}
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={reloadAccount} disabled={busy} className={devButton}>
                <RotateCw size={16} aria-hidden="true" />
                GET /api/auth/me
              </button>
              <button type="button" onClick={() => run(() => api.refresh())} disabled={busy} className={devButton}>
                <RefreshCw size={16} aria-hidden="true" />
                POST /api/auth/refresh
              </button>
            </div>
            <pre className="m-0 overflow-x-auto rounded-2xl bg-ink p-5 font-mono text-[13px] leading-relaxed text-canvas">
              {last
                ? `${last.status === 0 ? 'Network error' : `HTTP ${last.status}`}\n${JSON.stringify(last.body, null, 2)}`
                : 'Press a button to see the response.'}
            </pre>
          </div>
        </details>
      </main>
    </div>
  )
}
