'use client'

import Link from 'next/link'
import { CALL_LINES, CALL_PLAN, seatsLine } from '@/lib/call-plan'
import { useLicensed } from '@/lib/use-licensed'
import { usePaywall } from '@/components/Paywall'
import { BuyCta } from './BuyCta'
import { DiscountTag, PriceNote, PriceTag, usePrice, useSale } from './LivePrice'

const dollars = (c: number) => `$${Math.round(c / 100)}`

/**
 * The pricing section's plan cards: Lifetime, and Lifetime + group call beside it.
 * The call card is shown only while the server offers that plan (callPriceCents from /api/price);
 * otherwise Lifetime stands alone, as before.
 */
export function PricingPlans({ lines }: { lines: string[] }) {
  const p = usePrice()
  const sale = useSale()
  const licensed = useLicensed()
  const openPaywall = usePaywall()
  const call = p.known && typeof p.callPriceCents === 'number' ? p.callPriceCents : null
  // Only a whole number the server counted is shown. Anything else: no seat line.
  const seats = call != null && typeof p.callSeatsLeft === 'number' && Number.isInteger(p.callSeatsLeft) && p.callSeatsLeft > 0 ? p.callSeatsLeft : null
  return (
    <div className={`mx-auto mt-12 grid gap-4 ${call != null ? 'max-w-4xl md:grid-cols-2' : 'max-w-md'}`}>
      <div className={`flex flex-col rounded-[28px] bg-card p-7 ring-1 ${sale ? 'ring-brand' : 'ring-line'}`}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-semibold">Lifetime</span>
          {sale && <DiscountTag className="px-2.5 text-[12.5px] leading-[22px]" />}
        </div>
        <div className="mt-2 flex min-h-[52px] flex-wrap items-baseline gap-x-2">
          <PriceTag className="text-[48px] leading-[52px] font-semibold tracking-tight" wasClassName="text-[24px] text-ink-3" />
          <span className="text-[14px] text-ink-3">once</span>
        </div>
        <p className="min-h-[20px] text-[13px] text-ink-3">
          <PriceNote />
        </p>
        <ul className="mt-6 mb-7 space-y-2.5 text-[14.5px]">
          {lines.map((l) => (
            <li key={l} className="flex gap-2.5">
              <span className="text-brand">✓</span>
              {l}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex justify-center">
          <BuyCta size="md" className="w-full justify-center" />
        </div>
      </div>

      {call != null && (
        <div className="flex flex-col rounded-[28px] bg-card p-7 ring-1 ring-brand/60">
          <div className="text-[15px] font-semibold">{CALL_PLAN.title}</div>
          <div className="mt-2 flex min-h-[52px] items-baseline gap-2">
            <span className="num text-[48px] leading-[52px] font-semibold tracking-tight">{dollars(call)}</span>
            <span className="text-[14px] text-ink-3">once</span>
          </div>
          <p className="min-h-[20px] text-[13px] text-ink-3">
            One live call, {CALL_PLAN.whenLabel}.{seats != null && <span className="num text-brand-ink"> {seatsLine(seats)}.</span>}
          </p>
          <ul className="mt-6 mb-7 space-y-2.5 text-[14.5px]">
            <li className="flex gap-2.5">
              <span className="text-brand">✓</span>
              Everything in Lifetime
            </li>
            {CALL_LINES.map((l) => (
              <li key={l} className="flex gap-2.5">
                <span className="w-[13px] shrink-0 text-center text-brand">+</span>
                {l}
              </li>
            ))}
          </ul>
          <div className="mt-auto flex justify-center">
            {licensed ? (
              <Link href="/reactions" className="btn-shine inline-flex h-10 w-full items-center justify-center rounded-full px-5 text-[14px] font-medium">
                Open library
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openPaywall('call')}
                className="btn-shine inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-5 text-[14px] font-medium"
              >
                Get lifetime + the call for <span className="num">{dollars(call)}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
