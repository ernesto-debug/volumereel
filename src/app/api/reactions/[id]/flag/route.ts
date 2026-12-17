import { cookies } from 'next/headers'
import { getCurrentLicense, LICENSE_COOKIE, verifyLicenseCookie } from '@/lib/billing/license'
import { cleanFlagNote, FLAG_NOTE_MAX, isFlagReason } from '@/lib/flag-reasons'
import { licenseRef, removeFlag, saveFlag } from '@/lib/flags'
import { findReaction } from '@/lib/reactions'
import { sameOrigin } from '@/lib/security/origin'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'

// POST   { reason, note? } -> { flag }      flags a clip, or changes this license's flag on it
// DELETE                   -> { removed }   takes this license's open flag back
// For the browser of a license holder only (the signed license cookie, license active in the database).
// Order of the checks: the clip must be in the library (404); a cookie we signed (402, no database); same site (403);
// JSON (415); a small, valid body (413 / 400); the license is active right now (402); the rate limit (429). Nothing
// here reads storage or sends a file: a flag is a short row of text in reaction_flags (db/flags.sql).

const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const deny = (status: number, error: string, extra: Record<string, string> = {}) =>
  Response.json({ error }, { status, headers: { ...HEADERS, ...extra } })
const locked = () => deny(402, 'Flags need a license. Sign in at /signin.')

type Ctx = RouteContext<'/api/reactions/[id]/flag'>
type Gate = { ok: true; reactionId: string } | { ok: false; response: Response }

/** The checks both methods share, up to (not including) the body. */
async function gate(req: Request, ctx: Ctx): Promise<Gate> {
  const { id } = await ctx.params
  // Only ids from the library list are ever stored.
  const clip = findReaction(id)
  if (!clip) return { ok: false, response: deny(404, 'No such reaction.') }
  // The cheap check first, with no database: a cookie that we signed.
  if (!verifyLicenseCookie((await cookies()).get(LICENSE_COOKIE)?.value)) return { ok: false, response: locked() }
  // Only this site's own pages may ask (CSRF).
  if (!sameOrigin(req)) return { ok: false, response: deny(403, 'This request must come from volumereel.com.') }
  return { ok: true, reactionId: clip.id }
}

/** The license must be active right now, and inside its flag limit. Returns the key or a refusal. */
async function licensed(req: Request): Promise<{ ok: true; key: string } | { ok: false; response: Response }> {
  const lic = await getCurrentLicense()
  if (!lic) return { ok: false, response: locked() }
  const [a, b] = await Promise.all([
    hit(`flag:${licenseRef(lic.key).slice(0, 32)}`, LIMITS.flag),
    hit(`flagip:${clientTag(req.headers)}`, LIMITS.flagIp),
  ])
  const over = !a.ok ? a : !b.ok ? b : null
  if (over) return { ok: false, response: deny(429, 'Too many flags at once. Try again in a few minutes.', { 'Retry-After': String(over.resetSec) }) }
  return { ok: true, key: lic.key }
}

export async function POST(req: Request, ctx: Ctx) {
  const g = await gate(req, ctx)
  if (!g.ok) return g.response
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return deny(415, 'Send JSON.')

  let text: string
  try {
    text = await req.text()
  } catch {
    return deny(400, 'Bad request.')
  }
  if (text.length > 2000) return deny(413, 'Request too large.')
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return deny(400, 'Bad JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return deny(400, 'Send { "reason", "note" }.')
  const { reason, note: rawNote } = body as { reason?: unknown; note?: unknown }
  if (!isFlagReason(reason)) return deny(400, 'Pick a reason.')
  const note = cleanFlagNote(rawNote)
  if (note === 'too_long') return deny(400, `Keep the note under ${FLAG_NOTE_MAX} characters.`)
  if (note === 'bad') return deny(400, 'The note must be text.')

  try {
    const l = await licensed(req)
    if (!l.ok) return l.response
    const flag = await saveFlag(l.key, g.reactionId, reason, note)
    return Response.json({ flag }, { headers: HEADERS })
  } catch (err) {
    console.error('[flags] save', err instanceof Error ? err.message : 'error')
    return deny(500, 'Something went wrong on our side. Try again in a minute.')
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  const g = await gate(req, ctx)
  if (!g.ok) return g.response
  try {
    const l = await licensed(req)
    if (!l.ok) return l.response
    const removed = await removeFlag(l.key, g.reactionId)
    return Response.json({ removed }, { headers: HEADERS })
  } catch (err) {
    console.error('[flags] remove', err instanceof Error ? err.message : 'error')
    return deny(500, 'Something went wrong on our side. Try again in a minute.')
  }
}
