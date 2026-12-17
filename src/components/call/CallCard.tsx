import type { CurrentLicense } from '@/lib/billing/license'
import { callJoinUrl, callOffer, getCallSignup } from '@/lib/call'
import { CALL_COVERS, CALL_PLAN, callVisible, seatsLine } from '@/lib/call-plan'
import { CallAddonButton } from './CallAddonButton'
import { CallDetailsForm } from './CallDetailsForm'
import { CallWhen } from './CallWhen'

/**
 * The "Live call" card on /account. Server component: everything it shows is decided here.
 *   - both call switches are off, or the call is over: nothing
 *   - this license has a seat: the date, the calendar buttons, the join link, their details
 *   - lifetime member without a seat, while the add-on is on (CALL_ADDON) and seats are left: the offer, with the real seats left
 *   - anyone else: nothing
 * The join link is read on the server and reaches the browser only inside the card of a buyer who has a seat.
 */
export async function CallCard({ lic }: { lic: CurrentLicense }) {
  if (!callVisible()) return null
  let signup
  try {
    signup = await getCallSignup(lic.key)
  } catch (err) {
    console.error('[call] card', err instanceof Error ? err.message : 'error')
    return null
  }

  if (signup) {
    return (
      <section aria-labelledby="live-call" className="mt-5 rounded-2xl bg-card ring-1 ring-line">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pt-5">
          <h2 id="live-call" className="text-[15px] font-semibold">
            Live call
          </h2>
          <span className="inline-flex items-center gap-2 text-[13px] text-brand-ink">
            <span className="size-1.5 rounded-full bg-brand-ink" />
            You have a seat
          </span>
        </div>
        <div className="px-5 pt-4 pb-5">
          <CallWhen joinUrl={callJoinUrl()} />
        </div>
        <div className="border-t border-line px-5 py-5">
          <div className="mb-3 text-[13px] text-ink-3">Your details for Ernesto</div>
          <CallDetailsForm initial={{ name: signup.name, appName: signup.appName, appUrl: signup.appUrl, question: signup.question }} />
        </div>
      </section>
    )
  }

  if (!lic.lifetime) return null
  const offer = await callOffer('addon')
  if (!offer.open || offer.seatsLeft == null) return null
  return (
    <section aria-labelledby="live-call" className="mt-5 rounded-2xl bg-card p-5 ring-1 ring-line">
      <h2 id="live-call" className="text-[15px] font-semibold">
        Live call
      </h2>
      <p className="mt-1 text-[14.5px] text-ink-2">
        A 1-hour live group call with Ernesto, {CALL_PLAN.whenLabel} (New York time).
      </p>
      <ul className="mt-4 space-y-2 text-[14.5px]">
        {CALL_COVERS.map((l) => (
          <li key={l} className="flex gap-2.5">
            <span className="w-[13px] shrink-0 text-center text-brand">+</span>
            {l}
          </li>
        ))}
      </ul>
      <p className="num mt-4 text-[13px] text-brand-ink">{seatsLine(offer.seatsLeft)}</p>
      <div className="mt-3">
        <CallAddonButton label={`Add the live call for $${CALL_PLAN.addonCents / 100}`} />
      </div>
      <p className="mt-3 text-[13px] text-ink-3">One payment on Stripe. The join link is emailed to you before the call.</p>
    </section>
  )
}
