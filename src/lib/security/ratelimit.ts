import { createHmac } from 'node:crypto'
import { sql } from '../db'

// Rate limits live in Postgres (table rate_limits, db/api.sql) because the site runs on
// serverless functions: memory is not shared between instances, so an in-memory counter
// would let a caller through once per instance. Fixed windows: a bucket gets `limit`
// hits per window, and the count starts again when the window ends.

export interface Limit {
  /** How many hits a window allows. */
  limit: number
  /** Window length in seconds. */
  windowSec: number
}

export interface LimitResult {
  ok: boolean
  limit: number
  remaining: number
  /** Seconds until the window ends. */
  resetSec: number
}

/** Every limit on the site, in one place. SECURITY-NOTES.md and /docs quote these. */
export const LIMITS = {
  /** API calls per key. */
  api: { limit: 120, windowSec: 60 },
  /** Full-size downloads per key (also counted in `api`). */
  apiDownload: { limit: 30, windowSec: 60 },
  /** Previews and posters of locked clips in the browser, per license (a grid page is about 80 of them). */
  preview: { limit: 1200, windowSec: 60 },
  /** Full-size clips in the browser, per license, a minute. One budget for single downloads and zips: a zip of 80 clips counts 80. */
  browserDownload: { limit: 300, windowSec: 60 },
  /** Full-size clips in the browser, per license, a day (UTC). Same shared budget. The library is about 1,330 clips, so this is three full passes. */
  browserDownloadDay: { limit: 4000, windowSec: 86400 },
  /** Well-formed but unknown API keys, per IP address. */
  apiBadKey: { limit: 20, windowSec: 60 },
  /** MCP requests with no API key (the free tier: the 100 free clips only), per IP address. With a key, MCP counts in `api`. */
  mcpFree: { limit: 60, windowSec: 60 },
  /** License key attempts on /activate, per IP address. */
  activate: { limit: 10, windowSec: 600 },
  /** License key attempts on /activate, everyone together (a botnet guessing keys). */
  activateAll: { limit: 300, windowSec: 600 },
  /** Checkout sessions started, per IP address. */
  checkout: { limit: 10, windowSec: 600 },
  /** /welcome lookups of a Stripe session, per IP address. */
  welcome: { limit: 20, windowSec: 600 },
  /** API keys made or revoked, per license. */
  keyChange: { limit: 20, windowSec: 3600 },
  /** API keys made or revoked, per IP address. */
  keyChangeIp: { limit: 40, windowSec: 3600 },
  /** Sign-in codes asked for, per IP address. */
  signinRequestIp: { limit: 10, windowSec: 600 },
  /** Sign-in codes asked for, per email address. */
  signinRequestEmail: { limit: 3, windowSec: 600 },
  /** Sign-in codes asked for, per email address, per day. */
  signinRequestEmailDay: { limit: 10, windowSec: 86400 },
  /** Sign-in codes asked for, everyone together (a flood from many addresses). */
  signinRequestAll: { limit: 200, windowSec: 600 },
  /** Sign-in code tries, per IP address. */
  signinVerifyIp: { limit: 20, windowSec: 600 },
  /** Sign-in code tries, per email address. */
  signinVerifyEmail: { limit: 10, windowSec: 600 },
  /** Sign-in code tries, per email address, per day. This is the number the guessing odds rest on. */
  signinVerifyEmailDay: { limit: 20, windowSec: 86400 },
  /** License key shown on /account, per license. */
  keyReveal: { limit: 20, windowSec: 3600 },
  /** Live call details saved, per license. */
  callDetails: { limit: 20, windowSec: 3600 },
  /** Live call details saved, per IP address. */
  callDetailsIp: { limit: 40, windowSec: 3600 },
  /** The shared call link opened (/call/join), per IP address: each one makes an unpaid Stripe session. Mail scanners open a link once or twice before the person does. */
  callJoinIp: { limit: 12, windowSec: 600 },
  /** The page after paying through the shared link (/call/done), per IP address: each look-up asks Stripe. */
  callDoneIp: { limit: 30, windowSec: 600 },
  /** "Stop these emails" confirmed, per IP address. */
  callStopIp: { limit: 20, windowSec: 600 },
  /** Calendar file of the live call, per license. */
  callIcs: { limit: 30, windowSec: 3600 },
  /** "Get an invoice" with company details (POST /api/invoice), per license. Each one can make Stripe invoices. */
  invoice: { limit: 8, windowSec: 3600 },
  /** The same, per IP address. */
  invoiceIp: { limit: 20, windowSec: 3600 },
  /** "Download invoice" links (GET /api/invoice/latest), per IP address: each one asks Stripe. */
  invoiceLinkIp: { limit: 30, windowSec: 600 },
  /** Flags saved, changed or removed (POST and DELETE /api/reactions/[id]/flag), per license. */
  flag: { limit: 60, windowSec: 600 },
  /** The same, per IP address. */
  flagIp: { limit: 120, windowSec: 600 },
} satisfies Record<string, Limit>

