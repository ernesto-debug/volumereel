-- VolumeReel billing. Stripe is the source of truth for money; these tables are
-- the app's copy of who paid for what. Identity is a license key (no login):
-- the key is created with the Checkout session, emailed on the Stripe receipt,
-- and turned on by the webhook (or the /welcome page, whichever lands first).
-- Safe to run more than once.

create table if not exists customers (
  id                 serial primary key,
  email              text,
  stripe_customer_id text unique,
  created_at         timestamptz not null default now()
);
create index if not exists customers_email on customers (lower(email));

create table if not exists licenses (
  key          text primary key,                 -- VR-XXXX-XXXX-XXXX
  customer_id  integer references customers(id) on delete set null,
  status       text not null default 'pending'
               check (status in ('pending', 'active', 'refunded')),
  created_at   timestamptz not null default now(),
  activated_at timestamptz
);
create index if not exists licenses_customer on licenses (customer_id);

-- Add-ons sold one at a time (reaction packs). Rows are added by hand when a
-- pack is ready. A sale has to cover Stripe's fee, hence the $1 floor.
create table if not exists packs (
  id          serial primary key,
  slug        text not null unique,
  name        text not null,
  price_cents integer not null check (price_cents >= 100),
  active      boolean not null default true
);

create table if not exists purchases (
  id                    serial primary key,
  kind                  text not null check (kind in ('lifetime', 'pack')),
  pack_id               integer references packs(id) on delete restrict,
  amount_cents          integer not null,          -- what Stripe actually charged, after promo codes
  currency              text not null default 'usd',
  stripe_session_id     text not null unique,      -- idempotency key for fulfillment
  stripe_payment_intent text,
  license_key           text not null references licenses(key),
  status                text not null default 'paid' check (status in ('paid', 'refunded')),
  created_at            timestamptz not null default now(),
  refunded_at           timestamptz,
  check ((kind = 'pack') = (pack_id is not null))
);
create index if not exists purchases_license on purchases (license_key);
create index if not exists purchases_payment_intent on purchases (stripe_payment_intent);
-- The price ladder counts these.
create index if not exists purchases_lifetime_paid on purchases (kind, status) where kind = 'lifetime';

-- TODO(subscriptions): account tracking will be a monthly plan. Add a
-- `subscriptions` table (license_key, stripe_subscription_id unique, status,
-- current_period_end) and handle customer.subscription.* webhooks then.
