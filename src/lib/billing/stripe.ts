import Stripe from 'stripe'

// Created on first use, so `next build` works without STRIPE_SECRET_KEY.
const g = globalThis as unknown as { __stripe?: Stripe }

export class BillingNotConfigured extends Error {
  constructor(what: string) {
    super(`${what} is not set`)
    this.name = 'BillingNotConfigured'
  }
}

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY)
}

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new BillingNotConfigured('STRIPE_SECRET_KEY')
  if (!g.__stripe) {
    g.__stripe = new Stripe(key, {
      maxNetworkRetries: 2,
      appInfo: { name: 'VolumeReel' },
    })
  }
  return g.__stripe
}

/** Stripe fields that may be an id or an expanded object. */
export function idOf(v: string | { id: string } | null | undefined): string | null {
  if (!v) return null
  return typeof v === 'string' ? v : v.id
}
