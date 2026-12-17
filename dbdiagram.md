// Use DBML to define your database structure
// Docs: https://dbml.dbdiagram.io/docs

Table users {
  id uuid [primary key]
  user_name varchar [not null]
  email_address varchar [unique, not null]
  phone_number varchar(20) // nullable: Google-only users have no phone number
  password varchar // nullable: Google-only users have no password (login must reject NULL)
  role varchar [not null]
  banned_at timestamptz // NULL = not banned; a ban also revokes every session, and login / refresh are refused while it is set
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [default: `now()`]

  // CHECK (email_address = lower(email_address)): emails are always stored in lowercase
}

Table user_profiles {
  id uuid [primary key]
  user_id uuid [unique, not null, ref: - users.id]
  full_name varchar(100)
  date_of_birth date
  avatar_url text
  bio text
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]
}

Table sessions {
  id uuid [primary key] // the `sid` claim inside the access JWT
  user_id uuid [not null, ref: > users.id] // ON DELETE CASCADE
  user_agent varchar(255)
  token_hash varchar [unique, not null] // SHA-256 of the CURRENT refresh token; the raw token is never stored (one refresh token per session)
  previous_token_hash varchar // hash of the token before the last rotation; presenting it again means reuse, so the session is revoked
  token_issued_at timestamptz [not null] // when the current token was issued; it is only rotated once older than a threshold (1 hour)
  expires_at timestamptz [not null] // refresh token / session expiry (30 days), extended on every rotation
  revoked_at timestamptz // NULL = active; set when the session is revoked (logout, logout-all, token reuse, ban)
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    user_id // List / revoke all sessions of a user
    previous_token_hash // Reuse detection lookup
  }
}

Table oauth_accounts {
  id uuid [primary key]
  user_id uuid [not null, ref: > users.id] // ON DELETE CASCADE
  provider varchar(50) [not null] // e.g. 'google'
  provider_user_id varchar(255) [not null] // the provider's stable user id (Google `sub`), never the email
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    (provider, provider_user_id) [unique] // One external account can be linked only once; also serves the callback lookup
    user_id // Linked providers of a user
  }
}

Table countries {
  id uuid [primary key]
  country_code varchar(2) [unique, not null]
  country_name varchar
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]
}

Table addresses {
  id uuid [primary key]
  name varchar
  street varchar
  ward varchar
  district varchar
  city varchar
  longitude decimal(9,6)
  latitude decimal(9,6)
  created_at timestamptz [default: `now()`]
  country_id uuid [not null, ref: > countries.id]
  updated_at timestamptz [default: `now()`]
}

Table user_address {
  id uuid [primary key]
  user_id uuid [not null, ref: > users.id]
  address_id uuid [not null, ref: > addresses.id]
  is_default boolean [not null, default: false]
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    user_id // Fetch all saved addresses of a user (at checkout)
  }
}

Table products {
  id uuid [primary key]
  name varchar [not null]
  description varchar
  is_active boolean [not null, default: true] // false = hidden from the storefront (soft delete)
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]
}

Table product_images {
  id uuid [primary key]
  product_id uuid [not null, ref: > products.id]
  color varchar // matches product_variants.color (free text, no FK); NULL for products without colors
  image_url text [not null]
  is_thumbnail boolean [not null, default: false] // partial unique index: at most one thumbnail per product (product_id WHERE is_thumbnail)
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    product_id // Load all images of a product on the detail page
    (product_id, image_url) [unique] // Same picture only once per product; keeps the seed re-runnable
  }
}

Table categories {
  id uuid [primary key]
  name varchar
  description varchar
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]
}

Table product_category {
  id uuid [primary key]
  product_id uuid [not null, ref: > products.id]
  category_id uuid [not null, ref: > categories.id]
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    (category_id, product_id) [unique] // Prevent assigning the same product to the same category twice
  }
}

Table product_variants {
  id uuid [primary key]
  product_id uuid [not null, ref: > products.id]
  sku varchar [not null, unique]
  price decimal(12,2) [not null] // CHECK (price >= 0)
  stock_quantity int [not null, default: 0] // CHECK (stock_quantity >= 0): the DB is the last line of defense against overselling
  color varchar
  size varchar
  is_active boolean [not null, default: true] // false = variant no longer sold
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    (product_id, color, size) [unique] // UNIQUE NULLS NOT DISTINCT: two variants of a product can't share color+size, even when color/size are NULL
    (product_id, price) // Optimizes filtering variants by product and price — also serves queries filtering by product_id alone (leftmost prefix), so no separate single-column index is needed
  }
}

