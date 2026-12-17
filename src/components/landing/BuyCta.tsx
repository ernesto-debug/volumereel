'use client'

import Link from 'next/link'
import { useLicensed } from '@/lib/use-licensed'
import { usePaywall } from '@/components/Paywall'
import { PriceTag } from './LivePrice'

/** Opens the paywall overlay, which continues to checkout. A browser that already holds a license gets "Open library" instead. */
export function BuyCta({ size = 'lg', className = '' }: { size?: 'md' | 'lg'; className?: string }) {
  const licensed = useLicensed()
  const openPaywall = usePaywall()
  const shape = `btn-shine inline-flex items-center gap-1.5 rounded-full font-medium ${size === 'lg' ? 'h-12 px-6 text-[15px]' : 'h-10 px-5 text-[14px]'} ${className}`
  if (licensed) {
    return (
      <Link href="/reactions" className={shape}>
        Open library
      </Link>
    )
  }
  return (
    <button type="button" onClick={openPaywall} className={`cursor-pointer ${shape}`}>
      Get lifetime access<PriceTag lead=" for " />
    </button>
  )
}
