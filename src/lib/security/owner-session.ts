import 'server-only'
import { cookies } from 'next/headers'
import { getCurrentLicense, LICENSE_COOKIE, verifyLicenseCookie } from '../billing/license'
import { isOwnerKey } from './owner'

/**
 * True only for the owner's browser: a license cookie we signed, for a key on the owner list (OWNER_LICENSE_SHA256,
 * see ./owner.ts), whose license is active in the database right now. Strangers are turned away before the database
 * is asked. Reads cookies, so call it at request time (a route handler, or a component inside <Suspense>).
 */
export async function isOwnerRequest(): Promise<boolean> {
  const key = verifyLicenseCookie((await cookies()).get(LICENSE_COOKIE)?.value)
  if (!key || !isOwnerKey(key)) return false
  const lic = await getCurrentLicense()
  return Boolean(lic && isOwnerKey(lic.key))
}
