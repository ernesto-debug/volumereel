import type { NextRequest } from 'next/server'
import { callAddonItem, openCheckout, openSharedCallCheckout, visitorCountry } from '@/lib/billing/checkout-session'
import { licenseFromRequestCookies } from '@/lib/billing/license'
import { stripeConfigured } from '@/lib/billing/stripe'
import { callOffer } from '@/lib/call'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

// GET /call/join: the one link in the live call email. No sign-in, no code: it goes straight to Stripe.
//
//   - the add-on is off (CALL_ADDON), the call has started, the seats are gone, or anything fails: /call, which explains
//   - the browser is signed in with a lifetime license: the normal add-on checkout for that license
//     (already has a seat: /account, where the join link is)
//   - everyone else: a $50 checkout with no license attached. Stripe collects the email; fulfilment gives the
//     seat to that email's license, or to a seat with no license. Nobody is signed in by paying through it.
//
// The price, the seat check and the Stripe session are the same code the site's own button uses
// (src/lib/billing/checkout-session.ts). Nothing from the request goes into a redirect: every target is a
// fixed path or the URL Stripe gave back. A GET that makes an unpaid Stripe session is safe to repeat, and
// mail scanners will open the link, so it is rate limited per address.

type Fixed = '/call' | '/account'

const to = (location: string, status: 303 | 307 = 307) => new Response(null, { status, headers: { Location: location, 'Cache-Control': 'private, no-store' } })

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin
  const back = (path: Fixed) => to(`${origin}${path}`)
  try {
    if (!stripeConfigured()) return back('/call')
    // Counted before any work. If it cannot be counted, no session is made.
    if (!(await hit(`calljoin:${clientTag(req.headers)}`, LIMITS.callJoinIp)).ok) return back('/call')

    const owner = await licenseFromRequestCookies().catch(() => null)
    if (owner?.lifetime) {
      const check = await callAddonItem(owner)
      if (!check.ok) return back(check.why === 'registered' ? '/account' : '/call')
      const url = await openCheckout({ item: check.item, licenseKey: owner.key, origin, stripeCustomerId: owner.stripeCustomerId, country: visitorCountry(req.headers) })
      return url ? to(url, 303) : back('/call')
    }

    const offer = await callOffer('addon')
    if (!offer.open) return back('/call')
    const url = await openSharedCallCheckout(origin, visitorCountry(req.headers))
    return url ? to(url, 303) : back('/call')
  } catch (err) {
    console.error('[call] join', err instanceof Error ? err.message : 'error')
    return back('/call')
  }
}
