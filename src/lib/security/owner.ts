import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// Who the owner is. There was no admin or owner role before the flag review page (/owner/flags), so this is the
// smallest one that reuses the existing sign-in: the owner is a browser signed in to one of the owner's own
// licenses, the same signed `vr_license` cookie every buyer has (from /signin or /activate).
//
// OWNER_LICENSE_SHA256 = comma-separated hex SHA-256 of the owner's license key(s). Only a hash is kept in the
// environment, not the key. Unset or empty means nobody is the owner: the owner page and its API answer 404 to
// everyone. Make the value with:  printf %s 'VR-XXXX-XXXX-XXXX' | shasum -a 256
//
// It is tied to a license key and not to an email on purpose: the email on a license is whatever was typed at Stripe
// checkout, so anyone could buy a license with the owner's email address. Nobody can make a license with the
// owner's key.
//
// No database and no Next.js imports here: src/proxy.ts uses this too.

const HEX64 = /^[0-9a-f]{64}$/
const KEY_RE = /^VR-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/

function ownerHashes(): Buffer[] {
  return (process.env.OWNER_LICENSE_SHA256 ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => HEX64.test(s))
    .map((s) => Buffer.from(s, 'hex'))
}

/** True when this license key is one of the owner's. Says nothing else about the key. */
export function isOwnerKey(key: string | null | undefined): boolean {
  if (!key) return false
  const hashes = ownerHashes()
  if (!hashes.length) return false
  const h = createHash('sha256').update(key).digest()
  let hit = false
  for (const o of hashes) hit = timingSafeEqual(o, h) || hit
  return hit
}

/**
 * For src/proxy.ts only: true when a `vr_license` cookie value is signed by us AND names an owner key. This is the
 * same signature check as verifyLicenseCookie() in src/lib/billing/license.ts, repeated here because the proxy must
 * not load that file (it pulls in the database client). If the two ever differ, this one fails closed (the owner
 * gets a 404) and never lets anyone else in. It does not look at the database: the page checks the license is
 * active with isOwnerRequest() (./owner-session.ts).
 */
export function cookieIsOwner(value: string | null | undefined): boolean {
  if (!value) return false
  const dot = value.lastIndexOf('.')
  if (dot < 0) return false
  const key = value.slice(0, dot)
  const secret = process.env.LICENSE_COOKIE_SECRET
  if (!KEY_RE.test(key) || !secret || secret.length < 16 || !isOwnerKey(key)) return false
  const given = Buffer.from(value.slice(dot + 1))
  const expected = Buffer.from(createHmac('sha256', secret).update(key).digest('base64url'))
  return given.length === expected.length && timingSafeEqual(given, expected)
}
