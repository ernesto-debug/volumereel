import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { sql } from './db'
import { emailConfigured, sendEmail, signInCodeMail } from './email'
import { hit, LIMITS } from './security/ratelimit'

// Sign in with the email typed at Stripe checkout plus a 6-digit code sent to it.
// The code signs the browser in to that customer's ACTIVE license (the same signed
// cookie a license key gives). Table: db/signin.sql. Numbers: SECURITY-NOTES.md.
//
// Rules this file keeps:
//   - Nobody can tell from an answer whether an email has bought. An email with no
//     license gets the same answer as a buyer, and no email is sent to it.
//   - A code is 6 digits from the crypto RNG, stored only as an HMAC, good for
//     10 minutes, single use, dead after 5 wrong tries, and replaced by a newer one.
//   - Every limit is counted before the work it guards. If a counter cannot be
//     written the request is refused (hit() throws, callers catch and refuse).
//   - No email address and no code is logged or stored in clear text here.
//
// No Next.js imports on purpose, so the test script can call these functions directly.

export const CODE_TTL_MINUTES = 10
export const MAX_TRIES = 5

function secret(): Buffer {
  const s = process.env.LICENSE_COOKIE_SECRET
  if (!s || s.length < 16) throw new Error('LICENSE_COOKIE_SECRET (16+ chars) is not set')
  // A separate key for this job, derived from the cookie secret, so a sign-in hash can never double as a cookie signature.
  return createHmac('sha256', s).update('volumereel:signin:v1').digest()
}

/** Trimmed and lowercased, or null when it is not shaped like an email address. */
export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const email = input.trim().toLowerCase()
  if (email.length < 6 || email.length > 254) return null
  return /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]+\.[^\s@<>"',;.]{2,}$/.test(email) ? email : null
}

/** Six digits, or null. Spaces and dashes people type or paste are dropped. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const code = input.replace(/[\s-]/g, '')
  return /^\d{6}$/.test(code) ? code : null
}

/** What stands in for the address in login_codes and in rate-limit buckets. */
function emailTag(email: string): string {
  return createHmac('sha256', secret()).update(`email:${email}`).digest('base64url')
}

function codeHash(id: string, email: string, code: string): Buffer {
  return createHmac('sha256', secret()).update(`code:${id}:${email}:${code}`).digest()
}

/** The license an email signs in to: an active one, a lifetime license before a pack-only one, newest first. */
async function activeLicenseFor(email: string): Promise<string | null> {
  const [row] = await sql<{ key: string }[]>`
    select l.key
    from licenses l
    join customers c on c.id = l.customer_id
    where lower(c.email) = ${email} and l.status = 'active'
    order by
      exists (select 1 from purchases p where p.license_key = l.key and p.kind = 'lifetime' and p.status = 'paid') desc,
      l.activated_at desc nulls last
    limit 1
  `
  return row?.key ?? null
}

export type RequestResult =
  /** Counted and handled. `send` is the email job (null when there is nothing to send): run it AFTER answering. */
  | { status: 'ok'; send: (() => Promise<void>) | null }
  /** Not shaped like an email address. */
  | { status: 'invalid' }
  /** Over a limit. */
  | { status: 'slow' }
  /** Email is not set up on this server, so no code can be sent. */
  | { status: 'off' }

/**
 * Step 1. The caller must give the same answer for `ok` whether or not `send` is set, and must not
 * wait for `send` before answering (it talks to the mail provider, which would show in the timing).
 */
