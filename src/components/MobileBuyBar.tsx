'use client'

import { useLicensed } from '@/lib/use-licensed'
import { usePaywall } from '@/components/Paywall'
import { PriceTag } from '@/components/landing/LivePrice'

/**
 * Phones only: a buy button that stays at the bottom of the screen on every page.
 * It opens the paywall overlay. A browser that already holds a license never sees it.
 */
export function MobileBuyBar() {
  const licensed = useLicensed()
  const openPaywall = usePaywall()
  if (licensed) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-bg via-bg/90 to-transparent px-4 pt-8 pb-[max(14px,env(safe-area-inset-bottom))] sm:hidden">
      <button type="button" onClick={openPaywall} className="btn-shine pointer-events-auto flex h-12 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-[15px] font-medium">
        Get VolumeReel<PriceTag lead=" · " />
        <svg viewBox="0 0 16 16" className="ml-0.5 size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 8h10M9 4l4 4-4 4" />
        </svg>
      </button>
    </div>
  )
}
