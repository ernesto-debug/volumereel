import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { ladderConfig, lifetimePriceFor, type LifetimePrice } from './ladder'

// The Dec 12 2026 price test. Every new visitor is given one of three flat lifetime prices ($49, $70, $99), picked at
// random here on the server and kept in a signed, httpOnly cookie (vr_price). They see that one price everywhere (hero,
// buy buttons, phone bar, pricing card, paywall) because every price on the site comes from GET /api/price, and
// POST /api/checkout charges the same price, read again from the same cookie. Nothing the browser sends picks it.
//
// The cookie is `<test>.<cents>.<HMAC>`, signed with LICENSE_COOKIE_SECRET (the license cookie's secret, with its own
// prefix in the signed text so one can never pass for the other). An edited, unsigned or unknown value is thrown away
// and the visitor gets a fresh random price, never the one they wrote.
//
// While the test runs the price is flat: no ladder, no spots, no "the price goes up" copy (see FLAT on the home page).
//
//   PRICE_TEST_CENTS=4900,9900   the test is on with those prices only (a visitor whose price was dropped gets a new one)
//   PRICE_TEST_CENTS=4900        one price for everyone (pick the winner this way)
//   PRICE_TEST_CENTS=off         no test: the normal ladder (src/lib/billing/ladder.ts) comes back
//
// Where it is recorded: Stripe metadata price_test + price_variant (session, payment and invoice), and Beacon events
// price_view_<variant> (one per page load), checkout_start and purchase (both with a price_variant prop).
//
// Local preview only: /?price=49 (or 70, 99) forces that price for the tab. It is read only when NODE_ENV is not
// 'production', so on Vercel (production and preview builds alike) it does nothing.

export const PRICE_TEST_ID = 'dec12'
export const PRICE_COOKIE = 'vr_price'
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180 // 180 days: a visitor who comes back weeks later still sees their price

export interface PriceTest {
  id: string
  /** The prices in the test, low to high. */
  armsCents: number[]
}

/** One visitor's price in the test. `variant` is the whole-dollar label used in Stripe and Beacon ("49"). */
export interface PriceArm {
  test: string
  cents: number
  variant: string
}

function secret(): string | null {
  const s = process.env.LICENSE_COOKIE_SECRET
  return s && s.length >= 16 ? s : null
}

/** The test as configured, or null when it is off. Without a cookie secret nothing can be signed, so it is off. */
export function priceTestConfig(env: Record<string, string | undefined> = process.env): PriceTest | null {
  const raw = (env.PRICE_TEST_CENTS ?? '').trim().toLowerCase()
  const s = env.LICENSE_COOKIE_SECRET
  if (raw === 'off' || !s || s.length < 16) return null
  const given = raw
    .split(',')
    .map((v) => Number.parseInt(v, 10))
    .filter((n) => Number.isInteger(n) && n >= 100 && n <= 1_000_000)
  if (!given.length) return null
  const armsCents = [...new Set(given)].sort((a, b) => a - b)
  return { id: PRICE_TEST_ID, armsCents }
}

const variantOf = (cents: number) => (cents % 100 === 0 ? String(cents / 100) : String(cents))
const armOf = (cfg: PriceTest, cents: number): PriceArm => ({ test: cfg.id, cents, variant: variantOf(cents) })

function sign(test: string, cents: number): string {
  return createHmac('sha256', secret()!).update(`vr-price-test|${test}|${cents}`).digest('base64url')
}

export function priceCookieValue(test: string, cents: number): string {
  return `${test}.${cents}.${sign(test, cents)}`
}

/** The price in a cookie value, or null if it is missing, edited, not signed by us, from another test or not in this one. */
export function readPriceCookie(value: string | null | undefined, cfg: PriceTest): number | null {
  if (!value || !secret()) return null
  const [test, centsText, sig, ...rest] = value.split('.')
  if (rest.length || test !== cfg.id || !/^\d{1,7}$/.test(centsText ?? '') || !sig) return null
  const cents = Number.parseInt(centsText, 10)
  if (!cfg.armsCents.includes(cents)) return null
  const given = Buffer.from(sig)
  const expected = Buffer.from(sign(test, cents))
  return given.length === expected.length && timingSafeEqual(given, expected) ? cents : null
}

/** Local preview only: "49", "70", "99" (or the cents) when it is one of the test's prices. Always null in production. */
function devForced(v: unknown, cfg: PriceTest): number | null {
  if (process.env.NODE_ENV === 'production') return null
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : ''
  if (!/^\d{1,7}$/.test(s)) return null
  const n = Number.parseInt(s, 10)
  const cents = cfg.armsCents.includes(n) ? n : n * 100
  return cfg.armsCents.includes(cents) ? cents : null
}

/**
 * This visitor's price in the test, or null when there is no test. A visitor with no valid cookie is given a random
 * price and the cookie is set, so this only works in a Route Handler or Server Action. `devPrice` is the local preview
 * override (ignored in production; it does not touch the cookie, so tabs forcing different prices do not fight).
 */
export async function visitorPriceArm(devPrice?: unknown, where?: Where): Promise<PriceArm | null> {
  const cfg = priceTestConfig()
  if (!cfg) return regionalArm(where)
  const forced = devForced(devPrice, cfg)
  if (forced != null) return armOf(cfg, forced)
  const store = await cookies()
  const held = readPriceCookie(store.get(PRICE_COOKIE)?.value, cfg)
  if (held != null) return armOf(cfg, held)
  const cents = cfg.armsCents[randomInt(cfg.armsCents.length)]
  store.set(PRICE_COOKIE, priceCookieValue(cfg.id, cents), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  })
  return armOf(cfg, cents)
}

