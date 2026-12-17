import type { NextRequest } from 'next/server'
import { sql } from '@/lib/db'
import { callAddonItem, openCheckout, visitorCountry, type CheckoutItem } from '@/lib/billing/checkout-session'
import { getLifetimePrice } from '@/lib/billing/pricing'
import { armPrice, visitorPriceArm } from '@/lib/billing/price-test'
import { stripeConfigured } from '@/lib/billing/stripe'
import { createPendingLicense, licenseFromRequestCookies } from '@/lib/billing/license'
import { callOffer } from '@/lib/call'
import { CALL_PLAN, callPlanCents } from '@/lib/call-plan'
import { matchDiscountPost } from '@/lib/discount-link'
import { saleOpen, salePriceCents, usd } from '@/lib/flash-sale'
import { sameOrigin } from '@/lib/security/origin'
import { clientTag, hitOrAllow, LIMITS } from '@/lib/security/ratelimit'

// POST { kind: 'lifetime', plan?: 'call', discountFrom?: string } | { kind: 'pack', slug } | { kind: 'call_addon' } -> { url } of a Stripe Checkout page.
// plan 'call' is the same lifetime license plus the group call (src/lib/call-plan.ts), at its own price.
// kind 'call_addon' is the call alone, for a signed-in buyer who already owns lifetime access.
// Both are refused when the call is closed or its seats are gone (counted here, from the database).
// The price is decided here, on the server, at the moment the session is made.
// During the flash sale (FLASH_SALE_START / FLASH_SALE_END, src/lib/flash-sale.ts) the plain lifetime plan is half
// of the ladder price, for a buyer who sends `discountFrom`: the link to the announcement post (DISCOUNT_POST_URL), copied from X.
// The call plan, the call add-on and packs are not discounted.
// Price test (src/lib/billing/price-test.ts): the lifetime price is this visitor's own flat price, read from their signed
// cookie (or given now if they have none), never from the body. `devPrice` is the local preview override, ignored in production.
// TODO(subscriptions): account tracking will be a monthly plan (mode: 'subscription'). Not sold yet.

type Item = CheckoutItem

const fail = (error: string, status: number) => Response.json({ error }, { status })

/** Why the call cannot be bought right now, as an answer. `rest` is what is still open to this buyer. */
function callClosed(reason: 'off' | 'full' | 'unknown' | null, rest: string): Response {
  if (reason === 'full') return fail(`The live call is full. All ${CALL_PLAN.seats} seats are taken.${rest}`, 410)
  if (reason === 'unknown') return fail('Could not check the seats just now. Try again in a minute.', 503)
  return fail(`The group call is closed.${rest}`, 410)
}

