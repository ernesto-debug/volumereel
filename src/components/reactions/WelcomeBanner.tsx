'use client'

import { useEffect, useState } from 'react'

/**
 * Shown once, right after paying: /welcome sends the buyer to /reactions?welcome=1.
 * The flag is taken out of the address bar at once, so a reload or a shared link shows nothing.
 */
export function WelcomeBanner({ email, lifetime, priceVariant = null }: { email: string | null; lifetime: boolean; priceVariant?: string | null }) {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('welcome') !== '1') return
    url.searchParams.delete('welcome')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the flag lives in the URL, which only the browser has
    setShow(true)
    // Beacon analytics: one purchase goal per completed checkout (the flag is gone after this, so a reload cannot repeat it)
    // price_variant: the price this buyer was shown in the price test (from their signed cookie, read by the server).
    ;(window as unknown as { beacon?: (name: string, props?: Record<string, string>) => void }).beacon?.('purchase', { plan: lifetime ? 'lifetime' : 'pack', ...(priceVariant ? { price_variant: priceVariant } : {}) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival
  }, [])

  if (!show) return null
  return (
    <div role="status" className="mt-6 flex items-start gap-3 rounded-2xl bg-brand-soft px-4 py-3.5 ring-1 ring-brand/40 sm:items-center sm:px-5">
      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-ink sm:mt-0" />
      <p className="min-w-0 flex-1 text-[14.5px] leading-snug">
        You’re in. {lifetime ? 'Lifetime access is on' : 'Your pack is unlocked'}
        {email ? (
          <>
            {' '}
            for <span className="font-medium break-all">{email}</span>
          </>
        ) : null}
        . <span className="text-ink-2">Sign in any time with that email.</span>{' '}
        {/* The invoice for this purchase: the route finds it from the signed-in license, nothing in the link picks it. */}
        <a href="/api/invoice/latest" target="_blank" rel="noopener" className="whitespace-nowrap text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
          Download invoice
        </a>
      </p>
      <button type="button" onClick={() => setShow(false)} aria-label="Dismiss" className="shrink-0 rounded-full px-2 text-[18px] leading-none text-ink-2 hover:text-ink">
        ×
      </button>
    </div>
  )
}
