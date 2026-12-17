'use client'

import { usePaywall } from './Paywall'

/** A button that opens the paywall overlay. The overlay's own button continues to Stripe checkout. */
export function CheckoutButton({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const openPaywall = usePaywall()
  return (
    <button type="button" onClick={openPaywall} className={`cursor-pointer ${className}`}>
      {children}
    </button>
  )
}
