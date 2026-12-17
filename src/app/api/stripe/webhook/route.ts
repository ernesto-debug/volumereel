import type Stripe from 'stripe'
import { getStripe, stripeConfigured } from '@/lib/billing/stripe'
import { fulfillCheckoutSession, refundCharge } from '@/lib/billing/fulfill'

// Stripe -> VolumeReel. Add this URL in the Stripe dashboard with the events
// checkout.session.completed and charge.refunded (and
// checkout.session.async_payment_succeeded if bank debits are ever turned on).
// A 2xx tells Stripe to stop; a 5xx makes it retry, which is safe: every
// handler here is idempotent.

/** License keys are credentials: logs get the last 4 characters only. */
const mask = (key: string | null) => (key ? `VR-…${key.slice(-4)}` : null)

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret || !stripeConfigured()) {
    return Response.json({ error: 'Webhook not configured' }, { status: 503 })
  }

  const signature = req.headers.get('stripe-signature')
  if (!signature) return Response.json({ error: 'Missing signature' }, { status: 400 })

  // The signature covers the exact bytes Stripe sent, so read the raw body.
  const payload = await req.text()
  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(payload, signature, secret)
  } catch (err) {
    console.warn('[stripe-webhook] bad signature', (err as Error).message)
    return Response.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const result = await fulfillCheckoutSession(event.data.object)
        console.log('[stripe-webhook]', event.type, event.data.object.id, JSON.stringify(result.ok ? { ...result, licenseKey: mask(result.licenseKey), ...(result.seatKey ? { seatKey: `…${result.seatKey.slice(-4)}` } : {}) } : result))
        break
      }
      case 'charge.refunded': {
        const result = await refundCharge(event.data.object)
        console.log('[stripe-webhook]', event.type, event.data.object.id, JSON.stringify({ ...result, revoked: result.revoked.map(mask) }))
        break
      }
      default:
        break // not ours to handle; acknowledge so Stripe stops sending it
    }
  } catch (err) {
    console.error('[stripe-webhook] failed', event.type, event.id, err)
    return Response.json({ error: 'Handler failed' }, { status: 500 })
  }

  return Response.json({ received: true })
}
