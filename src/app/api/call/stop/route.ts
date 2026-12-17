import { emailForStopToken, recordOptOut } from '@/lib/call-stop'
import { sameOrigin } from '@/lib/security/origin'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

// POST { t } -> { ok: true }. The button on /call/stop: "stop emails like this".
// `t` is the personal token from the bottom of the live call email (src/lib/call-link.ts). It can do one thing:
// put the address of the license it names on the opt-out list (table email_optouts). The answer never says
// which address that was. Only this site's own page may post here, so a mail scanner that opens the link
// (a GET) cannot unsubscribe anyone.

const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const fail = (error: string, status: number) => Response.json({ error }, { status, headers: HEADERS })

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Bad request.', 403)
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail('Bad request.', 415)
  const secret = process.env.CALL_LINK_SECRET
  if (!secret) return fail('Not found.', 404)
  try {
    if (!(await hit(`callstop:${clientTag(req.headers)}`, LIMITS.callStopIp)).ok) return fail('Too many tries. Wait a few minutes.', 429)
    const raw = await req.text()
    if (raw.length > 2000) return fail('Bad request.', 413)
    let body: { t?: unknown }
    try {
      body = JSON.parse(raw) as { t?: unknown }
    } catch {
      return fail('Bad request.', 400)
    }
    const who = await emailForStopToken(body?.t, secret)
    if (!who.valid) return fail('This link is not valid any more.', 400)
    // A license with no email on file has nothing to stop: the answer is the same.
    if (who.email) await recordOptOut(who.email, 'call-offer')
    return Response.json({ ok: true }, { headers: HEADERS })
  } catch (err) {
    console.error('[call] stop', err instanceof Error ? err.message : 'error')
    return fail('Something went wrong on our side. Try again in a minute.', 500)
  }
}