Table stock_receipts {
  id uuid [primary key]
  product_variant_id uuid [not null, ref: > product_variants.id]
  quantity int [not null] // CHECK (quantity > 0)
  reference varchar(100) [not null, unique] // receipt number: the same one is never added twice
  created_by uuid [not null, ref: > users.id]
  created_at timestamptz [not null, default: `now()`]

  indexes {
    product_variant_id
  }
}

Table orders {
  id uuid [primary key]
  user_id uuid [not null, ref: > users.id]
  order_code varchar [unique, not null]
  status varchar [not null, default: 'PENDING'] // CHECK IN ('PENDING', 'PAID', 'CANCELLED')
  payment_status varchar [not null, default: 'UNPAID'] // CHECK IN ('UNPAID', 'PAID', 'REFUNDED'); CHECK: PENDING needs UNPAID, PAID needs PAID, CANCELLED any
  subtotal_amount decimal(12,2) [not null]
  shipping_fee decimal(12,2) [not null, default: 0]
  discount_amount decimal(12,2) [not null, default: 0]
  total_amount decimal(12,2) [not null] // CHECK: amounts >= 0 and total = subtotal + shipping_fee - discount
  shipping_address text [not null]
  paid_at timestamptz // set by markPaid; CHECK: a PAID order must have it. Revenue reports group by this, not by created_at
  fulfillment_status varchar(20) [not null, default: 'UNFULFILLED'] // CHECK IN ('UNFULFILLED', 'SHIPPED', 'DELIVERED'); CHECK: anything but UNFULFILLED needs status PAID
  idempotency_key varchar(255) // client-chosen key; NULL when the header is not sent
  request_hash varchar(64) // hash of the request that used the key; set together with it
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    (user_id, idempotency_key) [unique] // One order per key per user
    (user_id, created_at) // Optimizes the API "view my order history" — also serves queries filtering by user_id alone (leftmost prefix), so no separate single-column index is needed
    status // Optimizes the Admin dashboard: "filter pending orders"
    paid_at [note: 'partial index WHERE status = PAID: the revenue reports filter by a date range']
  }
}

Table carts {
  id uuid [primary key]
  user_id uuid [unique, not null, ref: - users.id]
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]
}

Table cart_items {
  id uuid [primary key]
  product_variant_id uuid [not null, ref: > product_variants.id]
  cart_id uuid [not null, ref: > carts.id]
  quantity int [not null, default: 1] // CHECK (quantity > 0): removing an item is a DELETE, never quantity 0
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    (cart_id, product_variant_id) [unique] // Ensure an item appears in only one row per cart (if it repeats, increase quantity)
  }
}

Table order_items {
  id uuid [primary key]
  order_id uuid [not null, ref: > orders.id]
  product_variant_id uuid [not null, ref: > product_variants.id]
  quantity int [not null] // CHECK (quantity > 0)
  unit_price decimal(12,2) [not null] // price snapshot at order time, CHECK >= 0
  subtotal decimal(12,2) [not null] // CHECK (subtotal = unit_price * quantity)
  created_at timestamptz [default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    (order_id, product_variant_id) [unique] // One line per variant in an order
    order_id // FK index to load order details
    product_variant_id // FK index to compute which items sell best
  }
}

Table payments {
  id uuid [primary key]
  order_id uuid [not null, ref: > orders.id]
  payment_method varchar [not null]
  amount decimal(12,2) [not null] // CHECK (amount > 0)
  status varchar [not null, default: 'PENDING'] // CHECK IN ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED')
  transaction_id varchar [unique]
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    order_id // Fetch payment info when viewing an order's details
    // Partial unique indexes: at most one PENDING and one SUCCEEDED payment per order
  }
}

Table payment_transactions {
  id uuid [primary key]
  payment_id uuid [not null, ref: > payments.id]
  gateway_name varchar [not null]
  transaction_code varchar [not null]
  amount decimal(12,2) [not null] // what the gateway reported, even if wrong
  status varchar [not null]
  raw_response jsonb [not null] // the webhook body as received
  created_at timestamptz [not null, default: `now()`] // append-only: never updated

  indexes {
    (gateway_name, transaction_code) [unique] // A repeated webhook is recognised here
    payment_id
  }
}

Table reviews {
  id uuid [primary key]
  comment text
  rating int [not null]
  order_item_id uuid [not null, ref: > order_items.id]
  product_id uuid [not null, ref: > products.id]
  user_id uuid [not null, ref: > users.id]
  created_at timestamptz [not null, default: `now()`]
  updated_at timestamptz [default: `now()`]

  indexes {
    (product_id, rating) // Optimizes filtering reviews: "view the 5-star reviews of this product" — also serves queries filtering by product_id alone (leftmost prefix), so no separate single-column index is needed
  }
}
