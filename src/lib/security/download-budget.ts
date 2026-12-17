import { createHash } from 'node:crypto'
import { LIMITS, spend } from './ratelimit'

// One budget of full-size clips per license for the browser, shared by the single download route and the
// zip route, so a zip is never a way around the per-clip limit: a zip of 80 clips takes 80.
// Two windows: a minute (a stolen cookie cannot hammer storage) and a day (it cannot loop the library).
// The bucket names hold a hash, not the key.

export type Budget = { ok: true } | { ok: false; scope: 'minute' | 'day'; resetSec: number; remaining: number }

/** Takes `clips` out of both windows, or refuses. Throws if the database is down (callers fail closed). */
export async function spendDownloads(licenseKey: string, clips: number): Promise<Budget> {
  const tag = createHash('sha256').update(licenseKey).digest('hex').slice(0, 32)
  // The minute first: a refusal there costs nothing, and the day is only charged for clips that will be sent.
  const minute = await spend(`dl:${tag}`, clips, LIMITS.browserDownload)
  if (!minute.ok) return { ok: false, scope: 'minute', resetSec: minute.resetSec, remaining: minute.remaining }
  const day = await spend(`dld:${tag}`, clips, LIMITS.browserDownloadDay)
  if (!day.ok) return { ok: false, scope: 'day', resetSec: day.resetSec, remaining: day.remaining }
  return { ok: true }
}

/** The sentence a buyer reads when a budget is used up. */
export function budgetMessage(b: Extract<Budget, { ok: false }>): string {
  if (b.scope === 'minute') return 'Too many downloads at once. Wait a minute, then carry on.'
  const left = b.remaining > 0 ? ` You have ${b.remaining.toLocaleString('en-US')} left today, so pick fewer clips or come back tomorrow.` : ' It starts again tomorrow.'
  return `You reached the daily download limit of ${LIMITS.browserDownloadDay.limit.toLocaleString('en-US')} clips.${left}`
}
