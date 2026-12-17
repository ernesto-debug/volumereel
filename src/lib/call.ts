import { createHash } from 'node:crypto'
import type postgres from 'postgres'
import { sql } from './db'
import { CALL_PLAN, callAddonOpen, callPlanOpen, type CallWay } from './call-plan'

// The live group call, server side: who has a seat (table call_signups, db/call.sql), how many seats
// are left, and the details a registered buyer can add. Server only: this file reads the join link.
//
// Rules this file keeps:
//   - A seat exists only because fulfilment wrote it after Stripe said the payment went through.
//     Nothing here registers anyone on the browser's word.
//   - Seats are counted from real rows every time. No offset, no padding. If the count cannot be read,
//     callers get null and show nothing.
//   - What a buyer types is stored as plain text, length-capped, with control characters removed.
//
// No Next.js imports on purpose, so the test script can call these functions directly.

type Db = postgres.ISql

export interface CallSignup {
  source: 'plan' | 'addon'
  name: string | null
  appName: string | null
  appUrl: string | null
  question: string | null
  registeredAt: string
  detailsAt: string | null
}

/** The seat of this license, or null. A refunded seat reads as null. */
export async function getCallSignup(licenseKey: string, db: Db = sql): Promise<CallSignup | null> {
  const [row] = await db<CallSignup[]>`
    select source, name, app_name as "appName", app_url as "appUrl", question,
           registered_at::text as "registeredAt", details_at::text as "detailsAt"
    from call_signups
    where license_key = ${licenseKey} and status = 'registered'
  `
  return row ?? null
}

/** Seats taken right now: every registration that has not been refunded. Throws if the database cannot answer. */
export async function callSeatsTaken(db: Db = sql): Promise<number> {
  const [row] = await db<{ taken: number }[]>`select count(*)::int as taken from call_signups where status = 'registered'`
  return row.taken
}

export interface CallOffer {
  /** The call can be bought this way right now: its switch is on, the call has not started, and a seat is free. */
  open: boolean
  /** Seats left, counted from the table. null when this way is switched off or the count could not be read. */
  seatsLeft: number | null
  /** Why it is not open. 'unknown' = the seats could not be counted. */
  reason: 'off' | 'full' | 'unknown' | null
}

/**
 * Is the call on sale this way ('plan' = the Lifetime + group call plan, 'addon' = the add-on for existing buyers),
 * and how many seats are left. Both ways draw on the same seats. Never throws.
 * When the seats cannot be counted the answer is "not open": the checkout route refuses rather than oversell.
 */
export async function callOffer(way: CallWay, db: Db = sql, now: number = Date.now()): Promise<CallOffer> {
  if (!(way === 'plan' ? callPlanOpen(now) : callAddonOpen(now))) return { open: false, seatsLeft: null, reason: 'off' }
  try {
    const left = Math.max(0, CALL_PLAN.seats - (await callSeatsTaken(db)))
    return left > 0 ? { open: true, seatsLeft: left, reason: null } : { open: false, seatsLeft: 0, reason: 'full' }
  } catch (err) {
    console.error('[call] could not count seats', err instanceof Error ? err.message : 'error')
    return { open: false, seatsLeft: null, reason: 'unknown' }
  }
}

export interface Registration {
  licenseKey: string
  email: string | null
  source: 'plan' | 'addon'
  stripeSessionId: string
  stripePaymentIntent: string | null
  amountCents: number | null
}

/**
 * Gives a license its seat. Call it inside the fulfilment transaction.
 * Returns created=false when nothing was written: the same session again (a replay), or a license that
 * already holds a seat from another payment. A seat that was refunded is given back by a NEW payment only,
 * so replaying the refunded session never re-registers.
 * `seatsTaken` is the count after this registration, so the caller can report an overbooking.
 */
export async function registerForCall(tx: Db, r: Registration): Promise<{ created: boolean; seatsTaken: number }> {
  const rows = await tx`
    insert into call_signups (license_key, email, source, stripe_session_id, stripe_payment_intent, amount_cents)
    values (${r.licenseKey}, ${r.email}, ${r.source}, ${r.stripeSessionId}, ${r.stripePaymentIntent}, ${r.amountCents})
    on conflict (license_key) do update set
      status = 'registered',
      source = excluded.source,
      email = coalesce(excluded.email, call_signups.email),
      stripe_session_id = excluded.stripe_session_id,
      stripe_payment_intent = excluded.stripe_payment_intent,
      amount_cents = excluded.amount_cents,
      registered_at = now(),
      refunded_at = null
    where call_signups.status = 'refunded' and call_signups.stripe_session_id <> excluded.stripe_session_id
    returning id
  `
  return { created: rows.length > 0, seatsTaken: await callSeatsTaken(tx) }
}

/**
 * The key of a seat that belongs to no license: someone paid for the call through the shared link with an email
 * that has no VolumeReel license. It is a hash of that email (so the same email cannot hold two seats) behind a
 * prefix that no license key can have. License keys are VR-XXXX-XXXX-XXXX and everything that reads a license
 * checks that shape, so this key can never be signed into a cookie that verifies, never matches a licenses row,
 * and never unlocks anything.
 */
export function noLicenseSeatKey(email: string | null, stripeSessionId: string): string {
  const basis = email ? `email:${email.trim().toLowerCase()}` : `session:${stripeSessionId}`
  return noLicenseSeatKey.PREFIX + createHash('sha256').update(basis).digest('hex').slice(0, 32)
}
noLicenseSeatKey.PREFIX = 'NOLICENSE-'

/**
 * Which seat a shared-link payment belongs to: the active lifetime license of the email paid with, or a
 * no-license seat. When the email has several such licenses, the one that already has a seat comes first
 * (so a second payment is seen as a double payment, not as a second seat), then the newest.
 */