export async function POST(req: NextRequest) {
  if (!stripeConfigured()) return fail('Payments are not set up yet.', 503)
  // Only our own pages may start a checkout (CSRF), and not in a loop: every call
  // makes a pending license row and a Stripe session.
  if (!sameOrigin(req)) return fail('Bad request.', 403)
  const rate = await hitOrAllow(`checkout:${clientTag(req.headers)}`, LIMITS.checkout)
  if (!rate.ok) return fail('Too many tries. Wait a few minutes.', 429)

  let body: { kind?: unknown; slug?: unknown; plan?: unknown; discountFrom?: unknown; devPrice?: unknown; devRegion?: unknown }
  try {
    body = await req.json()
  } catch {
    return fail('Bad request.', 400)
  }

  const owner = await licenseFromRequestCookies()
  let item: Item

  if (body.kind === 'lifetime') {
    if (owner?.lifetime) return fail('You already own lifetime access.', 409)
    // Reads the visitor's price (the test, or the regional price while the test is off). Never gives the regional price.
    const arm = await visitorPriceArm(body.devPrice, { country: visitorCountry(req.headers), devRegion: body.devRegion })
    const ladder = await getLifetimePrice()
    const price = arm ? armPrice(ladder, arm) : ladder
    // Stripe metadata price_test + price_variant, so every sale can be counted per price.
    const priceTest = arm ? { test: arm.test, variant: arm.variant } : undefined
    if (body.plan === 'call') {
      // The call is a dated event with a fixed number of seats: once it has started or filled, this plan is not sold.
      const offer = await callOffer('plan')
      if (!offer.open) return callClosed(offer.reason, ' Lifetime access is still open.')
      item = {
        kind: 'lifetime',
        plan: 'call',
        name: CALL_PLAN.stripeName,
        description: CALL_PLAN.stripeDescription,
        amountCents: callPlanCents(price.priceCents),
        priceTest,
      }
    } else if (body.plan != null && body.plan !== 'base') {
      return fail('Unknown plan.', 400)
    } else {
      // The discount needs both: the sale open by this server's clock at this moment (which also needs DISCOUNT_POST_URL),
      // and a pasted link that is that very post, by the same check the page runs (src/lib/discount-link.ts). Missing
      // either one, the buyer pays the normal price. Nothing else in the request has a say.
      const sale = saleOpen()
      const from = sale ? matchDiscountPost(body.discountFrom, sale.post) : null
      item = sale && from?.ok
        ? {
            kind: 'lifetime',
            name: 'VolumeReel lifetime access (discounted, 50% off)',
            description: `Lifetime access to VolumeReel at half price. The normal price is ${usd(price.priceCents)}. One payment, no subscription.`,
            amountCents: salePriceCents(price.priceCents),
            sale: { regularCents: price.priceCents, endsAtMs: sale.endMs, from: from.link },
            priceTest,
          }
        : {
            kind: 'lifetime',
            name: 'VolumeReel lifetime access',
            description: 'Lifetime access to VolumeReel. One payment, no subscription.',
            amountCents: price.priceCents,
            priceTest,
          }
    }
  } else if (body.kind === 'pack') {
    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : ''
    if (!slug || slug.length > 80) return fail('Missing pack.', 400)
    const [pack] = await sql<{ id: number; slug: string; name: string; priceCents: number }[]>`
      select id, slug, name, price_cents::int as "priceCents"
      from packs where slug = ${slug} and active
    `
    if (!pack) return fail('That pack is not for sale.', 404)
    if (owner?.packs.includes(pack.slug)) return fail('You already own this pack.', 409)
    item = {
      kind: 'pack',
      name: `VolumeReel reaction pack: ${pack.name}`,
      description: 'Reaction clips for your hooks. One-time purchase.',
      amountCents: pack.priceCents,
      packId: pack.id,
      packSlug: pack.slug,
    }
  } else if (body.kind === 'call_addon') {
    // The call for someone who already bought: tied to the license in their signed cookie, never to anything in the body.
    if (!owner) return fail('Sign in first, with the email you paid with.', 401)
    // The same checks, and the same price, as the shared link in the call email (GET /call/join) uses for a signed-in buyer.
    const check = await callAddonItem(owner)
    if (!check.ok) {
      if (check.why === 'not_lifetime') return fail('The live call is for lifetime members.', 403)
      if (check.why === 'registered') return fail('You already have a seat on the live call.', 409)
      return callClosed(check.why, '')
    }
    item = check.item
  } else {
    return fail('Unknown product.', 400)
  }

  // Buyers who already have a key add to it; everyone else gets a new one.
  const licenseKey = owner?.key ?? (await createPendingLicense())
  const origin = req.nextUrl.origin

  try {
    const url = await openCheckout({ item, licenseKey, origin, stripeCustomerId: owner?.stripeCustomerId, country: visitorCountry(req.headers) })
    if (!url) return fail('Could not start checkout.', 502)
    return Response.json({ url })
  } catch (err) {
    console.error('[checkout] stripe error', err)
    return fail('Could not start checkout. Try again in a minute.', 502)
  }
}
