-- VolumeReel business invoices: an invoice with a company's name, VAT ID and address, made on request for a
-- purchase that was already paid (src/lib/billing/business-invoice.ts, POST /api/invoice from /account).
-- New checkouts collect these details on the Stripe page itself; this table is for everyone who paid before,
-- or who did not tick "I'm purchasing as a business" at the time.
--
-- One row per purchase, keyed on the paid Checkout session, so a purchase can never get two of these invoices.
-- The row is written before Stripe is asked for anything; stripe_invoice_id is filled in as soon as Stripe made the
-- draft, so a request that dies halfway is carried on by the next one instead of starting a second invoice.
-- lease_until lets only one request at a time work on a row (no transaction is held open across Stripe calls).
-- The company details themselves live on the Stripe customer and the invoice, not here.
--
-- New table only, no foreign keys (like call_signups), so creating it takes no lock on the tables in use.
-- Safe to run more than once.
--   psql "$DATABASE_URL" -f db/invoices.sql

create table if not exists business_invoices (
  id                 serial primary key,
  stripe_session_id  text not null unique,       -- the paid Checkout session (purchases or call_signups) this invoice is for
  license_key        text not null,              -- whose purchase it is
  stripe_customer_id text,                       -- the customer the invoice was made for
  stripe_invoice_id  text unique,                -- set as soon as Stripe made the draft
  status             text not null default 'started' check (status in ('started', 'issued')),
  amount_cents       integer not null,           -- what the buyer paid, from our records at request time
  currency           text not null,
  lease_until        timestamptz,                -- a request is working on this row until then
  created_at         timestamptz not null default now(),
  issued_at          timestamptz
);
create index if not exists business_invoices_license on business_invoices (license_key);
