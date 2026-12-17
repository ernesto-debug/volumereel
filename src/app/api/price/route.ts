import { connection, type NextRequest } from 'next/server'
import { armPrice, countryOf, REGIONAL, visitorPriceArm, type PriceArm } from '@/lib/billing/price-test'
import { getLifetimePrice, lifetimeSalesBetween, type LifetimePrice } from '@/lib/billing/pricing'
import { callOffer, type CallOffer } from '@/lib/call'
import { callPlanCents } from '@/lib/call-plan'
import { SALE_PERCENT_OFF, saleOpen, salePriceCents } from '@/lib/flash-sale'

interface Quote {
  price: LifetimePrice
  call: CallOffer
  /** Lifetime licenses bought since the flash sale started. null when there is no sale or it could not be counted. */
  saleSold: number | null
}

/**
 * The flash sale at this moment, by the server's clock, or null (also null with no DISCOUNT_POST_URL). The page shows the sale only from this, and hides it
 * when its own count down to endsAt reaches zero. `now` lets the page correct a wrong clock on the visitor's device.
 */
function saleNow(price: LifetimePrice, saleSold: number | null) {
  const now = Date.now()
  const w = saleOpen(now)
  if (!w) return null
  return {
    percentOff: SALE_PERCENT_OFF,
    priceCents: salePriceCents(price.priceCents),
    regularCents: price.priceCents,
    startsAt: new Date(w.startMs).toISOString(),
    endsAt: new Date(w.endMs).toISOString(),
    now,
    soldInSale: saleSold,
    // The post the discount is tied to: the page's "Take me there" opens it. Public on purpose (it is a public post).
    postUrl: w.post.url,
  }
}

/**
 * The lifetime price, plus the call at this moment:
 *   callPriceCents  what the call plan costs, or null when the call is not on sale (off, started, or full)
 *   callSeatsLeft   seats left, counted from the registrations table, or null when the call is not on sale
 *   sale            the flash sale, or null (src/lib/flash-sale.ts). Only the plain lifetime plan is discounted.
 * All come from the same counts the checkout route makes. If the seats could not be counted the call is not
 * offered at all: the page never shows a number the server did not count.
 */
const withCall = ({ price, call, saleSold }: Quote) => ({
  ...price,
  callPriceCents: call.open ? callPlanCents(price.priceCents) : null,
  callSeatsLeft: call.open ? call.seatsLeft : null,
  sale: saleNow(price, saleSold),
})

/**
 * The answer for this visitor. In the price test (src/lib/billing/price-test.ts) the price is their own flat price,
 * and the call plan and any sale are worked out from it, the same way POST /api/checkout does.
 * priceVariant ("49") lets the page tag its Beacon events; null when there is no test.
 */
const answer = (q: Quote, arm: PriceArm | null) => ({
  ...withCall(arm ? { ...q, price: armPrice(q.price, arm) } : q),
  priceVariant: arm?.variant ?? null,
  // The regional price (src/lib/billing/price-test.ts): the page labels it and drops the ladder copy.
  region: arm?.test === REGIONAL.id ? REGIONAL.country : null,
})

async function quote(): Promise<Quote> {
  const price = await getLifetimePrice()
  const now = Date.now()
  const w = saleOpen(now)
  // The sale's own count is extra: if it cannot be read, the sale still shows, without the number.
  const saleSold = w ? await lifetimeSalesBetween(w.startMs, now).catch(() => null) : null
  // Only the plan for new buyers is reported here. The add-on for existing buyers is never mentioned on a public page.
  return { price, call: await callOffer('plan'), saleSold } // callOffer never throws
}

// GET -> { priceCents, nextPriceCents, leftAtThisPrice, sold, callPriceCents, callSeatsLeft, sale } for the landing page.
// Always live: the price climbs as lifetime licenses sell.
// This route is public and each look-up is a database query, so one instance asks the
// database at most once every few seconds however often it is called. This number is for
// display only: checkout reads the price again, live, when the Stripe session is made.
const FRESH_MS = 5000
// The last price that was read successfully. Served if the database cannot be reached, so the page never
// has to guess a price.
let good: Quote | null = null
let last: { at: number; price: Promise<Quote> } | null = null

export async function GET(req: NextRequest) {
  await connection()
  // This visitor's price in the test (given now if they have none). ?price= is the local preview override, ignored in production.
  const sp = req.nextUrl.searchParams
  const arm = await visitorPriceArm(sp.get('price'), { country: countryOf(req.headers), ref: sp.get('ref'), devRegion: sp.get('region') })
  // With a test on, the answer is per visitor: never shared at the edge, or one visitor's price would show to the next.
  // The same for every look-up that may carry the regional price (?ref= on landing, ?rg=1 after): the edge does not
  // know the country, so a shared answer could hand one visitor's price to the next, or keep the cookie from being set.
  // Every visitor in India can now be given the regional price on ANY look-up, and the edge does not know the country,
  // so while the regional price is on, no answer is shared at the edge (as during the Dec 12 price test).
  const regionalOn = (process.env.PRICE_REGIONAL ?? '').trim().toLowerCase() !== 'off'
  const personal = regionalOn || arm != null || sp.has('ref') || sp.has('rg') || sp.has('region')
  const cache = personal ? 'private, no-store' : 'public, max-age=0, s-maxage=5, stale-while-revalidate=20'
  const now = Date.now()
  if (!last || now - last.at > FRESH_MS) {
    const price = quote()
    const entry = { at: now, price }
    last = entry
    // A failed look-up is not kept.
    price.catch(() => {
      if (last === entry) last = null
    })
  }
  try {
    good = await last.price
    // Shared for a few seconds at the edge: most visits never reach this function or the database.
    return Response.json(answer(good, arm), { headers: { 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } })
  } catch (err) {
    console.error('[price]', err)
    if (good) return Response.json(answer(good, arm), { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
    return Response.json({ error: 'Price is not available right now.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
