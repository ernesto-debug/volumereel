import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getCurrentLicense } from '@/lib/billing/license'
import { callJoinUrl, getCallSignup } from '@/lib/call'
import { CALL_COVERS, callVisible } from '@/lib/call-plan'
import { CallArrival } from '@/components/call/CallArrival'
import { CallDetailsForm } from '@/components/call/CallDetailsForm'
import { CallWhen } from '@/components/call/CallWhen'

export const metadata: Metadata = {
  title: 'Live call',
  description: 'Your seat on the VolumeReel live call with Ernesto.',
  robots: { index: false },
}

// /call/seat: where a buyer lands after paying for the live call (/welcome sends them here).
// Only a signed-in buyer with a seat sees anything; the seat itself was written by fulfilment, so nothing in
// this page's URL can register anyone. Everyone else is sent to /call (the offer) or /account.

export default function CallSeatPage() {
  return (
    <div className="max-w-2xl">
      {/* The license comes from a cookie, so this part renders at request time. */}
      <Suspense fallback={<div aria-busy className="h-64 animate-pulse rounded-2xl bg-hover" />}>
        <Call />
      </Suspense>
    </div>
  )
}

async function Call() {
  const lic = await getCurrentLicense().catch(() => null)
  if (!lic) {
    return (
      <>
        <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Live call</h1>
        <div className="mt-8 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <div className="text-[15px] font-semibold">You are not signed in</div>
          <p className="mt-1 text-[14.5px] text-ink-2">Sign in with the email you paid with. We send a 6-digit code, there is no password.</p>
          <Link href="/signin?next=/account" className="mt-5 inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-medium text-bg hover:bg-ink/85">
            Sign in
          </Link>
        </div>
      </>
    )
  }
  if (!callVisible()) redirect('/account')
  const signup = await getCallSignup(lic.key).catch(() => null)
  if (!signup) redirect('/call')

  return (
    <>
      <CallArrival plan={signup.source === 'addon' ? 'call_addon' : 'call'} />
      <div className="inline-flex items-center gap-2 text-[13px] text-brand-ink">
        <span className="size-1.5 rounded-full bg-brand-ink" />
        Payment received
      </div>
      <h1 className="mt-2 text-[28px] leading-tight font-semibold tracking-tight sm:text-[32px]">You’re in</h1>
      <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">
        You have a seat on the live call{signup.source === 'plan' ? ', and lifetime access is on' : ''}
        {lic.email ? (
          <>
            {' '}
            for <span className="break-all text-ink">{lic.email}</span>
          </>
        ) : null}
        . We emailed you these details too. Sign in any time with that email.
      </p>

      <section aria-label="When" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-brand/50">
        <CallWhen joinUrl={callJoinUrl()} />
      </section>

      <section aria-label="What the call covers" className="mt-5 rounded-2xl bg-card p-5 ring-1 ring-line">
        <h2 className="text-[15px] font-semibold">What the call covers</h2>
        <ul className="mt-3 space-y-2 text-[14.5px]">
          {CALL_COVERS.map((l) => (
            <li key={l} className="flex gap-2.5">
              <span className="w-[13px] shrink-0 text-center text-brand">+</span>
              {l}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="prepare" className="mt-5 rounded-2xl bg-card p-5 ring-1 ring-line">
        <h2 id="prepare" className="text-[15px] font-semibold">
          Help Ernesto prepare
        </h2>
        <p className="mt-1 mb-4 text-[14.5px] text-ink-2">Optional, and it takes a minute. You can change it later on your account page.</p>
        <CallDetailsForm startOpen={!signup.detailsAt} initial={{ name: signup.name, appName: signup.appName, appUrl: signup.appUrl, question: signup.question }} />
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href="/reactions" className="btn-shine inline-flex h-11 items-center rounded-full px-6 text-[14.5px] font-medium">
          Open the library
        </Link>
        <Link href="/account" className="inline-flex h-11 items-center rounded-full bg-card px-5 text-[14px] font-medium text-ink ring-1 ring-line-2 hover:bg-hover">
          Account
        </Link>
        {/* The invoice for their latest purchase, found from the signed-in license (GET /api/invoice/latest). */}
        <a href="/api/invoice/latest" target="_blank" rel="noopener" className="text-[14px] text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
          Download invoice
        </a>
      </div>
    </>
  )
}
