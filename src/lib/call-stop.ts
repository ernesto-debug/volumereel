import type postgres from 'postgres'
import { licenseForCheckout } from './billing/license'
import { readLinkToken } from './call-link'
import { sql } from './db'

// "Stop these emails": the personal link at the bottom of the live call email (/call/stop?t=...).
// Table email_optouts (db/optouts.sql). private/call-offer-email.mjs skips every address in it.

type Db = postgres.ISql

/** Is this a live stop token, and which address does it stand for (the email on file for its license, lowercased). */
export async function emailForStopToken(token: unknown, secret: string | undefined | null, db: Db = sql, now: number = Date.now()): Promise<{ valid: boolean; email: string | null }> {
  const key = readLinkToken(secret, token, 'stop', now)
  if (!key) return { valid: false, email: null }
  const lic = await licenseForCheckout(key, db)
  return { valid: true, email: lic?.email?.trim().toLowerCase() || null }
}

/** Records that this address wants no more emails like the call offer. Safe to repeat. */
export async function recordOptOut(email: string, source: string, db: Db = sql): Promise<void> {
  await db`insert into email_optouts (email, source) values (${email.trim().toLowerCase()}, ${source}) on conflict (email) do nothing`
}
