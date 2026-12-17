import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { cache } from 'react'
import { cookies } from 'next/headers'
import type postgres from 'postgres'
import { sql } from '../db'
import { BillingNotConfigured } from './stripe'

// A license key is the credential behind every account. Buyers do not need to see it: paying
// signs the browser in (/welcome), and they come back with their email and a one-time code
// (/signin, src/lib/signin.ts). Both set the signed cookie below. The key itself still works
// at /activate and is shown on /account.
// VR- plus 12 Crockford base32 characters = 60 random bits: unguessable, and
// easy to read off a receipt (no I, L, O or U).

export const LICENSE_COOKIE = 'vr_license'
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60 // the most browsers keep a cookie
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const KEY_RE = /^VR-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/

export type LicenseStatus = 'pending' | 'active' | 'refunded'

export interface License {
  key: string
  status: LicenseStatus
  activatedAt: string | null
  email: string | null
  /** Owns the lifetime license (a paid, unrefunded lifetime purchase). */
  lifetime: boolean
  /** Slugs of the reaction packs this key owns. */
  packs: string[]
}

/** What getCurrentLicense() returns: only ever an active key. */
export type CurrentLicense = License & { status: 'active' }

type Db = postgres.ISql

export function newLicenseKey(): string {
  const bytes = randomBytes(12)
  let body = ''
  for (let i = 0; i < 12; i++) body += ALPHABET[bytes[i] & 31] // 32 symbols, so no modulo bias
  return `VR-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`
}

/** Accepts what people paste: any case, spaces, missing dashes, O for 0, I/L for 1. */
export function normalizeLicenseKey(input: unknown): string | null {
  if (typeof input !== 'string') return null
  let s = input.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (s.length === 14 && s.startsWith('VR')) s = s.slice(2)
  if (s.length !== 12) return null
  s = s.replace(/O/g, '0').replace(/[IL]/g, '1')
  const key = `VR-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
  return KEY_RE.test(key) ? key : null
}

/** A fresh key, stored as pending until Stripe says the payment went through. */
export async function createPendingLicense(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const key = newLicenseKey()
    const rows = await sql`
      insert into licenses (key, status) values (${key}, 'pending')
      on conflict (key) do nothing
      returning key
    `
    if (rows.length) return key
  }
  throw new Error('Could not create a unique license key')
}

/** Turns a key on after a paid purchase. Also re-opens a key whose earlier purchases were all refunded. */
export async function activateLicense(db: Db, key: string, customerId: number | null): Promise<void> {
  await db`
    insert into licenses (key, customer_id, status, activated_at)
    values (${key}, ${customerId}, 'active', now())
    on conflict (key) do update set
      status = 'active',
      activated_at = coalesce(licenses.activated_at, now()),
      customer_id = coalesce(licenses.customer_id, excluded.customer_id)
  `
}

interface LicenseRow extends License {
  stripeCustomerId: string | null
}

function toLicense(r: LicenseRow): License {
  return { key: r.key, status: r.status, activatedAt: r.activatedAt, email: r.email, lifetime: r.lifetime, packs: r.packs }
}

async function findLicense(key: string, db: Db = sql): Promise<LicenseRow | null> {
  const [row] = await db<LicenseRow[]>`
    select
      l.key,
      l.status,
      l.activated_at::text as "activatedAt",
      c.email,
      c.stripe_customer_id as "stripeCustomerId",
      exists (
        select 1 from purchases p
        where p.license_key = l.key and p.kind = 'lifetime' and p.status = 'paid'
      ) as lifetime,
      coalesce((
        select array_agg(distinct k.slug order by k.slug)
        from purchases p join packs k on k.id = p.pack_id
        where p.license_key = l.key and p.kind = 'pack' and p.status = 'paid'
      ), '{}') as packs
    from licenses l
    left join customers c on c.id = l.customer_id
    where l.key = ${key}
  `
  return row ?? null
}

/**
 * A license by its exact key, any status, with its Stripe customer: for starting a checkout on behalf of a key the
 * server already trusts (the personal link in the call email). Never call it with a key the browser typed.
 */
export async function licenseForCheckout(key: string, db: Db = sql): Promise<(License & { stripeCustomerId: string | null }) | null> {
  return KEY_RE.test(key) ? findLicense(key, db) : null
}

/** Any key, any status. Use getCurrentLicense() to read the visitor's own. */
export async function lookupLicense(input: string): Promise<License | null> {
  const key = normalizeLicenseKey(input)
  if (!key) return null
  const row = await findLicense(key)
  return row ? toLicense(row) : null
}

// ---- the signed cookie -------------------------------------------------

function cookieSecret(): string {
  const s = process.env.LICENSE_COOKIE_SECRET
  if (!s || s.length < 16) throw new BillingNotConfigured('LICENSE_COOKIE_SECRET (16+ chars)')
  return s
}

function sign(key: string): string {
  return createHmac('sha256', cookieSecret()).update(key).digest('base64url')
}

export function licenseCookieValue(key: string): string {
  return `${key}.${sign(key)}`
}

/** The key inside a cookie value, or null if it is missing, malformed or not signed by us. */
export function verifyLicenseCookie(value: string | undefined | null): string | null {
  if (!value) return null
  const dot = value.lastIndexOf('.')
  if (dot < 0) return null
  const key = value.slice(0, dot)
  if (!KEY_RE.test(key)) return null
  try {
    const given = Buffer.from(value.slice(dot + 1))
    const expected = Buffer.from(sign(key))
    return given.length === expected.length && timingSafeEqual(given, expected) ? key : null
  } catch {
    return null // no secret configured: nobody is signed in
  }
}

/** Only works in a Server Action or Route Handler (cookies can't be set while rendering). */
export async function setLicenseCookie(key: string): Promise<void> {
  const store = await cookies()
  store.set(LICENSE_COOKIE, licenseCookieValue(key), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE,
  })
}

export async function clearLicenseCookie(): Promise<void> {
  const store = await cookies()
  store.delete(LICENSE_COOKIE)
}

/** The visitor's active license plus their Stripe customer, for checkout. Not memoized. */
export async function licenseFromRequestCookies(): Promise<(CurrentLicense & { stripeCustomerId: string | null }) | null> {
  const key = verifyLicenseCookie((await cookies()).get(LICENSE_COOKIE)?.value)
  if (!key) return null
  const row = await findLicense(key)
  return row && row.status === 'active' ? (row as CurrentLicense & { stripeCustomerId: string | null }) : null
}

/**
 * The visitor's license, or null. Reads cookies, so with Cache Components the
 * component that calls it must render inside <Suspense> (and outside any
 * 'use cache' scope). A refunded key reads as null. Memoized per request.
 */
export const getCurrentLicense = cache(async (): Promise<CurrentLicense | null> => {
  const row = await licenseFromRequestCookies()
  return row ? (toLicense(row) as CurrentLicense) : null
})
