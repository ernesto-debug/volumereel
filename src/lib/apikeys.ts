import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { sql } from './db'

// API keys for programs (Claude Code, scripts). A license holder makes them on /api-keys.
// vrk_live_ + 64 hex characters = 256 random bits. We keep only the SHA-256 of a key, so a
// database leak does not leak working keys, and the full key is shown once, when it is made.

export const API_KEY_PREFIX = 'vrk_live_'
export const API_KEY_RE = /^vrk_live_[0-9a-f]{64}$/
export const MAX_ACTIVE_KEYS = 5
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export interface ApiKeyRow {
  id: string
  name: string
  /** "vrk_live_" + the first 6 characters. Not enough to use the key. */
  prefix: string
  createdAt: string
  lastUsedAt: string | null
}

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex')

/** What people type as a name: printable, one line, at most 40 characters. */
export function cleanKeyName(input: unknown): string {
  const s = typeof input === 'string' ? input.replace(/[^\p{L}\p{N} ._\-()]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40) : ''
  return s || 'API key'
}

export async function listApiKeys(licenseKey: string): Promise<ApiKeyRow[]> {
  return sql<ApiKeyRow[]>`
    select id, name, prefix,
      to_char(created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt",
      to_char(last_used_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "lastUsedAt"
    from api_keys
    where license_key = ${licenseKey} and revoked_at is null
    order by created_at desc
  `
}

export type CreateResult =
  | { ok: true; secret: string; key: ApiKeyRow }
  | { ok: false; reason: 'inactive' | 'limit' }

/** Makes a key for an ACTIVE license with fewer than MAX_ACTIVE_KEYS keys. Returns the full key: this is the only time it exists in the clear. */
export async function createApiKey(licenseKey: string, name: string): Promise<CreateResult> {
  return sql.begin(async (tx): Promise<CreateResult> => {
    // Lock the license row so two requests at once cannot both pass the count below.
    const [lic] = await tx<{ status: string }[]>`select status from licenses where key = ${licenseKey} for update`
    if (!lic || lic.status !== 'active') return { ok: false, reason: 'inactive' }
    const [{ n }] = await tx<{ n: number }[]>`
      select count(*)::int as n from api_keys where license_key = ${licenseKey} and revoked_at is null
    `
    if (n >= MAX_ACTIVE_KEYS) return { ok: false, reason: 'limit' }

    const secret = API_KEY_PREFIX + randomBytes(32).toString('hex')
    const [key] = await tx<ApiKeyRow[]>`
      insert into api_keys (license_key, name, prefix, key_hash)
      values (${licenseKey}, ${name}, ${secret.slice(0, API_KEY_PREFIX.length + 6)}, ${hashKey(secret)})
      returning id, name, prefix,
        to_char(created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt",
        null::text as "lastUsedAt"
    `
    return { ok: true, secret, key }
  })
}

/** Turns a key off at once. Only the license that owns the key can do it. */
export async function revokeApiKey(licenseKey: string, id: string): Promise<boolean> {
  if (!UUID_RE.test(id)) return false
  const rows = await sql`
    update api_keys set revoked_at = now()
    where id = ${id} and license_key = ${licenseKey} and revoked_at is null
    returning id
  `
  return rows.length > 0
}

export type VerifyResult =
  | { status: 'ok'; keyId: string; licenseKey: string }
  | { status: 'invalid' } // unknown, malformed or revoked
  | { status: 'inactive' } // the key is real but its license was refunded or is not active

/** Checks a key from an Authorization header. A revoked key and a key that never existed look the same. */
export async function verifyApiKey(raw: string): Promise<VerifyResult> {
  if (!API_KEY_RE.test(raw)) return { status: 'invalid' }
  const hash = hashKey(raw)
  const [row] = await sql<{ id: string; keyHash: string; licenseKey: string; status: string }[]>`
    select k.id, k.key_hash as "keyHash", k.license_key as "licenseKey", l.status
    from api_keys k
    join licenses l on l.key = k.license_key
    where k.key_hash = ${hash} and k.revoked_at is null
  `
  if (!row) return { status: 'invalid' }
  const a = Buffer.from(row.keyHash, 'hex')
  const b = Buffer.from(hash, 'hex')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { status: 'invalid' }
  if (row.status !== 'active') return { status: 'inactive' }
  return { status: 'ok', keyId: row.id, licenseKey: row.licenseKey }
}

/** "Last used" on the keys page. Written at most once a minute per key. */
export async function touchApiKey(id: string): Promise<void> {
  await sql`
    update api_keys set last_used_at = now()
    where id = ${id} and (last_used_at is null or last_used_at < now() - interval '1 minute')
  `
}
