import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { sql } from '../db'
import { SITE } from '../site'

// Short-lived download links for the MCP tool download_reaction.
//
// A link points at the existing license-checked route /api/reactions/<id>/download with ?t=<token>. The token is
//   <expires unix s>.<api key id>.<nonce>.<HMAC-SHA256>
// signed with a key derived from LICENSE_COOKIE_SECRET (no new secret). The MAC covers the clip id, the API key id,
// the expiry and the nonce, so a token cannot be moved to another clip, another key or a later time.
// When the link is used the route checks, in this order: the MAC and the expiry (no database), then that the API key
// is not revoked and its license is still active, then the license's download budget, then that the nonce was never
// used before (one use per link). Only then is the original streamed. No storage URL ever leaves the server.

export const LINK_TTL_SEC = 600
const TOKEN_RE = /^(\d{10})\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/

function linkKey(): Buffer {
  const s = process.env.LICENSE_COOKIE_SECRET
  if (!s || s.length < 16) throw new Error('LICENSE_COOKIE_SECRET is not set')
  return createHmac('sha256', s).update('volumereel mcp download link v1').digest()
}

const mac = (clipId: string, keyId: string, exp: number, nonce: string) =>
  createHmac('sha256', linkKey()).update(`dl|${clipId}|${keyId}|${exp}|${nonce}`).digest('base64url')

/** A link for one clip and one API key, good for LINK_TTL_SEC seconds and one download. */
export function mintDownloadLink(clipId: string, keyId: string): { url: string; expiresAt: Date } {
  const exp = Math.floor(Date.now() / 1000) + LINK_TTL_SEC
  const nonce = randomBytes(16).toString('base64url')
  const token = `${exp}.${keyId}.${nonce}.${mac(clipId, keyId, exp, nonce)}`
  return { url: `${SITE}/api/reactions/${clipId}/download?t=${token}`, expiresAt: new Date(exp * 1000) }
}

export type LinkCheck =
  | { ok: true; keyId: string; licenseKey: string; nonce: string; exp: number }
  | { ok: false; status: 403 | 410; error: string }

const BAD = { ok: false, status: 403, error: 'This download link is not valid. Ask for a new one with download_reaction.' } as const

/** Everything except the one-use mark. `clipId` must be the id from the path, already found in the library. */
export async function checkDownloadToken(token: string, clipId: string): Promise<LinkCheck> {
  const m = TOKEN_RE.exec(token)
  if (!m) return BAD
  const [, expRaw, keyId, nonce, sig] = m
  const exp = Number(expRaw)
  const want = Buffer.from(mac(clipId, keyId, exp, nonce))
  const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return BAD
  if (exp <= Math.floor(Date.now() / 1000)) {
    return { ok: false, status: 410, error: 'This download link expired. Ask for a new one with download_reaction.' }
  }
  // The key and its license are looked up again now, so a revoke or a refund after the link was made still stops it.
  const [row] = await sql<{ licenseKey: string; revoked: boolean; status: string }[]>`
    select k.license_key as "licenseKey", (k.revoked_at is not null) as revoked, l.status
    from api_keys k join licenses l on l.key = k.license_key
    where k.id = ${keyId}
  `
  if (!row || row.revoked) return { ok: false, status: 403, error: 'The API key behind this link was revoked.' }
  if (row.status !== 'active') return { ok: false, status: 403, error: 'The license behind this link is not active.' }
  return { ok: true, keyId, licenseKey: row.licenseKey, nonce, exp }
}

/**
 * Marks the link used. True the first time, false ever after. Stored as one row in rate_limits (bucket = a hash of the
 * nonce, window_start = the link's expiry), so the app's usual sweep deletes it a day after the link is dead.
 */
export async function spendDownloadToken(nonce: string, exp: number): Promise<boolean> {
  const bucket = `mcpdl:${createHash('sha256').update(nonce).digest('hex').slice(0, 32)}`
  const rows = await sql`
    insert into rate_limits (bucket, window_start, count)
    values (${bucket}, to_timestamp(${exp}::bigint), 1)
    on conflict do nothing
    returning 1
  `
  return rows.length === 1
}
