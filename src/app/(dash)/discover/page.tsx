import { Suspense } from 'react'
import type { Metadata } from 'next'
import { DiscoverLoader, DiscoverLocked } from '@/components/discover/DiscoverLoader'

export const metadata: Metadata = {
  title: 'Discover',
  description: 'Find apps printing views with reactions, see how they do it, and copy them with your library of reactions.',
}

export default function DiscoverPage() {
  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Discover</h1>
      <p className="mt-1 max-w-2xl text-[14.5px] text-ink-2">Find apps printing views with reactions, see how they do it, and copy them with your library of reactions.</p>
      <Suspense fallback={<DiscoverLocked />}>
        <DiscoverLoader />
      </Suspense>
      <p className="mt-12 text-[12px] text-ink-3">Open a creator’s link to watch the original. App revenue figures are estimates.</p>
    </div>
  )
}
