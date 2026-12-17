import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { getCurrentLicense, LICENSE_COOKIE, verifyLicenseCookie } from '@/lib/billing/license'
import { myOpenFlags } from '@/lib/flags'

// GET /api/flags -> { flags: [{ id, reason, note, updatedAt }] }: the open flags of the visitor's own license, so the
// library can show which clips they already flagged. Text only. A request without a cookie we signed is answered 402
// without touching the database; a refunded or unknown license is 402 too.

const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' }
const locked = () => Response.json({ error: 'Flags need a license. Sign in at /signin.' }, { status: 402, headers: HEADERS })

export async function GET() {
  await connection() // request time only: never prerendered, never cached
  if (!verifyLicenseCookie((await cookies()).get(LICENSE_COOKIE)?.value)) return locked()
  try {
    const lic = await getCurrentLicense()
    if (!lic) return locked()
    return Response.json({ flags: await myOpenFlags(lic.key) }, { headers: HEADERS })
  } catch (err) {
    console.error('[flags] list', err instanceof Error ? err.message : 'error')
    return Response.json({ error: 'Something went wrong on our side.' }, { status: 500, headers: HEADERS })
  }
}
