-- VolumeReel live group call: who has a seat, and what they told Ernesto to prepare.
-- One row per license. A row is written only by fulfilment (src/lib/billing/fulfill.ts) when Stripe
-- says the call was paid for: with the "Lifetime + group call" plan (source 'plan') or with the
-- add-on for people who already own lifetime access (source 'addon'). The browser can only fill in
-- the four detail columns of its own row (POST /api/call/details).
--
-- The add-on's payment is recorded here, not in `purchases`: purchases.kind only allows
-- 'lifetime' and 'pack', the price ladder counts paid lifetime rows, and a license is revoked when it
-- has no paid purchase left. Keeping the add-on out of that table means it can never count as a sale
-- and its refund can never touch the license.
--
-- A seat is a row with status 'registered'. A refund flips it to 'refunded' (the seat is free again).
-- New table only: nothing in the existing tables is changed, and there is no foreign key on purpose,
-- so creating it takes no lock on `licenses`. Safe to run more than once.

create table if not exists call_signups (
  id                    serial primary key,
  license_key           text not null unique,       -- VR-XXXX-XXXX-XXXX, the buyer. Or NOLICENSE-<hash of the email>: a seat bought
                                                    -- through the shared link by an email with no license (never a license key)
  email                 text,                       -- the email paid with, at the time of payment
  source                text not null check (source in ('plan', 'addon')),
  status                text not null default 'registered' check (status in ('registered', 'refunded')),
  stripe_session_id     text not null unique,       -- the Checkout session that paid for the seat
  stripe_payment_intent text,                       -- what a refund is matched on
  amount_cents          integer,                    -- what Stripe charged for that session
  name                  text,                       -- the four below: typed by the buyer, plain text, optional
  app_name              text,
  app_url               text,
  question              text,
  registered_at         timestamptz not null default now(),
  details_at            timestamptz,
  refunded_at           timestamptz
);
create index if not exists call_signups_payment_intent on call_signups (stripe_payment_intent);
create index if not exists call_signups_registered on call_signups (status) where status = 'registered';

-- Payments for a seat that was already taken (the same buyer paid twice: two tabs, or the shared link after
-- buying on the site). The seat is not doubled; the extra payment is kept here so it can be found and refunded.
-- seat_key is call_signups.license_key of the seat it was for. New table only. Safe to run more than once.
create table if not exists call_extra_payments (
  id                    serial primary key,
  stripe_session_id     text not null unique,
  stripe_payment_intent text,
  seat_key              text not null,
  email                 text,
  amount_cents          integer,
  created_at            timestamptz not null default now(),
  refunded_at           timestamptz
);
create index if not exists call_extra_payments_payment_intent on call_extra_payments (stripe_payment_intent);
