import { licenseFromRequestCookies } from '@/lib/billing/license'
import { getCallSignup, saveCallDetails, validateCallDetails } from '@/lib/call'
import { callVisible } from '@/lib/call-plan'
import { sameOrigin } from '@/lib/security/origin'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

// POST { name, appName, appUrl, question } -> { ok: true, details }
// The optional "Help Ernesto prepare" form of a buyer who has a seat on the live call.
//
// Who may call it: a browser holding the signed license cookie of an active license that has a seat.
// The row that is written is the one of that license. Nothing in the body says whose it is.
// The text is stored as plain text, length-capped (src/lib/call.ts), and only ever rendered escaped.

const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const fail = (error: string, status: number, extra: Record<string, string> = {}) => Response.json({ error }, { status, headers: { ...HEADERS, ...extra } })

/** The four fields at their longest are about 6 KB of JSON. Anything bigger is not this form. */
const MAX_BODY_BYTES = 16 * 1024

export async function POST(req: Request) {
  // Only our own pages may post here (CSRF).
  if (!sameOrigin(req)) return fail('Bad request.', 403)
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail('Bad request.', 415)

  try {
    // Counted per address before the license is even looked up, so a flood without a cookie costs one cheap query each.
    const ip = await hit(`calld:ip:${clientTag(req.headers)}`, LIMITS.callDetailsIp)
    if (!ip.ok) return fail('Too many tries. Wait a few minutes.', 429, { 'Retry-After': String(ip.resetSec) })

    const lic = await licenseFromRequestCookies()
    if (!lic) return fail('Sign in first, with the email you paid with.', 401)
    if (!callVisible()) return fail('The live call is over.', 410)
    if (!(await getCallSignup(lic.key))) return fail('This account has no seat on the live call.', 403)

    const rate = await hit(`calld:${lic.key}`, LIMITS.callDetails)
    if (!rate.ok) return fail('Too many saves. Wait a few minutes.', 429, { 'Retry-After': String(rate.resetSec) })

    const declared = Number(req.headers.get('content-length') ?? '0')
    if (declared > MAX_BODY_BYTES) return fail('That is too long.', 413)
    const raw = await req.text()
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return fail('That is too long.', 413)
    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return fail('Bad request.', 400)
    }

    const checked = validateCallDetails(body)
    if (!checked.ok) return fail(checked.error, 400)
    if (!(await saveCallDetails(lic.key, checked.details))) return fail('This account has no seat on the live call.', 403)
    return Response.json({ ok: true, details: checked.details }, { headers: HEADERS })
  } catch (err) {
    // If a limit cannot be counted or the database is down, nothing is saved.
    console.error('[call] details', err instanceof Error ? err.message : 'error')
    return fail('Something went wrong on our side. Try again in a minute.', 500)
  }
}
