import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { LICENSE_COOKIE, licenseFromRequestCookies, verifyLicenseCookie } from '@/lib/billing/license'

// GET /api/me -> { licensed: boolean }. Nothing else, ever: no key, no email.
// The marketing pages are static, so the header and the buy buttons ask this once in the browser
// to know whether to say "Open library" instead of "Get VolumeReel".
// A request without a cookie we signed is answered without touching the database.

const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' }

export async function GET() {
  await connection() // request time only: never prerendered, never cached
  let licensed = false
  try {
    if (verifyLicenseCookie((await cookies()).get(LICENSE_COOKIE)?.value)) {
      licensed = Boolean(await licenseFromRequestCookies())
    }
  } catch (err) {
    console.error('[api/me]', err instanceof Error ? err.message : 'error')
  }
  return Response.json({ licensed }, { headers: HEADERS })
}
