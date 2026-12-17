import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { connection } from 'next/server'
import { fulfillCheckoutSession } from '@/lib/billing/fulfill'
import { getStripe, stripeConfigured } from '@/lib/billing/stripe'
import { callJoinUrl, getCallSignup } from '@/lib/call'
import { callSessionState, looksLikeSessionId } from '@/lib/call-done'
import { CALL_COVERS, callVisible } from '@/lib/call-plan'
import { clientTag, hit, LIMITS } from '@/lib/security/ratelimit'
import { CallWhen } from '@/components/call/CallWhen'

export const metadata: Metadata = {
  title: 'You are in',
  description: 'Your seat on the VolumeReel live call with Ernesto.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer', // the address holds the Stripe session id: it is not passed on to the calendar or the call
}

// /call/done?session_id=cs_...  Where Stripe sends someone who paid through the shared call link (/call/join).
// There is no sign-in here and none is given: this page never sets the license cookie.
//
// The server asks Stripe for the session and shows the seat only when the session is ours, is a live call
// add-on and is paid. Fulfilment runs here too, in case the webhook has not landed yet (it is idempotent, and
// the confirmation email is sent by whichever of the two got there first, once).
// The join link is shown to whoever holds a paid session id: the id cannot be guessed, and they paid.
// It is read and rendered on the server, at request time, inside this Suspense boundary: it is never in a
// script bundle and never in the prerendered shell.
// Anything else (no id, a made-up id, another product, unpaid) gets the same plain "could not find" answer.

export default function CallDonePage({ searchParams }: PageProps<'/call/done'>) {
  return (
    <div className="mx-auto max-w-xl pt-10 sm:pt-16">
      <Suspense fallback={<div aria-busy className="h-64 animate-pulse rounded-3xl bg-hover" />}>
        <Done searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

function Missing({ title, text }: { title: string; text: string }) {
  return (
    <>
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">{title}</h1>
      <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{text}</p>
      <Link href="/call" className="mt-6 inline-flex h-11 items-center rounded-full bg-card px-5 text-[14px] font-medium text-ink ring-1 ring-line-2 hover:bg-hover">
        The live call
      </Link>
    </>
  )
}

const NOT_FOUND = <Missing title="We could not find that payment" text="If you paid for the live call, your confirmation email has the date, the time and the join link. Nothing was charged twice by opening this page." />

/**
 * What the server can confirm about this session id. 'seat' is the only answer that shows the join link.
 * With it comes the invoice Stripe made for this payment, when it is there (a moment after paying it may not be yet).
 */
async function seatFor(sessionId: string): Promise<{ state: 'seat' | 'pending' | 'none' | 'slow' | 'over'; invoicePdf?: string | null }> {
  try {
    // Each look-up asks Stripe, so one address only gets a few. If it cannot be counted, nothing is looked up.
    if (!(await hit(`calldone:${clientTag(await headers())}`, LIMITS.callDoneIp)).ok) return { state: 'slow' }
    const session = await getStripe().checkout.sessions.retrieve(sessionId, { expand: ['invoice'] })
    const state = callSessionState(session)
    if (state !== 'ok') return { state }
    const result = await fulfillCheckoutSession(session)
    if (!result.ok || !result.call || !result.seatKey) return { state: 'none' }
    // The seat must still be there: a refunded payment does not show the join link.
    if (!(await getCallSignup(result.seatKey))) return { state: 'none' }
    const invoice = session.invoice && typeof session.invoice === 'object' ? session.invoice : null
    return { state: callVisible() ? 'seat' : 'over', invoicePdf: invoice?.invoice_pdf ?? null }
  } catch (err) {
    console.error('[call] done', err instanceof Error ? err.message : 'error')
    return { state: 'none' }
  }
}

async function Done({ searchParams }: { searchParams: PageProps<'/call/done'>['searchParams'] }) {
  await connection() // request time only: never prerendered, never cached
  const sessionId = (await searchParams).session_id
  if (!looksLikeSessionId(sessionId) || !stripeConfigured()) return NOT_FOUND

  const { state: outcome, invoicePdf } = await seatFor(sessionId)
  if (outcome === 'slow') return <Missing title="Too many tries" text="Wait a few minutes and open the link again. Your confirmation email has the same details." />
  if (outcome === 'pending') return <Missing title="Your payment is still processing" text="When it clears, we email you the date, the time and the join link. You can also open this page again in a minute." />
  if (outcome === 'over') return <Missing title="The live call is over" text="This call has already happened." />
  if (outcome !== 'seat') return NOT_FOUND

  return (
    <>
      <div className="inline-flex items-center gap-2 text-[13px] text-brand-ink">
        <span className="size-1.5 rounded-full bg-brand-ink" />
        Payment received
      </div>
      <h1 className="mt-2 text-[28px] leading-tight font-semibold tracking-tight sm:text-[32px]">You’re in</h1>
      <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">You have a seat on the live call. We emailed these details to the address you paid with, so you do not need to keep this page.</p>

      <section aria-label="When" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-brand/50">
        <CallWhen joinUrl={callJoinUrl()} icsHref={`/api/call/ics?session_id=${encodeURIComponent(sessionId)}`} account={false} />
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

      <p className="mt-5 text-[13.5px] leading-relaxed text-ink-3">
        Bought VolumeReel with this email? The call is on your{' '}
        <Link href="/signin?next=/account" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
          account page
        </Link>{' '}
        too, where you can tell Ernesto about your app before the call.
      </p>

      {invoicePdf && (
        <p className="mt-3 text-[13.5px] text-ink-3">
          <a href={invoicePdf} target="_blank" rel="noopener noreferrer" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
            Download invoice
          </a>
        </p>
      )}
    </>
  )
}
