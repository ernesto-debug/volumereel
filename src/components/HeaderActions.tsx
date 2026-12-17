'use client'

import Link from 'next/link'
import { useLicensed } from '@/lib/use-licensed'
import { CheckoutButton } from './CheckoutButton'

const PILL = 'rounded-full px-4 py-2.5 text-[13.5px] font-medium whitespace-nowrap'

/**
 * The right side of the header. The page it sits on is static, so it starts as the logged-out
 * version and swaps to "Open library" once /api/me says this browser holds a license.
 */
export function HeaderActions() {
  const licensed = useLicensed()
  if (licensed) {
    return (
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <Link href="/account" className="px-2.5 py-2 text-[13.5px] whitespace-nowrap text-ink-2 hover:text-ink">
          Account
        </Link>
        <Link href="/reactions" className={`btn-shine ${PILL}`}>
          Open library
        </Link>
      </div>
    )
  }
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
      <Link href="/signin" className="px-2 py-2 text-[13.5px] whitespace-nowrap text-ink-2 hover:text-ink max-[359px]:hidden sm:px-2.5">
        Sign in
      </Link>
      <Link href="/reactions" className={`btn-shine-light max-[389px]:px-3 ${PILL}`}>
        Free demo
      </Link>
      <CheckoutButton className={`btn-shine max-[389px]:px-3 ${PILL}`}>Get VolumeReel</CheckoutButton>
    </div>
  )
}
