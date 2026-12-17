import { createHash, randomBytes } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import type postgres from 'postgres'
import type Stripe from 'stripe'
import { callOffer, getCallSignup } from '../call'
import { CALL_PLAN } from '../call-plan'
import { CHECKOUT_CLAIM_COOKIE, CLAIM_NONCE_RE, CLAIM_WINDOW_SEC } from './claim'
import { CHECKOUT_APP_TAG } from './fulfill'
import { getStripe } from './stripe'

// The one place a Stripe Checkout session is made, shared by POST /api/checkout (a button on the site) and
// GET /call/join (the shared link in the live call email). Both go through the same seat checks, the same
// server-set price and the same claim cookie, so the two can never drift apart.

export interface CheckoutItem {
  kind: 'lifetime' | 'pack' | 'call_addon'
  name: string
  description: string
  amountCents: number
  plan?: 'call'
  packId?: number
  packSlug?: string
  /**
   * Set by POST /api/checkout only, when the flash sale is on by the server's clock (src/lib/flash-sale.ts) and the
   * buyer sent a link that passed checkDiscountLink() (src/lib/discount-link.ts). amountCents is then already the
   * sale price; this records the normal price, when the sale ends, and the link (at most 500 characters).
   */
  sale?: { regularCents: number; endsAtMs: number; from: string }
  /** The price test this lifetime buyer is in and their price ("dec12", "49"), from their signed cookie (src/lib/billing/price-test.ts). */
  priceTest?: { test: string; variant: string }
}

export type AddonCheck =
  | { ok: true; item: CheckoutItem }
  /** off = switched off or the call has started. full = no seats. unknown = the seats could not be counted. */
  | { ok: false; why: 'not_lifetime' | 'off' | 'full' | 'unknown' | 'registered' }

/**
 * May this license buy the live call add-on right now, and at what price. The price is the server's constant.
 * `license` must already be known to be an ACTIVE license (from the signed cookie, or looked up by the caller).
 */
export async function callAddonItem(license: { key: string; lifetime: boolean }, db?: postgres.ISql, now?: number): Promise<AddonCheck> {
  if (!license.lifetime) return { ok: false, why: 'not_lifetime' }
  const offer = await callOffer('addon', db, now)
  if (!offer.open) return { ok: false, why: offer.reason ?? 'off' }
  if (await getCallSignup(license.key, db)) return { ok: false, why: 'registered' }
  return {
    ok: true,
    item: { kind: 'call_addon', name: CALL_PLAN.addonStripeName, description: CALL_PLAN.addonStripeDescription, amountCents: CALL_PLAN.addonCents },
  }
}

// ---- business details on the invoice -------------------------------------------------------------------
// Every checkout makes a paid invoice (invoice_creation) and lets the buyer tick "I'm purchasing as a business" on the
// Stripe page (tax_id_collection), which adds their company name and VAT ID. Both end up on the invoice. Nothing about
// it is required: a buyer who does not tick the box pays exactly as before.
//
// The full billing address is asked for only where a business invoice needs it by law and buyers expect to type it:
// visitors from Europe. Everyone else keeps Stripe's short card form (country, and a postal code where the card needs
// one). The country comes from Vercel's edge (x-vercel-ip-country); it only decides how many address fields Stripe shows.
// Anyone who still needs a different invoice later makes one from /account (src/lib/billing/business-invoice.ts).

/** The EU, the EEA, the UK and Switzerland. */
const FULL_ADDRESS_COUNTRIES = new Set(
  'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK IS LI NO GB CH'.split(' '),
)

/** The visitor's country as two capital letters, or null (local, or unknown). */
export function visitorCountry(headers: Headers): string | null {
  const c = headers.get('x-vercel-ip-country')?.trim().toUpperCase()
  return c && /^[A-Z]{2}$/.test(c) ? c : null
}

type InvoiceParams = Pick<
  Stripe.Checkout.SessionCreateParams,
  'customer' | 'customer_creation' | 'customer_email' | 'customer_update' | 'tax_id_collection' | 'billing_address_collection'
>

/**
 * The customer and invoice fields every checkout shares. With a known Stripe customer, Checkout is allowed to save the
 * business name and the billing address onto it (Stripe requires customer_update.name for tax ID collection then).
 * Without one, Checkout always makes a customer, so the tax ID is kept on it and the invoice has someone to belong to.
 */
export function invoiceCheckoutParams({ stripeCustomerId, customerEmail, country }: { stripeCustomerId?: string | null; customerEmail?: string | null; country?: string | null }): InvoiceParams {
  return {
    tax_id_collection: { enabled: true },
    billing_address_collection: country && FULL_ADDRESS_COUNTRIES.has(country) ? 'required' : 'auto',
    ...(stripeCustomerId
      ? { customer: stripeCustomerId, customer_update: { name: 'auto', address: 'auto' } }
      : { customer_creation: 'always', ...(customerEmail ? { customer_email: customerEmail } : {}) }),
  }
}

export interface OpenCheckout {
  item: CheckoutItem
  licenseKey: string
  /** This site's own origin, for the success and cancel links. */
  origin: string
  /** The buyer's Stripe customer, when they have one: Stripe then shows their email and it cannot be changed. */
  stripeCustomerId?: string | null
  /** Used only when there is no Stripe customer: fills in the email field on the Stripe page. */
  customerEmail?: string | null
  /** The visitor's country (visitorCountry()), for how much of the billing address Stripe asks for. */
  country?: string | null
}

/**
 * Makes the Stripe Checkout session and returns its URL (null if Stripe gave none). Throws on a Stripe error.
 * Only works in a Route Handler or Server Action: it sets this browser's claim cookie.
 */