export async function requestSignInCode(emailInput: unknown, ipTag: string): Promise<RequestResult> {
  if (!emailConfigured()) return { status: 'off' }
  const email = normalizeEmail(emailInput)
  if (!email) return { status: 'invalid' }
  const tag = emailTag(email)

  // The caller's own address first, then the email, then everyone together. A caller who is over
  // an earlier limit never adds to a later counter, so one address cannot use up an email's
  // allowance or the shared ceiling once it has been stopped itself.
  if (!(await hit(`signin:ip:${ipTag}`, LIMITS.signinRequestIp)).ok) return { status: 'slow' }
  if (!(await hit(`signin:em:${tag}`, LIMITS.signinRequestEmail)).ok) return { status: 'slow' }
  if (!(await hit(`signin:emd:${tag}`, LIMITS.signinRequestEmailDay)).ok) return { status: 'slow' }
  if (!(await hit('signin:all', LIMITS.signinRequestAll)).ok) return { status: 'slow' }

  const licenseKey = await activeLicenseFor(email)
  if (!licenseKey) return { status: 'ok', send: null }

  const id = randomUUID()
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const hash = codeHash(id, email, code).toString('hex')
  // One statement: a new code kills every older one for this email, and is stored.
  await sql`
    with older as (
      update login_codes set used_at = now() where email_tag = ${tag} and used_at is null returning id
    )
    insert into login_codes (id, email_tag, license_key, code_hash, expires_at)
    values (${id}, ${tag}, ${licenseKey}, ${hash}, now() + make_interval(mins => ${CODE_TTL_MINUTES}::int))
  `
  // Now and then, clear out rows that have been dead for a day.
  if (Math.random() < 0.02) {
    sql`delete from login_codes where expires_at < now() - interval '1 day'`.catch(() => {})
  }

  const send = async () => {
    const result = await sendEmail(signInCodeMail(email, code))
    if (!result.ok) {
      // A code nobody received must not stay guessable.
      await sql`update login_codes set used_at = now() where id = ${id} and used_at is null`.catch(() => {})
      console.error('[signin] code email was not sent:', result.reason, result.status ?? '')
    }
  }
  return { status: 'ok', send }
}

export type VerifyResult = { ok: true; licenseKey: string } | { ok: false; reason: 'bad' | 'slow' }

/**
 * Step 2. `bad` covers everything that is not a match: wrong code, no code, expired, used,
 * out of tries, refunded since. The caller shows one message for all of them.
 */
export async function verifySignInCode(emailInput: unknown, codeInput: unknown, ipTag: string): Promise<VerifyResult> {
  const email = normalizeEmail(emailInput)
  const code = normalizeCode(codeInput)

  // Counted before anything is compared, also for input that cannot be right.
  if (!(await hit(`signinv:ip:${ipTag}`, LIMITS.signinVerifyIp)).ok) return { ok: false, reason: 'slow' }
  if (!email) return { ok: false, reason: 'bad' }
  const tag = emailTag(email)
  if (!(await hit(`signinv:em:${tag}`, LIMITS.signinVerifyEmail)).ok) return { ok: false, reason: 'slow' }
  if (!(await hit(`signinv:emd:${tag}`, LIMITS.signinVerifyEmailDay)).ok) return { ok: false, reason: 'slow' }
  if (!code) return { ok: false, reason: 'bad' }

  // Take one try from the newest code of this email, if it is still alive. The count goes up in
  // the same statement that reads the row, so tries sent at the same moment cannot share one.
  const [row] = await sql<{ id: string; codeHash: string; licenseKey: string }[]>`
    update login_codes set attempts = attempts + 1
    where id = (
      select id from login_codes
      where email_tag = ${tag}
      order by created_at desc
      limit 1
    )
      and used_at is null
      and expires_at > now()
      and attempts < ${MAX_TRIES}
    returning id, code_hash as "codeHash", license_key as "licenseKey"
  `
  // No live code: compare against a throwaway value anyway, so this path does the same work.
  const expected = Buffer.from(row?.codeHash ?? '00'.repeat(32), 'hex')
  const given = codeHash(row?.id ?? '00000000-0000-0000-0000-000000000000', email, code)
  const match = expected.length === given.length && timingSafeEqual(expected, given)
  if (!row || !match) return { ok: false, reason: 'bad' }

  // Single use: only the request that flips used_at gets in.
  const used = await sql`update login_codes set used_at = now() where id = ${row.id} and used_at is null returning id`
  if (!used.length) return { ok: false, reason: 'bad' }

  // The license may have been refunded since the code was sent.
  const [lic] = await sql<{ key: string }[]>`select key from licenses where key = ${row.licenseKey} and status = 'active'`
  if (!lic) return { ok: false, reason: 'bad' }
  return { ok: true, licenseKey: lic.key }
}

/** Holds an answer back until at least `ms` have passed, so fast and slow paths look the same from outside. */
export async function atLeast<T>(ms: number, work: Promise<T>): Promise<T> {
  const floor = new Promise((r) => setTimeout(r, ms))
  try {
    return await work
  } finally {
    await floor
  }
}
