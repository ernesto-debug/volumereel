'use client'

import { useEffect } from 'react'

/**
 * Right after paying, /welcome sends a call buyer to /call/seat?welcome=1. This takes the flag out of the address bar
 * at once and counts the purchase, the same way the library's welcome banner does for the lifetime plan.
 */
export function CallArrival({ plan }: { plan: 'call' | 'call_addon' }) {
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('welcome') !== '1') return
    url.searchParams.delete('welcome')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    // Beacon analytics: one purchase goal per completed checkout (the flag is gone after this, so a reload cannot repeat it)
    ;(window as unknown as { beacon?: (name: string, props?: Record<string, string>) => void }).beacon?.('purchase', { plan })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival
  }, [])
  return null
}
