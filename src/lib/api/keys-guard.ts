import { licenseFromRequestCookies } from '../billing/license'
import { sameOrigin } from '../security/origin'
import { clientTag, hit, LIMITS } from '../security/ratelimit'

// The API keys page talks to /api/keys. Those routes are for the signed-in browser only:
// the license cookie says who, the Origin check stops other sites from using that cookie.

const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

export const keysJson = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...HEADERS, ...headers } })

export const keysError = (status: number, code: string, message: string, headers: Record<string, string> = {}) =>
  keysJson({ error: { code, message } }, status, headers)

type Guard = { ok: true; licenseKey: string } | { ok: false; response: Response }

/** `change` = the request makes or revokes a key: same-origin only, and rate limited. */
export async function guardKeys(req: Request, change: boolean): Promise<Guard> {
  if (change && !sameOrigin(req)) return { ok: false, response: keysError(403, 'forbidden', 'This request did not come from volumereel.com.') }
  const lic = await licenseFromRequestCookies()
  if (!lic) return { ok: false, response: keysError(402, 'license_required', 'API keys need an active license.') }
  if (change) {
    const [a, b] = await Promise.all([hit(`keys:${lic.key}`, LIMITS.keyChange), hit(`keysip:${clientTag(req.headers)}`, LIMITS.keyChangeIp)])
    const over = !a.ok ? a : !b.ok ? b : null
    if (over) return { ok: false, response: keysError(429, 'rate_limited', 'Too many key changes. Try again later.', { 'Retry-After': String(over.resetSec) }) }
  }
  return { ok: true, licenseKey: lic.key }
}
