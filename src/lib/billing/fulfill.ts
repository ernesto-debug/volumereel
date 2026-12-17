import type Stripe from 'stripe'
import type postgres from 'postgres'
import { sql } from '../db'
import { callJoinUrl, noLicenseSeatKey, recordExtraCallPayment, registerForCall, seatKeyForEmail, unregisterByPaymentIntent } from '../call'
import { CALL_PLAN } from '../call-plan'
import { purchaseMail, type PurchaseMailKind } from '../call-mail'
import { sendEmail, type Mail, type SendResult } from '../email'
import { activateLicense } from './license'
import { idOf } from './stripe'

// Fulfillment, shared by the webhook and the /welcome page so whichever lands
// first does the work. Idempotent on the Checkout session id: a replayed event
// never re-activates a key that was refunded since.
//
// Three things can be paid for (metadata.kind, set by POST /api/checkout, never by the browser):
//   lifetime    a row in purchases and an active license. With metadata.plan = 'call' it also takes a seat
//               on the live call (table call_signups), in the same transaction.
//   pack        a row in purchases.
//   call_addon  a seat on the live call. It writes call_signups ONLY:
//               no purchases row (so it is never a sale on the price ladder) and no change to the license.
//
//               Bought from the site by a signed-in buyer, the session names their license (metadata.license_key).
//               Bought through the shared link (metadata.source = 'shared_link', no license_key), the seat goes to
//               the active lifetime license of the email paid with, or, when there is none, to a seat with no
//               license at all (a key that can never be a license key: it signs nobody in and unlocks nothing).
//               A second payment for a seat that is already taken is recorded in call_extra_payments and logged
//               as CALL DOUBLE PAYMENT, so it can be refunded. It never makes a second seat.
//
// The buyer gets one email, sent after the transaction and only by the call that did the work
// (created = true). The other caller, and every retry, sees created = false and sends nothing.

export const CHECKOUT_APP_TAG = 'volumereel'

export type FulfillKind = 'lifetime' | 'pack' | 'call_addon'

export type FulfillResult =
  | {
      ok: true
      /** The license this payment belongs to. null for a live call seat bought through the shared link by someone with no license. */
      licenseKey: string | null
      kind: FulfillKind
      created: boolean
      /** This payment included the live call. */
      call: boolean
      /** The key of the seat in call_signups (a license key, or a no-license seat key). Only for payments that included the call. */
      seatKey?: string
    }
  | { ok: false; reason: 'not_ours' | 'unpaid' }

type Tx = postgres.TransactionSql
type Begin = <T>(work: (tx: Tx) => Promise<T>) => Promise<T>

/** For tests: a transaction that is rolled back afterwards, and a sender that sends nothing. */
export interface FulfillDeps {
  begin?: Begin
  send?: (mail: Mail) => Promise<SendResult>
}

const realBegin: Begin = (work) => sql.begin(work) as Promise<Awaited<ReturnType<typeof work>>>

export function isPaid(session: Stripe.Checkout.Session): boolean {
  return (
    session.status === 'complete' &&
    (session.payment_status === 'paid' || session.payment_status === 'no_payment_required')
  )
}

/** Says so loudly when a paid seat went past the room's size. The buyer keeps the seat: they paid. */
function reportSeats(seatsTaken: number, sessionId: string): void {
  if (seatsTaken > CALL_PLAN.seats) {
    console.error(`[fulfill] CALL OVERBOOKED: ${seatsTaken} seats taken of ${CALL_PLAN.seats}. Session ${sessionId} was paid after the room filled. Run private/call-list.mjs.`)
  }
}

