'use client'

import { useRef, useState } from 'react'
import { AutoVideo } from './AutoVideo'
import { Eye } from './PrayerLock'

export interface AppCase {
  name: string
  icon: string
  /** Estimated monthly revenue in dollars. */
  revenue: number
  views: number
  posts: { id: string; views: number; creator: string; url: string }[]
}

const money = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M` : `$${Math.round(n / 1000)}K`)
const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n))

/**
 * Case studies: pick an app on the left (a sideways strip on phones), and its real reaction posts slide in on the right.
 * The posts are real creators' videos with their real views; each one links to the post.
 */
export function AppCases({ apps }: { apps: AppCase[] }) {
  const [idx, setIdx] = useState(0)
  const row = useRef<HTMLDivElement>(null)
  const app = apps[idx]
  if (!app) return null
  const pick = (i: number) => {
    setIdx(i)
    row.current?.scrollTo({ left: 0 })
  }
  return (
    <div className="mx-auto mt-8 grid max-w-5xl grid-cols-1 gap-3 px-4 sm:px-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-4">
      <div
        role="tablist"
        aria-label="Apps"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:max-h-[572px] lg:flex-col lg:gap-0 lg:divide-y lg:divide-line lg:overflow-x-hidden lg:overflow-y-auto lg:rounded-3xl lg:bg-card lg:px-2 lg:py-1 lg:pb-1 lg:ring-1 lg:ring-line"
      >
        {apps.map((a, i) => {
          const on = i === idx
          return (
            <button
              key={a.name}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => pick(i)}
              onMouseEnter={() => pick(i)}
              className={`flex shrink-0 items-center gap-3 rounded-2xl p-2.5 text-left transition-colors lg:w-full lg:rounded-xl lg:px-3 lg:py-3 ${
                on ? 'bg-hover ring-1 ring-line-2 lg:ring-0' : 'bg-card ring-1 ring-line hover:bg-hover lg:bg-transparent lg:ring-0'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/discover/apps/${a.icon}`} alt="" loading="lazy" className="size-10 shrink-0 rounded-[11px]" />
              <span className="min-w-0 lg:flex-1">
                <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                <span className="num block text-[13px] font-semibold text-brand-ink lg:hidden">{money(a.revenue)}/mo</span>
              </span>
              <span className="num shrink-0 text-[17px] font-semibold tracking-tight text-brand-ink max-lg:hidden">
                {money(a.revenue)}
                <span className="ml-0.5 text-[12.5px] font-normal text-ink-3">/mo</span>
              </span>
            </button>
          )
        })}
      </div>

      <div role="tabpanel" aria-label={`${app.name} reaction posts`} className="min-w-0 rounded-3xl bg-card p-4 ring-1 ring-line sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="text-[17px] font-semibold">
            {app.name} <span className="num ml-1 text-brand-ink">{money(app.revenue)}/mo</span>
          </div>
        </div>
        <div ref={row} key={app.name} className="-mx-4 mt-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5">
          {app.posts.map((p) => (
            <a
              key={p.id}
              href={p.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={`Open the real post by @${p.creator}`}
              className="relative block aspect-[9/16] w-[150px] shrink-0 snap-start overflow-hidden rounded-2xl bg-hover sm:w-[176px] lg:w-[258px]"
            >
              <AutoVideo src={`/discover/${p.id}.mp4`} poster={`/discover/${p.id}.jpg`} className="absolute inset-0 size-full object-cover" />
              <span className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-10 pb-3">
                <span className="num flex items-center gap-1.5 text-[22px] leading-none font-semibold text-white">
                  <Eye /> {short(p.views)}
                </span>
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
