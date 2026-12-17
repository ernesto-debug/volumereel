import { Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { readLinkToken } from '@/lib/call-link'
import { StopEmailsButton } from '@/components/call/StopEmailsButton'

export const metadata: Metadata = {
  title: 'Stop these emails',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

// /call/stop?t=<token>: the link at the bottom of the live call email. Opening it changes nothing (mail
// scanners open links): it shows one button, and the button is what records the opt-out (POST /api/call/stop).
// The page shows no address and nothing about the buyer.

export default function CallStopPage({ searchParams }: PageProps<'/call/stop'>) {
  return (
    <div className="mx-auto max-w-xl pt-10 sm:pt-16">
      <Suspense fallback={<div aria-busy className="h-32 animate-pulse rounded-3xl bg-hover" />}>
        <Stop searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Stop({ searchParams }: { searchParams: PageProps<'/call/stop'>['searchParams'] }) {
  await connection() // request time only
  const secret = process.env.CALL_LINK_SECRET
  if (!secret) notFound()
  const t = (await searchParams).t
  if (typeof t !== 'string' || !readLinkToken(secret, t, 'stop')) {
    return (
      <>
        <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">This link is not valid any more</h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">Use the link at the bottom of the most recent email from us.</p>
      </>
    )
  }
  return (
    <>
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Stop emails like this?</h1>
      <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">
        We will not send you announcements like the live call again. Sign-in codes and the emails about something you bought still reach you.
      </p>
      <StopEmailsButton token={t} />
    </>
  )
}
