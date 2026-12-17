# flashee-app

## What this project is

A single-brand e-commerce storefront with flash-sale mechanics — think a brand's own official store (e.g. "Adidas.com"), not a multi-vendor marketplace like Shopee/Amazon. One catalog, one seller, real-time stock tracking, and a checkout path that has to survive many people buying the same limited-stock item at once.

## Why this project exists

This is a **learning-by-building project**. The primary goal is not "ship a store" — it's to become a backend engineer by building one, for real, concept by concept. Optimize explanations and suggestions for genuine understanding, not for the fastest working code.

Concretely this means:
- Prefer explaining the *why* behind a suggestion over just handing over a diff, especially for anything non-obvious.
- It's fine — expected — to move slowly through fundamentals before touching advanced topics. Don't skip ahead to "impressive" solutions if the basics underneath haven't been covered yet.
- When a concept is genuinely hard, break it down rather than compressing it. Prefer a good explanation with a small example over a link-dump of terms.
- Frontend (React/Vite) is a secondary concern — functional but not where learning time should go. Don't over-invest effort or explanation depth there; the backend is the point.

## Learning roadmap (backend engineering fundamentals)

Staged roughly foundation → the hard concurrency core → scaling it for real flash-sale traffic → production maturity. Order is a guide, not a hard gate — follow what the current feature naturally demands, but don't jump to Stage 3 concepts before Stage 2 ones have landed.

