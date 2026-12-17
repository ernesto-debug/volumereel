import Link from 'next/link'
import type { App } from '@/lib/queries'
import { compact, revenue } from '@/lib/fmt'

/** The app a format promotes: icon, name, niche, and what it earns. */
export function AppBadge({ app }: { app: App }) {
  const rev = revenue(app.revenueMonth)
  const stats = [
    rev ? { label: 'Revenue', value: rev } : null,
    app.downloadsMonth ? { label: 'Downloads', value: `${compact(app.downloadsMonth)}/mo` } : null,
    app.rating ? { label: 'Rating', value: `${app.rating.toFixed(1)} (${compact(app.reviews)})` } : null,
    { label: 'Formats', value: compact(app.formatCount) },
  ].filter(Boolean) as { label: string; value: string }[]
  return (
    <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <Link href={`/apps/${app.slug}`} className="flex items-center gap-3">
        {app.iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={app.iconUrl} alt="" className="size-12 rounded-xl" />
        ) : (
          <span className="size-12 rounded-xl bg-hover" />
        )}
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold hover:underline">{app.name}</div>
          <div className="truncate text-[12.5px] text-ink-3">{[app.niche, app.developer].filter(Boolean).join(' · ') || 'App'}</div>
        </div>
      </Link>
      <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-line ring-1 ring-line">
        {stats.map((s) => (
          <div key={s.label} className="bg-card px-3 py-2.5">
            <div className="text-[11.5px] text-ink-3">{s.label}</div>
            <div className={`num mt-0.5 text-[14.5px] font-semibold ${s.label === 'Revenue' ? 'text-brand-ink' : ''}`}>{s.value}</div>
          </div>
        ))}
      </div>
      {app.storeUrl && (
        <a href={app.storeUrl} target="_blank" rel="noreferrer" className="mt-3 block text-[12.5px] text-ink-3 hover:text-ink">
          View on the App Store ↗
        </a>
      )}
      {app.checkedAt && rev && <p className="mt-1 text-[11.5px] text-ink-3">Revenue estimate checked {new Date(app.checkedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</p>}
    </div>
  )
}
