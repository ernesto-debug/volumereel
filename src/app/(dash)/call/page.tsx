import { Suspense } from 'react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { getCurrentLicense } from '@/lib/billing/license'
import { callOffer, getCallSignup } from '@/lib/call'
import { CALL_COVERS, CALL_PLAN, seatsLine } from '@/lib/call-plan'
import { CallAddonButton } from '@/components/call/CallAddonButton'

export const metadata: Metadata = {
  title: 'Live call',
  description: 'Add the VolumeReel live call with Ernesto.',
  robots: { index: false },
}

// /call: the live call for $50, on one page. The email links to /call/join (straight to Stripe); this is where
// that link falls back to, and what "the live call" links elsewhere point at.
//
//   - the add-on is off (CALL_ADDON) or the call has started: /account when signed in, the home page when not
//   - the seats are gone: /account when signed in; signed out, a line saying the call is full
//   - signed in and already has a seat: /account, where the Live call card is
//   - signed in with lifetime access and no seat: the call, the seats left, and the button (their license's checkout)
//   - anyone else: the same page, and the button is the shared link /call/join. No sign-in is asked for.
//
// Nothing here is personal: no join link, no buyer data. The server sets the price and counts the seats.
// Every redirect goes to a fixed path.

export default function CallPage() {
  return (
    <div className="max-w-2xl">
      {/* The license comes from a cookie, so this part renders at request time. */}
      <Suspense fallback={<div aria-busy className="h-64 animate-pulse rounded-2xl bg-hover" />}>
        <Offer />
      </Suspense>
    </div>
  )
}

async function Offer() {
  await connection() // request time only: what is on sale depends on the clock and the seats
  const lic = await getCurrentLicense().catch(() => null)
  const offer = await callOffer('addon')
  if (!offer.open || offer.seatsLeft == null) {
    if (lic) redirect('/account')
    if (offer.reason === 'off') redirect('/')
    return (
      <>
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight sm:text-[32px]">Live call with Ernesto</h1>
        <p className="mt-3 rounded-2xl bg-card px-4 py-3 text-[14.5px] text-ink ring-1 ring-line-2">
          {offer.reason === 'full' ? `The live call is full. All ${CALL_PLAN.seats} seats are taken.` : 'We could not check the seats just now. Try again in a minute.'}
        </p>
      </>
    )
  }
  if (lic) {
    // If the seat cannot be read, do not offer a second one: the account page is the safe place to land.
    const seated = await getCallSignup(lic.key).then(Boolean, () => true)
    if (seated) redirect('/account')
  }

  return (
    <>
      <div className="text-[13px] text-brand-ink">For VolumeReel members</div>
      <h1 className="mt-2 text-[28px] leading-tight font-semibold tracking-tight sm:text-[32px]">Live call with Ernesto</h1>
      <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">One live group call, 1 hour. You ask, he answers.</p>

      <section aria-label="The call" className="mt-6 rounded-2xl bg-card p-5 ring-1 ring-brand/50">
        <div className="text-[22px] leading-tight font-semibold tracking-tight sm:text-[24px]">{CALL_PLAN.dateLabel}</div>
        <div className="mt-1 text-[14.5px] text-ink-2">
          {CALL_PLAN.timeLabel} (New York time) · {CALL_PLAN.durationMin / 60} hour · live with Ernesto
        </div>
        <ul className="mt-5 space-y-2 border-t border-line pt-4 text-[14.5px]">
          {CALL_COVERS.map((l) => (
            <li key={l} className="flex gap-2.5">
              <span className="w-[13px] shrink-0 text-center text-brand">+</span>
              {l}
            </li>
          ))}
        </ul>
        <p className="num mt-5 text-[13px] text-brand-ink">{seatsLine(offer.seatsLeft)}</p>
        <div className="mt-3">
          {lic?.lifetime ? (
            <CallAddonButton label={`Add the live call for $${CALL_PLAN.addonCents / 100}`} />
          ) : (
            // A plain link: /call/join answers with a redirect to Stripe, so it must be a full page load.
            <a href="/call/join" className="btn-shine inline-flex h-11 items-center justify-center rounded-full px-5 text-[14.5px] font-medium">
              Get your seat for ${CALL_PLAN.addonCents / 100}
            </a>
          )}
        </div>
        <p className="mt-3 text-[13px] text-ink-3">One payment on Stripe. You see the join link right after paying, and we email it to you.</p>
      </section>
    </>
  )
}