**Stage 1 — Foundations (API & data basics)**
- ✅ Auth fundamentals: password hashing (bcrypt), JWT issuing/verifying, role-based middleware
- ✅ DB migrations: why they exist, versioning/tracking tables, how tools like `node-pg-migrate` implement "what's already applied"
- ⬜ RESTful API design & resource modeling (formalize what routes/controllers already do ad hoc)
- ⬜ Input validation & centralized error handling (there's already an `errorHandler` middleware — deepen it: validation layer, consistent error shapes)
- ✅ Pagination (offset vs. keyset/cursor-based, and why offset breaks down at scale) — `GET /api/product` uses keyset; offset vs. keyset compared with `EXPLAIN ANALYZE` on 300k rows
- ⬜ Indexing & query performance (`EXPLAIN ANALYZE`, N+1 queries) — started during the pagination work; index review still open (Task 7)

**Stage 2 — Data integrity & concurrency (the core of "flash sale")**
- ⬜ Transactions & ACID (Atomicity, Consistency, Isolation, Durability — grounded in real Postgres behavior, not just definitions) — checkout already relies on atomicity/rollback; isolation still open
- ⬜ Optimistic vs. pessimistic concurrency control (the umbrella concept — locking mechanisms below are one way to implement pessimistic control) — compared atomic conditional update vs. `FOR UPDATE`; version-column optimistic control not tried yet
- ✅ Locking mechanisms (row locks, `SELECT ... FOR UPDATE`, advisory locks)
- ✅ Race conditions & deadlocks (how they actually manifest in this app's flash-sale checkout, how to reproduce and fix them) — oversell and deadlock reproduced by script, then fixed
- ⬜ Isolation levels (READ COMMITTED vs. REPEATABLE READ vs. SERIALIZABLE, and what Postgres actually defaults to)

**Stage 3 — Making the checkout survive real traffic**
- ✅ Idempotency (retried requests — network blips, double-clicks — must not double-charge or double-decrement stock) — `Idempotency-Key` on checkout; repeated payment webhooks are deduplicated by gateway transaction code
- ⬜ Rate limiting & throttling (protect login and the flash-sale checkout endpoint from bots/hammering)
- ⬜ Caching (e.g. Redis) for hot reads (product/stock lookups) without hammering the DB every request — Redis is already running and used as a cache-aside layer for auth sessions (`session:<sid>`); product/stock caching is still open
- ⬜ Message queues / async processing (decouple "order accepted" from slower downstream work like payment confirmation, notifications)

**Stage 4 — Production maturity**
- ⬜ Testing strategy (unit vs. integration tests — especially ones that can actually catch race conditions, since those are the bugs most likely to hide until production)
- ⬜ Observability (structured logging, metrics; there's already a bare `/health` route — grow it into real health/readiness checks)
- ✅ Auth hardening — one refresh token per session, stored in the `sessions` row (hash + previous hash; threshold-based rotation so F5 doesn't rotate it, and reusing the previous token revokes the session), logout, and immediate access-token revocation via server-side sessions (`sessions` table = source of truth, Redis cache-aside, `sid` claim in the JWT; revoking a session kills its access and refresh tokens). Banning is done: `users.banned_at` plus admin `POST /api/admin/users/:id/(un)ban` (revokes every session, refused at login / refresh / Google login; `findActiveById` joins `banned_at` so a session created in the login-vs-ban race cannot be used). `/logout-all` stays for the caller's own sessions
- ⬜ Cookie-based sessions — the current design is session-in-JWT (JWT carries `sid`, header-based); the user wants to eventually move to cookie-based sessions and compare with JWT-in-session

(This list grows as the project surfaces new needs — it isn't fixed.)

When implementing a feature that touches one of these concepts, treat it as a teaching moment first, implementation second — explain the concept against this project's actual schema/code, not in the abstract.

## Stack

- **Backend**: Node.js + Express + TypeScript + PostgreSQL (`pg`, raw SQL — no ORM). Layered as Route → Controller → Service → Repository.
- **Migrations**: `node-pg-migrate`, run via `npm run db:migrate` (backend). Migration files live in `backend/src/database/migrations/`. `dir` in `migrate.ts` is resolved via `__dirname`, not cwd.
- **Frontend**: React 19 + Vite + TypeScript, `react-router` (history URLs), Tailwind. Source is grouped by feature (`features/auth|cart|catalog|checkout|orders|admin`, shared `components/`, `lib/`). Storefront pages: product list, product detail, cart, checkout, order history and detail, account; admin area: overview, orders (ship, deliver, cancel, ban), stock, reports. Still secondary — minimal learning investment expected here.
- **Catalog & cart**: public `/api/product` (list, detail; never exposes `sku` or exact stock), authenticated `/api/cart` (ownership enforced in SQL via `req.user.userId`). Product images are per color (`product_images.color`), currently SVG placeholders in `frontend/public/images/products/`.
- **Checkout**: `POST /api/orders` creates an order from selected cart items in one transaction. Stock is taken with a conditional `UPDATE ... WHERE stock_quantity >= $q`; **any code that locks several variants must do it in `product_variant_id` order** (deadlock otherwise). `npm run test:oversell` / `test:deadlock` check both. Retries are handled by an optional `Idempotency-Key` header (`UNIQUE (user_id, idempotency_key)`, `npm run test:double`). Isolation levels postponed.
- **Payment (mock gateway)**: `POST /api/orders/:id/payments`, then the gateway calls `POST /api/webhooks/payment` (HMAC over the raw body, so the route is mounted **before** `express.json()`). `payments` holds current state, `payment_transactions` is an append-only log. State changes are `UPDATE ... WHERE <old state>`; a payment arriving after cancellation leaves `CANCELLED`/`PAID` (refund owed until an admin refunds it). `npm run job:expire-orders` cancels unpaid orders and restocks (advisory lock 727002, no schedule yet). `npm run gateway` plays the gateway. 
- **Orders after checkout**: `GET /api/orders(/:id)`, customer `POST /:id/cancel` (unpaid only), admin `POST /:id/refund` (first `restrictTo('ADMIN')` route; three re-runnable phases, gateway called outside any transaction). Returning stock goes through `service/restock.ts`. Next: admin roles and staff accounts (Task 6f, 6g), then variant and image management (6h).
- **Admin**: `/api/admin` applies `protect` + `restrictTo('ADMIN')` to the whole router. Restocking is additive and recorded in `stock_receipts`; the UNIQUE `reference` makes a repeated request a no-op. Products are created together with their variants and are deactivated, never deleted; `GET /api/admin/products/:id` also returns hidden ones with their `description`, because `PUT` replaces it. Orders have a separate `fulfillment_status` (`UNFULFILLED` → `SHIPPED` → `DELIVERED`, one way) next to `status` and `payment_status`; every move is `UPDATE ... WHERE <old state>`, and a shipped order can no longer be cancelled or refunded (`cancelIfPaid` checks it, and the CHECK `orders_fulfillment_state_check` backs it up). Revenue reports (`/api/admin/reports/revenue/daily|products`) count orders with `status = PAID`, dated by `orders.paid_at` (written by `markPaid`) in `BUSINESS_TIME_ZONE` or a `tz` query value that Postgres validates against `pg_timezone_names` (Node `Intl` lacks `UTC` and `Asia/Ho_Chi_Minh`); partial index `orders_paid_at_idx` was chosen from `EXPLAIN ANALYZE` on 300k orders. Admin order and variant lists carry the ids the UI needs (`user_id`, `customer_banned_at`, `product_id`).
- **Time**: every timestamp column is `timestamptz`; new ones must be too.
- **Local DB**: PostgreSQL 18 runs in Docker via `backend/docker-compose.yml` (volume `postgres-data`, host port `${DB_PORT}` = `5433`; `POSTGRES_USER/PASSWORD/DB` come from `backend/.env` and only apply when the volume is first created). The old native Windows service (`postgresql-x64-18`, port 5432) is no longer used and can be set to Manual. After a fresh `docker compose up -d`, run `npm run db:migrate` then `npm run db:seed`. `psql` is not on PATH; use `docker compose exec postgres psql ...` or DBeaver.
- **Redis**: runs in Docker via `backend/docker-compose.yml` (`docker compose up -d` from `backend`; Docker Desktop must be running). Client is `redis` (node-redis) in `backend/src/config/redis.ts`, connected before `app.listen`, with `disableOfflineQueue: true`. Used for the session cache (`session:<sid>` → `userId`, TTL 300s); Postgres stays the source of truth.
- **Cleanup job**: `backend/src/jobs/cleanup.ts` (`npm run job:cleanup`) is a run-once script, separate from the API process (the API no longer cleans up by itself). It takes a Postgres advisory lock (`pg_try_advisory_lock`) so overlapping runs skip, deletes dead sessions (expired, or revoked more than `CLEANUP_REVOKED_RETENTION_DAYS` = 7 days ago), closes the pool and exits with code 1 on failure. **No schedule is enabled yet**: run it by hand, or register a scheduler when deploying (dev: Windows Task Scheduler; production: cron / Kubernetes CronJob / platform scheduler / `pg_cron`). Docker does not schedule anything by itself.

## Collaboration notes

- The user generally prefers to run commands themselves rather than have them executed automatically — explain the steps clearly and let them run it, unless they explicitly ask for something to be applied/run directly. Diagnostic, read-only checks (reading files, `tsc --noEmit`, checking versions) are fine to run directly when needed to give an accurate answer.
- Don't build ahead of what's been asked — this project deliberately grows one concept at a time. Resist adding abstractions, extra tooling, or "best practice" scaffolding that isn't yet motivated by something the user is actually learning or building.