export async function seatKeyForEmail(tx: Db, email: string | null, stripeSessionId: string): Promise<string> {
  if (email) {
    const [row] = await tx<{ key: string }[]>`
      select l.key
      from licenses l
      join customers c on c.id = l.customer_id
      where lower(c.email) = ${email.trim().toLowerCase()} and l.status = 'active'
        and exists (select 1 from purchases p where p.license_key = l.key and p.kind = 'lifetime' and p.status = 'paid')
      order by
        exists (select 1 from call_signups s where s.license_key = l.key and s.status = 'registered') desc,
        l.activated_at desc nulls last
      limit 1
    `
    if (row) return row.key
  }
  return noLicenseSeatKey(email, stripeSessionId)
}

/** A payment for a seat that was already taken. Kept so it can be found and refunded (private/call-list.mjs). */
export async function recordExtraCallPayment(tx: Db, p: { stripeSessionId: string; stripePaymentIntent: string | null; seatKey: string; email: string | null; amountCents: number }): Promise<void> {
  await tx`
    insert into call_extra_payments (stripe_session_id, stripe_payment_intent, seat_key, email, amount_cents)
    values (${p.stripeSessionId}, ${p.stripePaymentIntent}, ${p.seatKey}, ${p.email}, ${p.amountCents})
    on conflict (stripe_session_id) do nothing
  `
}

/** A refunded payment gives its seat back. Returns how many seats were freed. */
export async function unregisterByPaymentIntent(tx: Db, paymentIntent: string): Promise<number> {
  const rows = await tx`
    update call_signups set status = 'refunded', refunded_at = now()
    where stripe_payment_intent = ${paymentIntent} and status = 'registered'
    returning id
  `
  return rows.length
}

// ---- the details a registered buyer adds ---------------------------------

export const DETAIL_LIMITS = { name: 80, appName: 80, appUrl: 200, question: 600 } as const

export interface CallDetails {
  name: string | null
  appName: string | null
  appUrl: string | null
  question: string | null
}

// Control characters (C0, DEL, C1) and the two Unicode line separators. Built from strings so this file holds no raw control characters.
const CONTROL = new RegExp('[\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029]', 'g')
const CONTROL_KEEP_NEWLINE = new RegExp('[\\u0000-\\u0009\\u000B-\\u001F\\u007F-\\u009F\\u2028\\u2029]', 'g')

/** One line of plain text: control characters and line breaks become spaces, runs of spaces collapse. */
function oneLine(v: string): string {
  return v.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim()
}

/** Plain text that may keep its line breaks (the question). */
function someLines(v: string): string {
  return v
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_KEEP_NEWLINE, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** An http(s) address, or null. "myapp.com" is read as https://myapp.com. Never javascript:, data: or anything else. */
function cleanUrl(v: string): string | null | undefined {
  const s = oneLine(v)
  if (!s) return null
  if (/\s/.test(s)) return undefined
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined
    if (u.username || u.password || !u.hostname.includes('.')) return undefined
    return u.href
  } catch {
    return undefined
  }
}

export type DetailsResult = { ok: true; details: CallDetails } | { ok: false; error: string }

/**
 * Checks what the form sent. Every field is optional; a field that is too long or the wrong type is refused
 * (not cut), so nothing is stored that the buyer did not see accepted.
 */
export function validateCallDetails(input: unknown): DetailsResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'Bad request.' }
  const o = input as Record<string, unknown>
  const text = (v: unknown): string | null => (v == null ? '' : typeof v === 'string' ? v : null)
  const name = text(o.name)
  const appName = text(o.appName)
  const appUrlRaw = text(o.appUrl)
  const question = text(o.question)
  if (name == null || appName == null || appUrlRaw == null || question == null) return { ok: false, error: 'Bad request.' }
  // Raw length first, so a huge value is refused before any work is done on it.
  if (name.length > 400 || appName.length > 400 || appUrlRaw.length > 1000 || question.length > 4000) return { ok: false, error: 'That is too long.' }

  const n = oneLine(name)
  const a = oneLine(appName)
  const q = someLines(question)
  if (n.length > DETAIL_LIMITS.name) return { ok: false, error: `Keep your name under ${DETAIL_LIMITS.name} characters.` }
  if (a.length > DETAIL_LIMITS.appName) return { ok: false, error: `Keep the app name under ${DETAIL_LIMITS.appName} characters.` }
  if (q.length > DETAIL_LIMITS.question) return { ok: false, error: `Keep the question under ${DETAIL_LIMITS.question} characters.` }
  const u = cleanUrl(appUrlRaw)
  if (u === undefined) return { ok: false, error: 'That app link does not look right. Use a link like https://yourapp.com' }
  if (u && u.length > DETAIL_LIMITS.appUrl) return { ok: false, error: `Keep the app link under ${DETAIL_LIMITS.appUrl} characters.` }
  return { ok: true, details: { name: n || null, appName: a || null, appUrl: u, question: q || null } }
}

/** Saves the details on this license's own seat. False when the license has no seat. */
export async function saveCallDetails(licenseKey: string, d: CallDetails, db: Db = sql): Promise<boolean> {
  const rows = await db`
    update call_signups
    set name = ${d.name}, app_name = ${d.appName}, app_url = ${d.appUrl}, question = ${d.question}, details_at = now()
    where license_key = ${licenseKey} and status = 'registered'
    returning id
  `
  return rows.length > 0
}

// ---- the join link ---------------------------------------------------------

/**
 * The link to join the call (env CALL_JOIN_URL), or null until it is set. Only ever read on the server and only
 * ever shown to a registered buyer. An https address or nothing.
 */
export function callJoinUrl(): string | null {
  const raw = process.env.CALL_JOIN_URL?.trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}
