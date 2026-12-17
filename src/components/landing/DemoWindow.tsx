'use client'

import { useEffect, useState } from 'react'
import type { Format } from '@/lib/queries'
import type { ChartEntry } from '@/lib/appstore'
import { compact, outlier } from '@/lib/fmt'
import { ClaudeLogo } from '@/components/AiLogos'

export type DemoTab = 'find' | 'remake' | 'research' | 'reactions'

export interface DemoApp {
  id: string
  label: string
  icon: keyof typeof ICONS
  category: string
  formats: Format[]
  chart: (ChartEntry & { revenue: string | null })[]
  script: { hook: string; open: string; show: string; caption: string }
}

const TABS: { id: DemoTab; label: string; soon?: boolean }[] = [
  { id: 'find', label: 'Find what went viral' },
  { id: 'remake', label: 'Remake it for your app' },
  { id: 'research', label: 'Research the App Store' },
  { id: 'reactions', label: 'Add reactions', soon: true },
]

const ICONS = {
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 9h17M3.5 15h17M12 3c2.5 2.6 3.5 5.6 3.5 9s-1 6.4-3.5 9c-2.5-2.6-3.5-5.6-3.5-9s1-6.4 3.5-9z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  apple: 'M12 7.5c-1.5-1.5-5.5-1.8-6.8 1.6-1.2 3.2.6 8 2.8 9.9 1.3 1.1 2.6.6 4 .1 1.4.5 2.7 1 4-.1 2.2-1.9 4-6.7 2.8-9.9-1.3-3.4-5.3-3.1-6.8-1.6zM12 7.5c0-2 1-3.5 3-4',
  drop: 'M12 3.5c3.5 4.2 6 7.6 6 10.5a6 6 0 0 1-12 0c0-2.9 2.5-6.3 6-10.5z',
  alarm: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M4 4.5 6.5 2.5M20 4.5 17.5 2.5',
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[15px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

/** The product, shown as a Claude chat that uses VolumeReel. Every number and cover is a real row. */
export function DemoWindow({ apps }: { apps: DemoApp[] }) {
  const [tab, setTab] = useState<DemoTab>('find')
  const [appId, setAppId] = useState(apps[0]?.id)
  const app = apps.find((a) => a.id === appId) ?? apps[0]

  // "Open ... in the demo" buttons further down the page switch the tab.
  useEffect(() => {
    const on = (e: Event) => setTab((e as CustomEvent<DemoTab>).detail)
    window.addEventListener('vr-demo', on)
    return () => window.removeEventListener('vr-demo', on)
  }, [])

  if (!app) return null
  return (
    <div>
      <div className="no-scrollbar mx-auto flex max-w-3xl gap-6 overflow-x-auto px-4 sm:justify-center sm:gap-10">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 border-b-2 pb-2.5 text-[15px] whitespace-nowrap transition-colors ${
              tab === t.id ? 'border-ink font-medium text-ink' : 'border-transparent text-ink-3 hover:text-ink-2'
            }`}
          >
            {t.label}
            {t.soon && <span className="ml-1.5 text-[11px] text-ink-3">soon</span>}
          </button>
        ))}
      </div>

      <div className="relative mt-8 overflow-hidden rounded-[32px] bg-[#141814] px-3 pt-10 pb-3 sm:px-14 sm:pt-14 sm:pb-14">
        {/* Backdrop: the app's own viral covers, blurred into a color field. */}
        <div className="pointer-events-none absolute inset-0 grid grid-cols-4 scale-125 opacity-90 blur-[56px] saturate-[1.35]" aria-hidden>
          {app.formats.slice(0, 4).map((f) =>
            // eslint-disable-next-line @next/next/no-img-element
            f.coverUrl ? <img key={f.id} src={f.coverUrl} alt="" className="size-full object-cover" /> : <div key={f.id} />,
          )}
        </div>
        <div className="pointer-events-none absolute inset-0 bg-black/45" aria-hidden />

        <div className="relative mx-auto flex h-[620px] max-w-[1000px] overflow-hidden rounded-2xl bg-card shadow-[0_30px_80px_-30px_rgb(0_0_0/0.8),0_0_0_1px_rgb(255_255_255/0.08)]">
          <aside className="hidden w-[190px] shrink-0 flex-col border-r border-line bg-bg p-3 md:flex">
            <div className="flex gap-1.5 px-1 pb-4">
              <span className="size-3 rounded-full bg-line-2" />
              <span className="size-3 rounded-full bg-line-2" />
              <span className="size-3 rounded-full bg-line-2" />
            </div>
            <div className="px-2 pb-1.5 text-[12px] font-medium text-ink-3">Chats</div>
            {apps.map((a) => (
              <button
                key={a.id}
                onClick={() => setAppId(a.id)}
                className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13.5px] transition-colors ${
                  a.id === app.id ? 'bg-line-2 font-medium text-ink' : 'text-ink-2 hover:bg-hover'
                }`}
              >
                <Icon d={ICONS[a.icon]} />
                {a.label}
              </button>
            ))}
          </aside>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-11 shrink-0 items-center justify-center gap-1.5 border-b border-line text-[12.5px] text-ink-3">
              <ClaudeLogo className="size-3.5" />
              {app.label}
            </div>
            {/* Mobile: pick the app here since the sidebar is hidden. */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line px-3 py-2 md:hidden">
              {apps.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setAppId(a.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[12.5px] ${a.id === app.id ? 'bg-ink text-bg' : 'bg-hover text-ink-2'}`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <div key={`${tab}-${app.id}`} className="demo-in min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-7">
              {tab === 'find' && <Find app={app} />}
              {tab === 'remake' && <Remake app={app} />}
              {tab === 'research' && <Research app={app} />}
              {tab === 'reactions' && <Reactions />}
            </div>
            <div className="shrink-0 px-4 pb-4 sm:px-7">
              <div className="flex h-11 items-center justify-between rounded-xl bg-hover px-4 text-[13.5px] text-ink-3 ring-1 ring-line-2">
                Reply…
                <span aria-hidden>↵</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Ask({ children }: { children: React.ReactNode }) {
  return <div className="ml-auto w-fit max-w-[85%] rounded-2xl bg-hover px-4 py-2.5 text-[14px]">{children}</div>
}

function Used({ tools, thumbs }: { tools: string[]; thumbs?: Format[] }) {
  return (
    <div className="mt-5 flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-3">
        <span>Used VolumeReel ›</span>
        {tools.map((t) => (
          <span key={t} className="font-mono text-[12px] text-ink-2">
            {t}
          </span>
        ))}
      </div>
      {thumbs && thumbs.length > 0 && (
        <div className="flex shrink-0 -space-x-1.5">
          {thumbs.slice(0, 3).map((f) =>
            // eslint-disable-next-line @next/next/no-img-element
            f.coverUrl ? <img key={f.id} src={f.coverUrl} alt="" className="size-6 rounded-md object-cover ring-2 ring-card" /> : null,
          )}
        </div>
      )}
    </div>
  )
}

function Says({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-4 flex gap-3">
      <ClaudeLogo className="mt-0.5 size-[18px] shrink-0" />
      <div className="text-[14px] leading-relaxed text-ink">{children}</div>
    </div>
  )
}

function Find({ app }: { app: DemoApp }) {
  const best = Math.max(...app.formats.map((f) => f.outlier ?? 0))
  return (
    <>
      <Ask>Find formats that blew up for my {app.label.toLowerCase()}</Ask>
      <Used tools={['search_formats']} thumbs={app.formats} />
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {app.formats.slice(0, 4).map((f) => (
          <a key={f.id} href={`/f/${f.id}`} className="group">
            <div className="relative aspect-[9/13] overflow-hidden rounded-xl bg-hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.coverUrl && <img src={f.coverUrl} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
              {outlier(f.outlier) && <span className="num absolute top-2 left-2 rounded-full bg-black/55 text-white backdrop-blur-sm px-2 py-0.5 text-[11px] font-semibold">{outlier(f.outlier)}</span>}
              <span className="num absolute bottom-2 left-2 text-[12px] font-semibold text-white drop-shadow">{compact(f.views)} views</span>
            </div>
            <div className="mt-1.5 truncate text-[12px] text-ink-2">{f.app?.name}</div>
          </a>
        ))}
      </div>
      <Says>
        {best >= 2 ? `The top one did ${Math.round(best)}x its creator's normal views.` : 'These are the biggest breakouts.'} Want me to remake one for your app?
      </Says>
    </>
  )
}

function Remake({ app }: { app: DemoApp }) {
  const f = app.formats[0]
  const lines: [string, string][] = [
    ['Hook', `“${app.script.hook}”`],
    ['0 to 3s', app.script.open],
    ['3 to 8s', app.script.show],
    ['Caption', app.script.caption],
  ]
  return (
    <>
      <Ask>Remake the first one for my app</Ask>
      <Used tools={['remake_brief']} />
      <div className="mt-3 flex gap-4 rounded-xl bg-hover p-3 ring-1 ring-line">
        <div className="relative hidden w-[110px] shrink-0 overflow-hidden rounded-lg bg-hover sm:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f?.coverUrl && <img src={f.coverUrl} alt="" className="aspect-[9/16] w-full object-cover" />}
          <span className="absolute bottom-1.5 left-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white">Original</span>
        </div>
        <div className="min-w-0 flex-1 space-y-2.5 py-1">
          {lines.map(([k, v]) => (
            <div key={k} className="text-[13.5px] leading-snug">
              <div className="text-[11.5px] font-medium tracking-wide text-ink-3 uppercase">{k}</div>
              <div className="mt-0.5">{v}</div>
            </div>
          ))}
        </div>
      </div>
      <Says>Same structure and pacing as the original. Film it on your phone, no ad voice. Want two more versions?</Says>
    </>
  )
}

function Research({ app }: { app: DemoApp }) {
  return (
    <>
      <Ask>What&apos;s top grossing in {app.category}? Find me a gap.</Ask>
      <Used tools={['app_store_charts', 'app_reviews']} />
      <div className="mt-3 overflow-hidden rounded-xl bg-hover ring-1 ring-line">
        <div className="border-b border-line px-3.5 py-2 text-[12px] font-medium text-ink-3">Top grossing · {app.category} · US</div>
        {app.chart.slice(0, 4).map((c) => (
          <div key={c.storeId} className="flex items-center gap-3 border-b border-line px-3.5 py-2.5 last:border-0">
            <span className="num w-4 text-[12.5px] text-ink-3">{c.rank}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.icon && <img src={c.icon} alt="" className="size-8 rounded-lg" />}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-medium">{c.name}</div>
              <div className="truncate text-[12px] text-ink-3">{c.developer}</div>
            </div>
            {c.revenue && <span className="num text-[13px] font-semibold text-brand-ink">{c.revenue}</span>}
          </div>
        ))}
      </div>
      <Says>I read their 1 and 2 star reviews and listed what people keep asking for. Want the app plan, plus the formats that already sold apps like it?</Says>
    </>
  )
}

function Reactions() {
  const clips = ['Shocked', 'Laughing', 'Crying', 'Mind blown']
  return (
    <>
      <Ask>Add a shocked reaction to the first second</Ask>
      <Used tools={['reactions']} />
      <div className="mt-3 grid grid-cols-4 gap-2.5">
        {clips.map((c) => (
          <div key={c} className="flex aspect-[9/14] items-end rounded-xl bg-linear-to-b from-[#2b2c29] to-[#121310] p-2.5">
            <span className="text-[12px] font-medium text-white">{c}</span>
          </div>
        ))}
      </div>
      <Says>The reaction library is coming soon. Lifetime members get all 1,000 clips when it launches.</Says>
    </>
  )
}

/** A button anywhere on the page that opens a tab of the demo and scrolls up to it. */
export function OpenInDemo({ tab, children }: { tab: DemoTab; children: React.ReactNode }) {
  return (
    <button
      onClick={() => {
        window.dispatchEvent(new CustomEvent('vr-demo', { detail: tab }))
        document.getElementById('demo')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }}
      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-card px-4 text-[14px] font-medium ring-1 ring-line-2 hover:bg-hover"
    >
      {children}
      <span aria-hidden>↑</span>
    </button>
  )
}
