'use client'

import { useEffect } from 'react'
import { usd } from '@/lib/flash-sale'
import { useLicensed } from '@/lib/use-licensed'
import { usePaywall } from '@/components/Paywall'
import { DiscountTag, SaleTimer, saleWords, useSale } from '@/components/landing/LivePrice'

/**
 * The flash sale bar: a slim line across the top of every page while the sale is on (src/lib/flash-sale.ts).
 * It shows only what the server said (the sale, the prices, the end time) and the real size of the library,
 * and it goes away by itself when the count down reaches the end. Buyers never see it.
 * While it shows, <html data-sale> moves the fixed header, the sidebar and the page down by its height (--sale-h).
 * The whole bar opens the paywall.
 */
export function SaleBar({ reactionCount }: { reactionCount: number }) {
  const sale = useSale()
  const licensed = useLicensed()
  const openPaywall = usePaywall()
  // Wait for /api/me: a buyer should not see the bar flash in and out.
  const show = sale != null && licensed === false

  useEffect(() => {
    const el = document.documentElement
    if (show) el.dataset.sale = ''
    else delete el.dataset.sale
    return () => {
      delete el.dataset.sale
    }
  }, [show])

  if (!show) return null
  return (
    <button
      type="button"
      onClick={openPaywall}
      className="fixed inset-x-0 top-0 z-50 flex h-(--sale-h) w-full cursor-pointer items-center justify-center gap-x-3 border-b border-brand/30 bg-brand-soft px-3 text-[13px] whitespace-nowrap text-ink outline-offset-[-3px] outline-white/35 focus-visible:outline-2 sm:gap-x-4"
    >
      <span className="flex items-center gap-2 font-semibold">
        <DiscountTag />
        <span className="text-brand-ink max-sm:hidden">{saleWords(sale)}</span>
      </span>
      <Rule />
      <span className="num">
        <span className="max-md:hidden">All {reactionCount.toLocaleString('en-US')} reactions </span>
        <s className="opacity-55">{usd(sale.regularCents)}</s> <span className="font-semibold">{usd(sale.priceCents)}</span>
      </span>
      <Rule />
      <span className="text-ink-2">
        <span className="max-sm:hidden">Ends in </span>
        <SaleTimer className="font-semibold text-ink" />
      </span>
      <span className="ml-1 rounded-full bg-brand px-3 py-[3px] text-[12.5px] font-medium text-white max-sm:hidden">Get it</span>
    </button>
  )
}

function Rule() {
  return <span aria-hidden className="h-3.5 w-px shrink-0 bg-brand/35" />
}
