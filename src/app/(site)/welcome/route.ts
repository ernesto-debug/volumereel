import { connection, type NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getStripe, stripeConfigured } from '@/lib/billing/stripe'
import { fulfillCheckoutSession, isPaid } from '@/lib/billing/fulfill'
import { lookupLicense, setLicenseCookie } from '@/lib/billing/license'
import { CHECKOUT_CLAIM_COOKIE, CLAIM_WINDOW_SEC, nonceMatches, paidTarget, type PaidTarget } from '@/lib/billing/claim'
import { clientTag, hitOrAllow, LIMITS } from '@/lib/security/ratelimit'

// GET /welcome?session_id=cs_...  Where Stripe sends the buyer after paying.
// It checks the session with Stripe, turns the license on (in case the webhook has not landed yet),
// signs this browser in and goes straight to the library. There is no key to copy.
// A payment that included the live call goes to /call/seat instead: the date, the calendar links and the
// short form for Ernesto. Whether it included the call is read from the paid session, never from the URL.
//
// A session id in a URL must not be a way in for whoever holds the link, so the browser is only
// signed in when BOTH are true:
//   1. it is the browser that started this checkout: it holds the vr_checkout cookie whose
//      SHA-256 is in the session's metadata (set by POST /api/checkout), and
//   2. the session was created less than 2 hours ago.
// Everyone else with a paid link is sent to /signin (email + code). So a link from history, a
// forwarded link or a link made by someone else never sets a license cookie.
//
// Every redirect target is one of the fixed paths below. Nothing from the request is put in one.

type Target = PaidTarget | '/signin?paid=pending' | '/signin?paid=error' | '/signin?paid=none'

async function land(sessionId: string | null): Promise<Target> {
  if (!sessionId || !/^cs_[A-Za-z0-9_]{10,255}$/.test(sessionId) || !stripeConfigured()) return '/signin?paid=none'
  const session = await getStripe().checkout.sessions.retrieve(sessionId)
  if (!isPaid(session)) return session.status === 'complete' ? '/signin?paid=pending' : '/signin?paid=none'
  // Activate here too, in case the webhook hasn't landed yet. Safe to repeat.
  const result = await fulfillCheckoutSession(session)
  // A session from the shared call link has its own page (/call/done) and never signs anyone in from here.
  if (!result.ok || !result.licenseKey) return '/signin?paid=none'
  const license = await lookupLicense(result.licenseKey)
  if (!license || license.status !== 'active') return '/signin?paid=none'

  const store = await cookies()
  const fresh = Date.now() / 1000 - session.created < CLAIM_WINDOW_SEC
  const claimed = fresh && nonceMatches(store.get(CHECKOUT_CLAIM_COOKIE)?.value, session.metadata?.claim)
  // The license cookie is set here and nowhere else in this flow: a paid session, claimed by this browser.
  if (claimed) await setLicenseCookie(license.key)
  return paidTarget(result.call, claimed)
}

export async function GET(req: NextRequest) {
  await connection() // request time only: never prerendered, never cached
  let to: Target
  try {
    // Each look-up asks Stripe, so one address only gets a few.
    const rate = await hitOrAllow(`welcome:${clientTag(req.headers)}`, LIMITS.welcome)
    to = rate.ok ? await land(req.nextUrl.searchParams.get('session_id')) : '/signin?paid=error'
  } catch (err) {
    console.error('[welcome]', err instanceof Error ? err.message : 'error')
    to = '/signin?paid=error'
  }
  redirect(to)
}
