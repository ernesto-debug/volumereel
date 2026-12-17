import { googleCalendarUrl } from '@/lib/call-calendar'
import { CALL_PLAN } from '@/lib/call-plan'

const BTN = 'inline-flex h-10 items-center rounded-full bg-hover px-4 text-[13.5px] font-medium text-ink ring-1 ring-line-2 hover:bg-white/8'

/**
 * When the call is, the two add-to-calendar buttons, and the join link.
 * Server component, rendered only for someone who has a seat. `joinUrl` is the real link, or null until it is set.
 * `icsHref` is where the calendar file comes from (the default needs the license cookie; the page after the
 * shared link passes its own). `account` = the reader has an account page to find the link on later.
 */
export function CallWhen({ joinUrl, icsHref = '/api/call/ics', account = true }: { joinUrl: string | null; icsHref?: string; account?: boolean }) {
  return (
    <div>
      <div className="text-[22px] leading-tight font-semibold tracking-tight sm:text-[24px]">{CALL_PLAN.dateLabel}</div>
      <div className="mt-1 text-[14.5px] text-ink-2">
        {CALL_PLAN.timeLabel} (New York time) · {CALL_PLAN.durationMin / 60} hour · live with Ernesto
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer" className={BTN}>
          Add to Google Calendar
        </a>
        {/* A plain link on purpose: on a phone the calendar app opens the file. */}
        <a href={icsHref} className={BTN}>
          Apple / Outlook (.ics)
        </a>
      </div>
      <div className="mt-4 border-t border-line pt-4 text-[14px]">
        <div className="text-[13px] text-ink-3">Join link</div>
        {joinUrl ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <a href={joinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center rounded-full bg-brand-soft px-4 text-[13.5px] font-medium text-brand-ink ring-1 ring-brand/50 hover:text-ink">
              Join the call
            </a>
            <span className="text-[13px] text-ink-3">We also email it to you before the call.</span>
          </div>
        ) : (
          <div className="mt-0.5 text-ink-2">The link will be emailed to you before the call.{account ? ' It will also show up here.' : ''}</div>
        )}
      </div>
    </div>
  )
}
