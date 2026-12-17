import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { FLAG_STATUSES, isFlagStatus, reasonLabel, type FlagStatus } from '@/lib/flag-reasons'
import { flagCounts, flagGroups, type FlagGroup } from '@/lib/flags'
import { blurUrl, findReaction, isFree, posterUrl, previewUrl } from '@/lib/reactions'
import { isOwnerRequest } from '@/lib/security/owner-session'
import { ClipLoop, FlagActions } from '@/components/owner/FlagReview'

// The owner's review of what buyers flagged. Only the owner ever sees it: src/proxy.ts answers everyone else with the
// site's 404 (and a 404 status) before this renders, and the check below runs again in full. Nothing about flags is
// in the static shell, only a loading block.

export const metadata: Metadata = {
  title: 'Flagged clips',
  robots: { index: false, follow: false },
}

export default function OwnerFlagsPage({ searchParams }: PageProps<'/owner/flags'>) {
  return (
    <Suspense fallback={<div className="h-48 max-w-4xl animate-pulse rounded-2xl bg-hover" />}>
      <Review searchParams={searchParams} />
    </Suspense>
  )
}

const TAB: Record<FlagStatus, string> = { open: 'Open', fixed: 'Fixed', dismissed: 'Dismissed' }
const EMPTY: Record<FlagStatus, string> = {
  open: 'No open flags. Buyers flag a clip from the library, next to Download.',
  fixed: 'Nothing marked fixed yet.',
  dismissed: 'Nothing dismissed yet.',
}

function when(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })} UTC`
}

async function Review({ searchParams }: { searchParams: PageProps<'/owner/flags'>['searchParams'] }) {
  // Not the owner (no license, someone else's license, a refunded one): the 404 page.
  if (!(await isOwnerRequest().catch(() => false))) notFound()
  const raw = (await searchParams).status
  const status: FlagStatus = isFlagStatus(raw) ? raw : 'open'

  let counts: Record<FlagStatus, number>
  let groups: FlagGroup[]
  try {
    ;[counts, groups] = await Promise.all([flagCounts(), flagGroups(status)])
  } catch (err) {
    console.error('[owner] flags page', err instanceof Error ? err.message : 'error')
    return (
      <div className="max-w-4xl rounded-2xl bg-card p-5 text-[14.5px] text-ink-2 ring-1 ring-line">
        Could not load the flags. If this is the first time, run db/flags.sql on the database.
      </div>
    )
  }

  return (
    <div className="max-w-4xl">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Flagged clips</h1>
      <p className="mt-1 text-[14.5px] text-ink-2">What buyers flagged, most flagged first. Only you can see this page.</p>

      <nav aria-label="Filter" className="mt-6 flex flex-wrap gap-2">
        {FLAG_STATUSES.map((s) => (
          <Link
            key={s}
            href={s === 'open' ? '/owner/flags' : `/owner/flags?status=${s}`}
            aria-current={s === status ? 'page' : undefined}
            className={`num flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium ring-1 ${
              s === status ? 'bg-brand-soft text-brand-ink ring-brand' : 'bg-card text-ink ring-line hover:ring-line-2'
            }`}
          >
            {TAB[s]}
            <span className={s === status ? 'text-brand-ink' : 'text-ink-3'}>{counts[s]}</span>
          </Link>
        ))}
      </nav>

      {groups.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-card px-5 py-8 text-center text-[14px] text-ink-3 ring-1 ring-line">{EMPTY[status]}</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {groups.map((g) => (
            <Group key={g.reactionId} g={g} status={status} />
          ))}
        </ul>
      )}
    </div>
  )
}

function Group({ g, status }: { g: FlagGroup; status: FlagStatus }) {
  const clip = findReaction(g.reactionId)
  return (
    <li className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-3 rounded-2xl bg-card p-3 ring-1 ring-line sm:grid-cols-[112px_1fr] sm:gap-x-4 sm:p-4">
      <div className="relative isolate aspect-[9/16] self-start overflow-hidden rounded-xl bg-hover sm:row-span-2">
        {clip ? (
          <ClipLoop src={previewUrl(clip)} poster={posterUrl(clip)} blur={isFree(clip.id) ? null : blurUrl(clip)} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-[11.5px] text-ink-3">Not in the library</span>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold">{clip ? `${clip.persona} · ${clip.emotion}` : 'Removed clip'}</div>
            <div className="truncate font-mono text-[12px] text-ink-3">{g.reactionId}</div>
          </div>
          <span className="num shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-[12.5px] font-medium text-brand-ink">
            {g.count} {g.count === 1 ? 'flag' : 'flags'}
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {g.reasons.map((r) => (
            <span key={r.key} className="num rounded-full bg-hover px-2.5 py-1 text-[12px] text-ink-2 ring-1 ring-line-2">
              {reasonLabel(r.key)}
              {r.count > 1 && <span className="text-ink-3"> x{r.count}</span>}
            </span>
          ))}
        </div>
        <div className="mt-2 text-[12.5px] text-ink-3">
          {g.count > 1 ? `First ${when(g.firstAt)} · last ${when(g.lastAt)}` : when(g.lastAt)}
        </div>
        <div className="mt-3 max-sm:hidden">
          <FlagActions id={g.reactionId} status={status} />
        </div>
      </div>

      <div className="min-w-0 max-sm:col-span-2">
        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
          {g.flags.map((f, i) => (
            <li key={i} className="px-3 py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-[13px] font-medium">{reasonLabel(f.reason)}</span>
                <span className="text-[11.5px] text-ink-3">
                  {when(f.updatedAt)} · buyer {f.buyer}
                  {f.resolvedAt && ` · ${status} ${when(f.resolvedAt)}`}
                </span>
              </div>
              {f.email && (
                <a href={`mailto:${f.email}`} className="mt-0.5 block truncate text-[12.5px] text-brand-ink hover:underline">
                  {f.email}
                </a>
              )}
              <p className={`mt-0.5 text-[13px] break-words whitespace-pre-line ${f.note ? 'text-ink-2' : 'text-ink-3'}`}>{f.note ?? 'No note.'}</p>
            </li>
          ))}
        </ul>
        <div className="mt-3 sm:hidden">
          <FlagActions id={g.reactionId} status={status} />
        </div>
      </div>
    </li>
  )
}
