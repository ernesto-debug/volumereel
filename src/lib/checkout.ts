import { devPrice, devRegion } from './dev-price'

/**
 * Asks the server for a Stripe checkout page for the lifetime license at the price that is live right now
 * (the server works out the price from how many have sold, so the 11th buyer gets the next tier).
 * Gives back the Stripe URL, or the reason it could not open.
 * `discountFrom` is the link to the post the buyer came from, sent only when they asked for the discount during the
 * flash sale. The server checks it again and decides the price; a link alone never lowers it.
 */
export async function requestCheckout(plan: 'base' | 'call' = 'base', discountFrom?: string): Promise<{ url: string } | { error: string }> {
  const plain = plan === 'call' ? { kind: 'lifetime', plan: 'call' } : discountFrom ? { kind: 'lifetime', discountFrom } : { kind: 'lifetime' }
  // Local preview of the price test only (null in production, and the server ignores it there): src/lib/dev-price.ts.
  const dev = devPrice()
  const region = devRegion()
  const body = { ...plain, ...(dev ? { devPrice: dev } : {}), ...(region ? { devRegion: region } : {}) }
  try {
    const r = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = (await r.json().catch(() => ({}))) as { url?: unknown; error?: unknown }
    if (r.ok && typeof d.url === 'string' && d.url) return { url: d.url }
    return { error: typeof d.error === 'string' && d.error ? d.error : 'Could not start checkout. Try again.' }
  } catch {
    return { error: 'Could not reach checkout. Check your connection.' }
  }
}

/**
 * Goes straight to Stripe checkout, with no paywall in between. Buttons do not call this: they open the
 * paywall overlay (usePaywall in src/components/Paywall.tsx), and its button continues to checkout.
 * This is only the fallback for a button rendered outside the overlay's provider.
 */
export async function startCheckout(): Promise<void> {
  const res = await requestCheckout()
  window.location.href = 'url' in res ? res.url : '/#pricing'
}
