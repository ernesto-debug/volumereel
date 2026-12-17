import results from '@/lib/results.json'
import Link from 'next/link'
import { AppCases, type AppCase } from './AppCases'
import posts from '@/lib/discover.json'
import apps from '@/lib/discover-apps.json'
import { isHiddenApp } from '@/lib/hidden-apps'

const money = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M` : `$${Math.round(n / 1000)}K`)

/** Apps with real revenue data that post reaction hooks: Pingo AI first (the one named in the hero), then by revenue. */
export const APPS = (Object.values(apps) as { name: string; revenue: number | null; icon: string | null }[])
  .filter((a) => a && a.revenue && a.icon && !isHiddenApp(a.name))
  .map((a) => {
    const mine = (posts as { app: string; views: number }[]).filter((p) => p.app === a.name)
    return { name: a.name, icon: a.icon as string, revenue: a.revenue as number, posts: mine.length, views: mine.reduce((n, p) => n + p.views, 0) }
  })
  // top revenue first, and only apps with real traction on their reaction posts
  .filter((a) => a.posts > 0 && a.views >= 50_000)
  .sort((x, y) => y.revenue - x.revenue || y.views - x.views)
  .slice(0, 12)

/** 3,232,253 -> "3.2M", 144,806,758 -> "144.8M", 3,679 -> "3,679". */
function short(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  return n.toLocaleString('en-US')
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-card px-2 py-5 text-center ring-1 ring-line sm:px-5">
      <div className="num text-[24px] leading-none font-semibold tracking-[-0.03em] sm:text-[34px]">{value}</div>
      <div className="mt-2 text-[12px] leading-snug text-ink-3 sm:text-[13.5px]">{label}</div>
    </div>
  )
}

export function RealResults() {
  const { stats } = results
  return (
    <>
      <div className="mx-auto mt-14 grid max-w-4xl grid-cols-3 gap-2 px-4 sm:gap-3 sm:px-6">
        <Stat value={stats.videos.toLocaleString('en-US')} label="reaction hook videos tracked" />
        <Stat value={String(stats.apps)} label="apps posting them" />
        <Stat value={short(stats.views)} label="views on those videos" />
      </div>
      <AppCases apps={CASES} />
      <p className="mx-auto mt-4 max-w-2xl px-4 text-center text-[13px] text-ink-3">
        Apps that post reaction hooks, tracked in ViewTrack. Revenue is each app&apos;s estimated monthly total from all of its marketing, checked between April and October 2026.{' '}
        <Link href="/discover" className="underline decoration-line-2 underline-offset-4 hover:text-ink">
          See their posts
        </Link>
      </p>
    </>
  )
}

export function OurScale() {
  return (
    <>
      <div className="mx-auto mt-14 grid max-w-4xl grid-cols-3 gap-2 sm:gap-3">
        <Stat value="43" label="UGC accounts" />
        <Stat value="7,778" label="videos posted" />
        <Stat value="142M" label="views" />
      </div>
      <p className="mx-auto mt-8 max-w-2xl px-4 text-center text-[17px] leading-relaxed text-ink-2">
        Our app Prayer Lock runs on UGC: a face, a caption, then the app. 43 accounts across 3 platforms. VolumeReel is the same playbook, without paying a creator for every video.
      </p>
    </>
  )
}

/** Each app with revenue data and its real reaction posts, most viewed first, for the case-study picker. */
const CASES: AppCase[] = APPS.map((a) => ({
  ...a,
  posts: (posts as { id: string; app: string; views: number; creator: string; url: string }[])
    .filter((p) => p.app === a.name)
    .sort((x, y) => y.views - x.views)
    .slice(0, 10)
    .map(({ id, views, creator, url }) => ({ id, views, creator, url })),
}))

/**
 * A small stack of app icons for the hero. The icons overlap; on hover (or keyboard focus) they slide apart so each one shows.
 */
export function AppStack() {
  const top = APPS.slice(0, 6)
  return (
    <a href="#apps" aria-label="Apps making money with reaction posts" className="group inline-flex items-center gap-3 rounded-full py-1 pr-1 text-left text-[13.5px] leading-snug text-ink-3 hover:text-ink-2">
      <span className="flex shrink-0">
        {top.map((a, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={a.name}
            src={`/discover/apps/${a.icon}`}
            alt={a.name}
            title={`${a.name}: ${money(a.revenue)} a month`}
            style={{ zIndex: top.length - i }}
            className={`relative size-8 rounded-[9px] ring-2 ring-bg transition-[margin] duration-200 ${i ? '-ml-3 group-hover:ml-1.5 group-focus-visible:ml-1.5' : ''}`}
          />
        ))}
      </span>
      <span className="max-w-[11.5rem] sm:max-w-none">Apps are making millions with UGC reactions</span>
    </a>
  )
}

/** The Pingo AI icon, inline in a sentence. */
export function PingoIcon() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/examples/pingo-ai.jpg" alt="" className="mr-1.5 inline-block size-[22px] rounded-[6px] align-[-4px]" />
}
