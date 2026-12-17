import { createHash, timingSafeEqual } from 'node:crypto'

// Ties a Stripe Checkout session to the browser that started it (see src/app/(site)/welcome/route.ts).
// POST /api/checkout puts a random value in this cookie and its SHA-256 in the session's metadata.
// After paying, /welcome signs the browser in only if it still holds the matching cookie.

export const CHECKOUT_CLAIM_COOKIE = 'vr_checkout'
/** How long after a checkout was started its success link can still sign the browser in. */
export const CLAIM_WINDOW_SEC = 2 * 60 * 60
/** 16 random bytes as base64url. */
export const CLAIM_NONCE_RE = /^[A-Za-z0-9_-]{22}$/

/** True when this browser's cookie value is the one whose SHA-256 was stored in the Stripe session at checkout. */
export function nonceMatches(nonce: string | undefined, claim: string | undefined): boolean {
  if (!nonce || !claim || !CLAIM_NONCE_RE.test(nonce) || !/^[0-9a-f]{64}$/.test(claim)) return false
  const mine = createHash('sha256').update(nonce).digest()
  return timingSafeEqual(mine, Buffer.from(claim, 'hex'))
}

export type PaidTarget = '/reactions?welcome=1' | '/call/seat?welcome=1' | '/signin?paid=yes' | '/signin?paid=call&next=/account'

/**
 * Where a PAID, fulfilled session lands. `claimed` = this is the browser that started the checkout, in time
 * (it gets the license cookie). Any other browser is never signed in: it is told the payment went through,
 * and for the live call that the seat is theirs and the details are in their email, then asked to sign in.
 */
export function paidTarget(call: boolean, claimed: boolean): PaidTarget {
  if (claimed) return call ? '/call/seat?welcome=1' : '/reactions?welcome=1'
  return call ? '/signin?paid=call&next=/account' : '/signin?paid=yes'
}
