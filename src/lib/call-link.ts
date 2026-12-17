import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

// The one personal link in the live call email: /call/stop?t=<token> (stop these emails). A token names one
// license without showing its key: AES-256-GCM over { license key, purpose, expiry }, with a secret used for
// nothing else (env CALL_LINK_SECRET, 32 random bytes in base64). It is NOT the license cookie secret, and a
// token is never a way to sign in, to pay, or to see anything: all it can do is add its owner's address to
// the opt-out list.
//
// token = base64url( iv[12] | ciphertext | tag[16] )
//
// No imports from this project and no Next.js on purpose: the site and private/call-offer-email.mjs both use
// this exact file, so a link the script writes is a link the site can read.

export type LinkPurpose = 'stop'

const AAD = Buffer.from('volumereel:call-link:v1')
const KEY_RE = /^VR-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/
/** A real token is about 120 characters. Anything much longer is not one, and is not worth decoding. */
const MAX_TOKEN_CHARS = 400

/** The 32-byte key, or null when the secret is missing or not 32 bytes of base64. */
export function linkKey(secret: string | undefined | null): Buffer | null {
  const s = secret?.trim()
  if (!s) return null
  try {
    const key = Buffer.from(s, 'base64')
    return key.length === 32 ? key : null
  } catch {
    return null
  }
}

/** A token for one license and one purpose, good until `expiresAtMs`. Throws if the secret is unusable. */
export function makeLinkToken(secret: string | undefined | null, licenseKey: string, purpose: LinkPurpose, expiresAtMs: number): string {
  const key = linkKey(secret)
  if (!key) throw new Error('CALL_LINK_SECRET must be 32 random bytes in base64')
  if (!KEY_RE.test(licenseKey)) throw new Error('not a license key')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(AAD)
  const body = Buffer.concat([cipher.update(JSON.stringify({ k: licenseKey, p: purpose, e: Math.floor(expiresAtMs / 1000) }), 'utf8'), cipher.final()])
  return Buffer.concat([iv, body, cipher.getAuthTag()]).toString('base64url')
}

/**
 * The license key inside a token, or null. Null covers everything that is not a live token for this purpose:
 * no secret, not a token, changed in any way, made with another secret, made for another purpose, or expired.
 */
export function readLinkToken(secret: string | undefined | null, token: unknown, purpose: LinkPurpose, nowMs: number = Date.now()): string | null {
  const key = linkKey(secret)
  if (!key || typeof token !== 'string' || token.length < 40 || token.length > MAX_TOKEN_CHARS || !/^[A-Za-z0-9_-]+$/.test(token)) return null
  try {
    const raw = Buffer.from(token, 'base64url')
    if (raw.length < 12 + 16 + 2) return null
    const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12))
    decipher.setAAD(AAD)
    decipher.setAuthTag(raw.subarray(raw.length - 16))
    const text = Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString('utf8')
    const o = JSON.parse(text) as { k?: unknown; p?: unknown; e?: unknown }
    if (o.p !== purpose || typeof o.k !== 'string' || !KEY_RE.test(o.k)) return null
    if (typeof o.e !== 'number' || !Number.isFinite(o.e) || nowMs >= o.e * 1000) return null
    return o.k
  } catch {
    return null // the tag did not verify, or it was never one of ours
  }
}
