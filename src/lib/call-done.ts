import type Stripe from 'stripe'
import { CHECKOUT_APP_TAG, isPaid } from './billing/fulfill'

// Which Stripe sessions the page after the shared call link (/call/done) accepts. Pure, so it can be tested
// with made-up sessions: the page and the calendar route both go through these two functions.

/** Shaped like a Checkout session id. Anything else is never sent to Stripe. */
export function looksLikeSessionId(v: unknown): v is string {
  return typeof v === 'string' && /^cs_[A-Za-z0-9_]{10,255}$/.test(v)
}

/**
 * 'ok'       ours, a live call add-on, and paid
 * 'pending'  ours and a call add-on, finished but the money has not cleared yet
 * 'none'     anything else: another product, another app, unpaid, expired
 */
export function callSessionState(session: Pick<Stripe.Checkout.Session, 'status' | 'payment_status' | 'metadata'> | null | undefined): 'ok' | 'pending' | 'none' {
  const meta = session?.metadata ?? {}
  if (!session || meta.app !== CHECKOUT_APP_TAG || meta.kind !== 'call_addon') return 'none'
  if (isPaid(session as Stripe.Checkout.Session)) return 'ok'
  return session.status === 'complete' ? 'pending' : 'none'
}