/** This visitor's price from the cookie only, never assigning one (for pages, which cannot set cookies). */
export async function currentPriceArm(): Promise<PriceArm | null> {
  const cfg = priceTestConfig()
  if (!cfg) return regionalArm({ country: countryOf(await headers()) }, false)
  const held = readPriceCookie((await cookies()).get(PRICE_COOKIE)?.value, cfg)
  return held == null ? null : armOf(cfg, held)
}

// ---------------------------------------------------------------------------------------------------------------------
// Regional price (Dec 13 2026). While the price test is off (the normal ladder), a visitor in India gets one flat
// $29 lifetime price (from ~4 PM ET Dec 13: every visitor in India; before that only those landing from
// REGIONAL.refHosts, which PRICE_REGIONAL=deser brings back). Everyone else keeps the ladder.
//
//   - Country: Vercel's edge header x-vercel-ip-country, set by Vercel, not by the browser.
//   - Where they came from: the page sends the host of document.referrer (only on the first look-up of the page they
//     landed on) as /api/price?ref=<host>. That alone never gives the price: the country must be IN as well.
//   - Kept in the same signed, httpOnly vr_price cookie, with its own id ("in29"), so it cannot be written by hand.
//   - Read back only while the visitor is still in India: the cookie on its own, outside India, is ignored.
//   - Checkout (POST /api/checkout) only reads it, never gives it, and charges REGIONAL.cents.
//   - Recorded like the test: Stripe metadata price_test=in29, price_variant=29; Beacon price_view_29.
//
//   PRICE_REGIONAL=off turns it off, PRICE_REGIONAL=deser limits it to REGIONAL.refHosts (a redeploy, like every env change).
//
// Local preview only: /?region=IN shows the page as a visitor in India coming from those sites. Ignored in production.

export const REGIONAL = { id: 'in29', country: 'IN', cents: 2900, refHosts: ['dsrx.vercel.app'] } as const

/** Where the visitor is and where they came from, as the route read them. */
export interface Where {
  /** Two capital letters (x-vercel-ip-country), or null. */
  country?: string | null
  /** The host the page says the visitor landed from (?ref=), or null. Only ever used together with the country. */
  ref?: string | null
  /** Local preview only: "IN". Ignored in production. */
  devRegion?: unknown
}

/** The visitor's country from Vercel's edge header, or null (local, or unknown). */
export function countryOf(h: Headers): string | null {
  const c = h.get('x-vercel-ip-country')?.trim().toUpperCase()
  return c && /^[A-Z]{2}$/.test(c) ? c : null
}

function regionalOn(): boolean {
  return (process.env.PRICE_REGIONAL ?? '').trim().toLowerCase() !== 'off' && secret() != null
}

const regionalArmValue = (): PriceArm => ({ test: REGIONAL.id, cents: REGIONAL.cents, variant: variantOf(REGIONAL.cents) })

function readRegionalCookie(value: string | null | undefined): boolean {
  if (!value || !secret()) return false
  const [test, centsText, sig, ...rest] = value.split('.')
  if (rest.length || test !== REGIONAL.id || centsText !== String(REGIONAL.cents) || !sig) return false
  const given = Buffer.from(sig)
  const expected = Buffer.from(sign(REGIONAL.id, REGIONAL.cents))
  return given.length === expected.length && timingSafeEqual(given, expected)
}

const refAllowed = (ref: string | null | undefined) =>
  typeof ref === 'string' && (REGIONAL.refHosts as readonly string[]).includes(ref.trim().toLowerCase().replace(/^www\./, ''))

/**
 * The regional price for this visitor, or null. With `give` (GET /api/price only) a visitor in India who came from one
 * of the listed sites is given the cookie; everywhere else it is only read.
 */
async function regionalArm(where: Where | undefined, give = true): Promise<PriceArm | null> {
  if (!regionalOn()) return null
  const dev = process.env.NODE_ENV !== 'production' && typeof where?.devRegion === 'string' && where.devRegion.toUpperCase() === REGIONAL.country
  if (dev) return regionalArmValue()
  if (where?.country !== REGIONAL.country) return null
  const store = await cookies()
  if (readRegionalCookie(store.get(PRICE_COOKIE)?.value)) return regionalArmValue()
  // Dec 13 2026 (his "show $29 to people from india"): every visitor in India gets it, wherever they came from.
  // PRICE_REGIONAL=deser goes back to only visitors who landed from REGIONAL.refHosts.
  const onlyFromRefHosts = (process.env.PRICE_REGIONAL ?? '').trim().toLowerCase() === 'deser'
  if (!give || (onlyFromRefHosts && !refAllowed(where.ref))) return null
  store.set(PRICE_COOKIE, priceCookieValue(REGIONAL.id, REGIONAL.cents), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  })
  return regionalArmValue()
}

/** The lifetime price as one flat price at this visitor's arm: no next price, no spots. `sold` stays the real count. */
export function armPrice(base: LifetimePrice, arm: PriceArm): LifetimePrice {
  return lifetimePriceFor(base.sold, ladderConfig({ PRICE_TIERS_CENTS: String(arm.cents) }))
}

/** For the layouts: the prices a visitor can be shown, and whether the page is flat (no ladder copy). */
export function pagePricing(): { tiersCents: number[]; every: number; flat: boolean } {
  const test = priceTestConfig()
  const ladder = ladderConfig()
  if (test) return { tiersCents: test.armsCents, every: ladder.every, flat: true }
  return { tiersCents: ladder.tiersCents, every: ladder.every, flat: ladder.tiersCents.length === 1 }
}
