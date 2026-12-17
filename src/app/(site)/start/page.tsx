import { Suspense } from 'react'
import type { Metadata } from 'next'
import { getNiches } from '@/lib/queries'
import { Onboarding } from '@/components/onboarding/Onboarding'

export const metadata: Metadata = { title: 'Get started' }

export default function StartPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse rounded-3xl bg-hover" />}>
      <Start />
    </Suspense>
  )
}

async function Start() {
  const niches = await getNiches()
  return <Onboarding niches={niches.map((n) => n.niche)} />
}
