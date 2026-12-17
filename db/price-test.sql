-- Dec 12 2026 price test ($49 / $70 / $99, src/lib/billing/price-test.ts). NOT APPLIED. Optional.
-- The test works without it: every sale already carries price_test + price_variant in its Stripe metadata (session,
-- payment and invoice), and purchases.amount_cents is the price that was charged.
-- Apply it only if the variant should also sit on the purchase row itself; then fulfillCheckoutSession
-- (src/lib/billing/fulfill.ts) needs one more value in its insert: price_variant = session.metadata.price_variant.
-- Applying the column first and shipping that code second is safe in that order (never the other way round).

alter table purchases add column if not exists price_variant text;

-- Reading the results (no migration needed). Set the test start to the moment the deploy went live.
--
-- Sales per price, from the database (a $70 or $49 sale can only come from the test; $99 is also the old ladder
-- price, hence the start time; promo codes lower amount_cents, so check Stripe metadata for those):
--   select amount_cents / 100 as price, count(*) as sales, sum(amount_cents) / 100 as revenue
--   from purchases
--   where kind = 'lifetime' and status = 'paid' and amount_cents > 0 and created_at >= '<test start>'
--   group by 1 order by 1;
--
-- Visitors, checkouts and purchases per price, in Beacon (site volumereel.com):
--   funnel: price_view_49 -> checkout_start -> purchase   (and the same with price_view_70, price_view_99)
--   or goals with the filter goal = price_view_49: every number on the dashboard is then that price's visitors only.