/** Counts one hit. Throws if the database is down: callers that guard a secret should fail closed. */
export async function hit(bucket: string, { limit, windowSec }: Limit): Promise<LimitResult> {
  const [row] = await sql<{ count: number; reset: number }[]>`
    insert into rate_limits (bucket, window_start, count)
    values (${bucket}, to_timestamp(floor(extract(epoch from now()) / ${windowSec}::int) * ${windowSec}::int), 1)
    on conflict (bucket, window_start) do update set count = rate_limits.count + 1
    returning count::int as count,
      greatest(1, ceil(extract(epoch from window_start) + ${windowSec}::int - extract(epoch from now())))::int as reset
  `
  // About one call in 200 sweeps the old windows away.
  if (Math.random() < 0.005) {
    sql`delete from rate_limits where window_start < now() - interval '1 day'`.catch(() => {})
  }
  return { ok: row.count <= limit, limit, remaining: Math.max(0, limit - row.count), resetSec: row.reset }
}

/**
 * Takes `n` out of a budget in one go (a zip of 80 clips takes 80), or takes nothing. Unlike hit(), a refused
 * call does not count, so a buyer who asks for more than is left does not lose the rest. Throws if the
 * database is down.
 */
export async function spend(bucket: string, n: number, { limit, windowSec }: Limit): Promise<LimitResult> {
  const resetSec = Math.max(1, Math.ceil(windowSec - ((Date.now() / 1000) % windowSec)))
  if (!Number.isInteger(n) || n < 1) throw new Error('spend: bad amount')
  if (n <= limit) {
    const [row] = await sql<{ count: number }[]>`
      insert into rate_limits (bucket, window_start, count)
      values (${bucket}, to_timestamp(floor(extract(epoch from now()) / ${windowSec}::int) * ${windowSec}::int), ${n}::int)
      on conflict (bucket, window_start) do update set count = rate_limits.count + excluded.count
        where rate_limits.count + excluded.count <= ${limit}::int
      returning count::int as count
    `
    if (row) return { ok: true, limit, remaining: Math.max(0, limit - row.count), resetSec }
  }
  const [used] = await sql<{ count: number }[]>`
    select count::int as count from rate_limits
    where bucket = ${bucket}
      and window_start = to_timestamp(floor(extract(epoch from now()) / ${windowSec}::int) * ${windowSec}::int)
  `
  return { ok: false, limit, remaining: Math.max(0, limit - (used?.count ?? 0)), resetSec }
}

/** Like hit(), but lets the request through when the database cannot answer (used where blocking would cost a sale). */
export async function hitOrAllow(bucket: string, limit: Limit): Promise<LimitResult> {
  try {
    return await hit(bucket, limit)
  } catch (err) {
    console.error('[ratelimit] could not count', bucket.split(':')[0], err)
    return { ok: true, limit: limit.limit, remaining: limit.limit, resetSec: limit.windowSec }
  }
}

/**
 * A stable, non-reversible tag for the caller's IP address, so raw addresses are never stored.
 * On Vercel, x-real-ip and the first x-forwarded-for entry are set by the platform, not the caller.
 */
export function clientTag(headers: Headers): string {
  const ip = headers.get('x-real-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const secret = process.env.LICENSE_COOKIE_SECRET || 'volumereel'
  return createHmac('sha256', secret).update(ip).digest('base64url').slice(0, 22)
}
