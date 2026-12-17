import { Suspense } from 'react'
import type { Metadata } from 'next'
import { REACTIONS } from '@/lib/reactions'
import { Grid, Library } from '@/components/reactions/Library'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Reactions',
  description: 'AI UGC reaction clips for the first second of your app video. Watch every one free, download the clean files with a license.',
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default function ReactionsPage({ searchParams }: Props) {
  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Your next viral hook is in here.</h1>
      <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-ink-2">
        {REACTIONS.length.toLocaleString('en-US')} UGC reactions remade from posts that already went viral.<span className="max-sm:hidden"> Pick one, put it in front of your app demo, post. No creators to pay, no filming.</span>
      </p>
      <p className="mt-2 text-[14px] text-ink-2">
        I post these on my own TikTok pages.{' '}
        <Link href="/#my-app" className="whitespace-nowrap text-brand-ink underline decoration-brand/40 underline-offset-4 hover:decoration-brand-ink">
          See my numbers
        </Link>
      </p>
      <Suspense fallback={<Grid clips={REACTIONS} />}>
        <Library clips={REACTIONS} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