export async function fulfillCheckoutSession(session: Stripe.Checkout.Session, deps: FulfillDeps = {}): Promise<FulfillResult> {
  const meta = session.metadata ?? {}
  const licenseKey = meta.license_key
  const kind = meta.kind
  if (meta.app !== CHECKOUT_APP_TAG || (kind !== 'lifetime' && kind !== 'pack' && kind !== 'call_addon')) {
    return { ok: false, reason: 'not_ours' }
  }
  /** The shared link (GET /call/join): the only kind of session that carries no license key. */
  const shared = kind === 'call_addon' && meta.source === 'shared_link' && !licenseKey
  if (!licenseKey && !shared) return { ok: false, reason: 'not_ours' }
  if (!isPaid(session)) return { ok: false, reason: 'unpaid' }

  const packId = kind === 'pack' ? Number.parseInt(meta.pack_id ?? '', 10) : null
  if (kind === 'pack' && !Number.isFinite(packId)) return { ok: false, reason: 'not_ours' }

  const stripeCustomerId = idOf(session.customer)
  const email = session.customer_details?.email ?? null
  const paymentIntent = idOf(session.payment_intent)
  const begin = deps.begin ?? realBegin
  /** The live call is part of this payment. */
  const call = kind === 'call_addon' || (kind === 'lifetime' && meta.plan === 'call')

  let created: boolean
  let seatKey: string | undefined
  if (kind === 'call_addon') {
    // The call on its own. Only the seat is written: no purchases row, no change to any license.
    const seat = await begin(async (tx) => {
      // This session again (a webhook retry, the success page after the webhook): nothing to do.
      const [seen] = await tx<{ key: string }[]>`
        select license_key as key from call_signups where stripe_session_id = ${session.id}
        union all
        select seat_key as key from call_extra_payments where stripe_session_id = ${session.id}
        limit 1
      `
      if (seen) return { created: false, key: seen.key, double: false }

      const key = licenseKey ?? (await seatKeyForEmail(tx, email, session.id))
      const r = await registerForCall(tx, { licenseKey: key, email, source: 'addon', stripeSessionId: session.id, stripePaymentIntent: paymentIntent, amountCents: session.amount_total ?? 0 })
      if (r.created) {
        reportSeats(r.seatsTaken, session.id)
        return { created: true, key, double: false }
      }
      // Nothing was written. Either the same session got here first on another connection (not a problem),
      // or this seat was already paid for with a different session: a double payment.
      const [holder] = await tx<{ sid: string }[]>`select stripe_session_id as sid from call_signups where license_key = ${key}`
      if (holder?.sid === session.id) return { created: false, key, double: false }
      await recordExtraCallPayment(tx, { stripeSessionId: session.id, stripePaymentIntent: paymentIntent, seatKey: key, email, amountCents: session.amount_total ?? 0 })
      return { created: false, key, double: true }
    })
    created = seat.created
    seatKey = seat.key
    if (seat.double) console.error(`[fulfill] CALL DOUBLE PAYMENT: session ${session.id} paid for a seat that was already taken. One seat is kept. Refund this payment. Run private/call-list.mjs.`)
  } else {
    const licenseKey = meta.license_key! // checked above: only the shared call link comes without one
    created = await begin(async (tx) => {
      // The license row normally exists (created as pending at checkout); make sure
      // of it so the purchase's foreign key can't fail on a replay.
      await tx`insert into licenses (key, status) values (${licenseKey}, 'pending') on conflict (key) do nothing`

      const inserted = await tx`
        insert into purchases
          (kind, pack_id, amount_cents, currency, stripe_session_id, stripe_payment_intent, license_key, status)
        values
          (${kind}, ${packId}, ${session.amount_total ?? 0}, ${(session.currency ?? 'usd').toLowerCase()},
           ${session.id}, ${paymentIntent}, ${licenseKey}, 'paid')
        on conflict (stripe_session_id) do nothing
        returning id
      `
      if (!inserted.length) return false // already fulfilled

      let customerId: number | null = null
      if (stripeCustomerId) {
        const [c] = await tx<{ id: number }[]>`
          insert into customers (email, stripe_customer_id) values (${email}, ${stripeCustomerId})
          on conflict (stripe_customer_id) do update set email = coalesce(excluded.email, customers.email)
          returning id
        `
        customerId = c.id
      } else if (email) {
        const [c] = await tx<{ id: number }[]>`insert into customers (email) values (${email}) returning id`
        customerId = c.id
      }

      await activateLicense(tx, licenseKey, customerId)

      if (call) {
        // The seat is part of what was paid for, so it is written with the purchase or not at all.
        const seat = await registerForCall(tx, { licenseKey, email, source: 'plan', stripeSessionId: session.id, stripePaymentIntent: paymentIntent, amountCents: session.amount_total ?? 0 })
        if (seat.created) reportSeats(seat.seatsTaken, session.id)
      }
      return true
    })
  }

  if (created && email && kind !== 'pack') {
    // A seat with no license gets the call details only: nothing about a library or signing in.
    const noLicense = kind === 'call_addon' && (seatKey ?? '').startsWith(noLicenseSeatKey.PREFIX)
    const mailKind: PurchaseMailKind = noLicense ? 'call_only' : kind === 'call_addon' ? 'call_addon' : call ? 'lifetime_call' : 'lifetime'
    // The join link goes in the email of everyone who has a seat, so nobody has to sign in to find it.
    await sendPurchaseMail(purchaseMail(email, mailKind, call ? callJoinUrl() : null), deps.send ?? sendEmail)
  }

  const owner = kind === 'call_addon' ? (seatKey && !seatKey.startsWith(noLicenseSeatKey.PREFIX) ? seatKey : null) : licenseKey!
  return { ok: true, licenseKey: owner, kind, created, call, ...(call ? { seatKey: seatKey ?? licenseKey! } : {}) }
}

