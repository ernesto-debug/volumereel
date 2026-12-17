import { connection, type NextRequest } from 'next/server'
import { getCurrentLicense } from '@/lib/billing/license'
import { getStripe, stripeConfigured } from '@/lib/billing/stripe'
import { getCallSignup } from '@/lib/call'
import { callIcs } from '@/lib/call-calendar'
import { callSessionState, looksLikeSessionId } from '@/lib/call-done'
import { callVisible } from '@/lib/call-plan'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

// GET -> the live call as a calendar file (.ics), for someone who has a seat:
//   - a signed-in buyer whose license has a seat, or
//   - ?session_id=cs_... of a paid live call payment (the page after the shared link, where nobody is signed in).
// The file holds the date, the time and what the call covers. It never holds the join link.

const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const fail = (error: string, status: number) => Response.json({ error }, { status, headers: HEADERS })
const file = () =>
  new Response(callIcs(), {
    headers: { ...HEADERS, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="volumereel-live-call.ics"' },
  })

export async function GET(req: NextRequest) {
  await connection() // request time only: never prerendered, never cached
  try {
    const sessionId = req.nextUrl.searchParams.get('session_id')
    if (sessionId != null) {
      if (!looksLikeSessionId(sessionId) || !stripeConfigured()) return fail('We could not find that payment.', 404)
      // Each look-up asks Stripe: the same budget as the page this link is on.
      if (!(await hit(`calldone:${clientTag(req.headers)}`, LIMITS.callDoneIp)).ok) return fail('Too many tries. Wait a few minutes.', 429)
      if (!callVisible()) return fail('The live call is over.', 410)
      const session = await getStripe().checkout.sessions.retrieve(sessionId).catch(() => null)
      return callSessionState(session) === 'ok' ? file() : fail('We could not find that payment.', 404)
    }

    const lic = await getCurrentLicense()
    if (!lic) return fail('Sign in first, with the email you paid with.', 402)
    if (!callVisible()) return fail('The live call is over.', 410)
    if (!(await getCallSignup(lic.key))) return fail('This account has no seat on the live call.', 403)
    if (!(await hit(`callics:${lic.key}`, LIMITS.callIcs)).ok) return fail('Too many downloads. Wait a few minutes.', 429)
    return file()
  } catch (err) {
    console.error('[call] ics', err instanceof Error ? err.message : 'error')
    return fail('Something went wrong on our side. Try again in a minute.', 500)
  }
}