export async function openCheckout({ item, licenseKey, origin, stripeCustomerId, customerEmail, country }: OpenCheckout): Promise<string | null> {
  // This browser's claim on the session: only the browser holding this cookie is signed in by the
  // success link (see /welcome). One value per browser, so two checkout tabs do not fight over it.
  const store = await cookies()
  const held = store.get(CHECKOUT_CLAIM_COOKIE)?.value
  const nonce = held && CLAIM_NONCE_RE.test(held) ? held : randomBytes(16).toString('base64url')
  store.set(CHECKOUT_CLAIM_COOKIE, nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', // sent on the top-level redirect back from Stripe, not on other sites' requests
    path: '/',
    maxAge: CLAIM_WINDOW_SEC,
  })

  const analyticsAllowed = store.get('vr_analytics')?.value === 'allow' && (await headers()).get('sec-gpc') !== '1'
  const rawVisitor = analyticsAllowed ? store.get('beacon_vid')?.value ?? '' : ''
  const beaconVisitor = /^[A-Za-z0-9_-]{8,64}$/.test(rawVisitor) ? rawVisitor : null
  const metadata: Stripe.MetadataParam = {
    app: CHECKOUT_APP_TAG,
    kind: item.kind,
    license_key: licenseKey,
    claim: createHash('sha256').update(nonce).digest('hex'),
    price_cents: String(item.amountCents),
    // Who bought the group call: read this (or the amount) to send the invites.
    ...(item.plan ? { plan: item.plan } : {}),
    // Beacon analytics: ties the payment to the visit that led to it. The id is the tracker's own first-party cookie.
    ...(beaconVisitor ? { beacon_visitor_id: beaconVisitor } : {}),
    ...(item.packId ? { pack_id: String(item.packId), pack_slug: item.packSlug! } : {}),
    // Flash sale: what the buyer would have paid, so the half price can be checked against it later, and the post
    // they said they came from (already checked and cut to Stripe's 500-character limit for a metadata value).
    ...(item.sale ? { sale: 'flash_50', regular_cents: String(item.sale.regularCents), discount_from: item.sale.from.slice(0, 500) } : {}),
    // Price test: which price this buyer was shown, so sales can be compared per price in Stripe.
    ...(item.priceTest ? { price_test: item.priceTest.test, price_variant: item.priceTest.variant } : {}),
  }

  // A quoted price is good for an hour, so the ladder can't be gamed with stale tabs.
  // A sale price is good until the sale ends, but never less than the 30 minutes Stripe requires
  // (31 here, so the clocks cannot disagree): a checkout started in the last minutes can still be paid shortly after.
  const nowSec = Math.floor(Date.now() / 1000)
  const expiresAt = item.sale ? Math.min(nowSec + 60 * 60, Math.max(nowSec + 31 * 60, Math.floor(item.sale.endsAtMs / 1000))) : nowSec + 60 * 60

  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: item.amountCents,
          product_data: { name: item.name, description: item.description },
        },
      },
    ],
    success_url: `${origin}/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: item.kind === 'call_addon' ? `${origin}/account` : `${origin}/#pricing`,
    // No promo codes on the call add-on: its price is fixed, and a 100% code would hand out a seat.
    // None on a sale price either: a code would stack on top of the 50%.
    allow_promotion_codes: item.kind !== 'call_addon' && !item.sale,
    // Prices stay in US dollars: no local-currency conversion at checkout (Adaptive Pricing off, Dec 4).
    adaptive_pricing: { enabled: false },
    client_reference_id: licenseKey,
    metadata,
    payment_intent_data: { metadata, description: item.name },
    ...invoiceCheckoutParams({ stripeCustomerId, customerEmail, country }),
    invoice_creation: {
      enabled: true,
      invoice_data: {
        description: 'Sign in any time at volumereel.com/signin with the email you paid with. The license key below also works, at volumereel.com/activate.',
        custom_fields: [{ name: 'License key', value: licenseKey }],
        metadata,
      },
    },
    expires_at: expiresAt,
  })
  return session.url ?? null
}

/**
 * The shared link in the live call email (GET /call/join): the call for $50, for a visitor who is not signed in.
 * No license, no claim cookie: Stripe collects the email, fulfilment gives the seat to that email's license or
 * to a seat with no license, and the buyer lands on /call/done. Paying through it never signs anyone in.
 * The caller checks the seats first (callOffer). Returns the Stripe URL, or null. Throws on a Stripe error.
 */
export async function openSharedCallCheckout(origin: string, country?: string | null): Promise<string | null> {
  const metadata: Stripe.MetadataParam = {
    app: CHECKOUT_APP_TAG,
    kind: 'call_addon',
    source: 'shared_link',
    price_cents: String(CALL_PLAN.addonCents),
  }
  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: CALL_PLAN.addonCents,
          product_data: { name: CALL_PLAN.sharedStripeName, description: CALL_PLAN.sharedStripeDescription },
        },
      },
    ],
    success_url: `${origin}/call/done?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/call`,
    allow_promotion_codes: false,
    // Prices stay in US dollars: no local-currency conversion at checkout (Adaptive Pricing off, Dec 4).
    adaptive_pricing: { enabled: false },
    ...invoiceCheckoutParams({ country }),
    metadata,
    payment_intent_data: { metadata, description: CALL_PLAN.sharedStripeName },
    invoice_creation: { enabled: true, invoice_data: { description: `${CALL_PLAN.eventTitle}. ${CALL_PLAN.whenLabel}. The join link is in your confirmation email.`, metadata } },
    expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
  })
  return session.url ?? null
}
