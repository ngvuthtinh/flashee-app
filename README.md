# flashee-app
Full-stack E-commerce & Flash Sale platform with real-time stock tracking and high-concurrency checkout engine.

## Getting started

Prerequisites: Node.js, Docker Desktop (must be running).

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env
```

Open `backend/.env` and fill in your own values:

- `DB_USER`, `DB_PASSWORD`, `DB_NAME`: Postgres credentials. Docker applies them **only when the `postgres-data` volume is first created**; changing them later does not change the account inside the database.
- `DB_PORT=5433`: host port of the Dockerized Postgres (5432 may be taken by a native install).
- `JWT_SECRET`: use your own long random string, never the example value.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`: from Google Cloud Console (OAuth client). The authorized redirect URI must be exactly `http://localhost:3000/api/auth/google/callback`. Only needed for Google login.
- `REDIS_URL`, `FRONTEND_URL`: the defaults in `.env.example` work for local dev.
- `BUSINESS_TIME_ZONE`: the shop's time zone (IANA name, default `Asia/Ho_Chi_Minh`); the revenue reports group sales by day in this zone unless a request sends `tz`.

Start Postgres and Redis, create the schema, load seed data, run the API:

```bash
docker compose up -d        # must be run inside backend/
npm run db:migrate
npm run db:seed
npm run dev                 # http://localhost:3000, check /health
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

Vite proxies `/api/*` to the backend, so the browser talks to a single origin and the httpOnly refresh cookie works without extra CORS setup.

## API overview

| Endpoint | Access | What it does |
| --- | --- | --- |
| `/api/auth/*` | mixed | Register, login, Google OAuth, refresh, logout |
| `GET /api/product`, `GET /api/product/:id` | public | Product list (cursor pagination: `limit`, `after`) and detail with variants and images |
| `GET /api/cart` | signed in | Own cart with current prices |
| `POST /api/cart/items` | signed in | Add a variant (quantities accumulate) |
| `PATCH` / `DELETE /api/cart/items/:id` | signed in, owner | Set the quantity / remove an item |
| `POST /api/orders` | signed in | Check out selected cart items (`cart_item_ids`, `shipping_address`); all or nothing, 409 if sold out; optional `Idempotency-Key` header makes retries return the same order |
| `GET /api/orders`, `GET /api/orders/:id` | signed in, owner | Order history (cursor pagination) and detail |
| `POST /api/orders/:id/cancel` | signed in, owner | Cancel an unpaid order and return its stock |
| `POST /api/orders/:id/refund` | admin | Cancel a paid order if needed, then refund it through the gateway |
| `GET /api/admin/variants` | admin | Stock of every variant (cursor pagination: `limit`, `after`) |
| `POST /api/admin/variants/:id/receipts` | admin | Restock (`quantity`, `reference`); a repeated `reference` is not added twice |
| `POST /api/admin/products` | admin | Create a product with its variants in one transaction; 409 on a duplicate SKU or color + size |
| `GET /api/admin/products/:id` | admin | One product, hidden ones included, with its `description` (the edit form sends it back because `PUT` replaces it) |
| `PUT` / `DELETE /api/admin/products/:id` | admin | Edit name, description, `is_active` / deactivate (rows are kept) |
| `GET /api/admin/orders`, `GET /api/admin/orders/:id` | admin | All orders with the customer email (cursor pagination, filters `status`, `fulfillment_status`) and order detail |
| `POST /api/admin/orders/:id/ship`, `/deliver` | admin | Move an order `UNFULFILLED` → `SHIPPED` → `DELIVERED`; a wrong step is a 409 |
| `POST /api/admin/orders/:id/cancel` | admin | Cancel an unpaid order and return its stock; a paid one has to be refunded |
| `GET /api/admin/reports/revenue/daily`, `/products` | admin | Revenue per day / best-selling products for `from`–`to` (`YYYY-MM-DD`, max 366 days, optional `tz`, `limit`); only orders still `PAID` count |
| `POST /api/admin/users/:id/ban`, `/unban` | admin | Ban a customer (all sessions are revoked, login and refresh are refused) / lift the ban; admins cannot be banned |
| `POST /api/orders/:id/payments` | signed in, owner | Start (or return) the pending payment of an order; amount comes from the order |
| `POST /api/webhooks/payment` | HMAC signature (`X-Signature`) | Gateway reports the result; repeats are ignored |

Product pictures are SVG placeholders in `frontend/public/images/products/`.

## Useful commands (backend)

| Command | What it does |
| --- | --- |
| `npm run db:migrate` | Apply migrations that have not run yet |
| `npm run db:migrate:down` | Roll back the last migration |
| `npm run db:migrate:create -- <name>` | Create a new SQL migration file |
| `npm run db:seed` | Load seed data (countries, users, profiles, products, product images); safe to re-run for products and images |
| `npm run job:cleanup` | Delete dead sessions once and exit (not scheduled automatically; register a scheduler when deploying) |
| `npm run test:oversell` | 20 concurrent buyers, 5 in stock: exactly 5 orders must succeed (needs `npm run dev`) |
| `npm run test:deadlock` | Concurrent two-item orders added in opposite order: no deadlock allowed (needs `npm run dev`) |
| `npm run test:double` | The same checkout sent 10 times creates one order (needs `npm run dev`) |
| `npm run job:expire-orders` | Cancel unpaid orders older than `ORDER_PAYMENT_TIMEOUT_MINUTES` and return their stock (not scheduled automatically) |
| `npm run gateway -- [paymentId] [SUCCEEDED|FAILED]` | Play the mock payment gateway; without arguments lists pending payments |
| `docker compose down -v` | Stop containers **and delete all data** (Postgres + Redis volumes) |

RedisInsight is available at http://localhost:5540 (connect to host `redis`, port `6379` from inside the compose network).

## Notes

- Data lives in Docker volumes on each machine, not in git: after cloning, run migrate + seed to get a working database.
- Migrations are the only way to change the schema; never edit an applied migration, add a new one.