/** The email is a courtesy on top of a finished purchase: whatever happens to it, fulfilment has already succeeded. */
async function sendPurchaseMail(mail: Mail, send: (mail: Mail) => Promise<SendResult>): Promise<void> {
  try {
    const result = await send(mail)
    // 'not_configured' is the normal state on a machine without the mail keys.
    if (!result.ok && result.reason !== 'not_configured') console.error('[fulfill] purchase email was not sent:', result.reason, result.status ?? '')
  } catch (err) {
    console.error('[fulfill] purchase email failed', err instanceof Error ? err.name : 'error')
  }
}

/**
 * A full refund takes the purchase back. The key is switched off only when it
 * has nothing paid left (refunding a pack doesn't revoke a lifetime license).
 * A refunded payment that carried the live call gives the seat back too: refunding the call add-on
 * frees the seat and leaves the license alone (the add-on has no purchases row, so nothing here can revoke on it).
 * Partial refunds leave access and the seat alone.
 */
export async function refundCharge(charge: Stripe.Charge, deps: Pick<FulfillDeps, 'begin'> = {}): Promise<{ purchases: number; revoked: string[]; seats: number }> {
  const paymentIntent = idOf(charge.payment_intent)
  if (!charge.refunded || !paymentIntent) return { purchases: 0, revoked: [], seats: 0 }

  return (deps.begin ?? realBegin)(async (tx) => {
    const refunded = await tx<{ license_key: string }[]>`
      update purchases set status = 'refunded', refunded_at = now()
      where stripe_payment_intent = ${paymentIntent} and status = 'paid'
      returning license_key
    `
    const keys = [...new Set(refunded.map((r) => r.license_key))]
    const revoked: string[] = []
    for (const key of keys) {
      const rows = await tx`
        update licenses set status = 'refunded'
        where key = ${key}
          and not exists (select 1 from purchases where license_key = ${key} and status = 'paid')
        returning key
      `
      if (rows.length) revoked.push(key)
    }
    // A seat is freed by the refund of the payment that holds it, with or without a license. A refunded
    // double payment is only marked as dealt with: the seat stays, it was paid for by the other payment.
    const seats = await unregisterByPaymentIntent(tx, paymentIntent)
    await tx`update call_extra_payments set refunded_at = now() where stripe_payment_intent = ${paymentIntent} and refunded_at is null`
    return { purchases: refunded.length, revoked, seats }
  })
}
