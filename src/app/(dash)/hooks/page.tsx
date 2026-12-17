import { Suspense } from 'react'
import type { Metadata } from 'next'
import { HOOK_COUNT } from '@/lib/hooks'
import { HooksLoader, HooksLocked } from '@/components/hooks/HooksLoader'

export const metadata: Metadata = {
  title: 'Hooks',
  description: 'Text hooks from real viral posts, to put on top of a reaction. Sorted by views, tagged by reaction and niche.',
}

/** The hook bank. Only the count is static; which hooks a visitor gets is decided per request (HooksLoader). */
export default function HooksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Hooks that already went viral.</h1>
      <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-ink-2">
        {HOOK_COUNT.toLocaleString('en-US')} text hooks from real posts.<span className="max-sm:hidden"> Pick one, put it on a reaction, swap [app] for your app, post.</span>
      </p>
      <Suspense fallback={<HooksLocked />}>
        <HooksLoader searchParams={searchParams} />
      </Suspense>
      <p className="mt-12 max-w-3xl text-[12px] leading-relaxed text-ink-3">
        Every hook is the real text from a real post: the words on screen or in the caption of viral videos, app brands&apos; own posts, and our own posts
        from Prayer Lock and our TikTok pages. We only swap the app&apos;s name for [app]. Views are the source post&apos;s views when we read them. Reaction and niche tags are ours.
      </p>
    </div>
  )
}
