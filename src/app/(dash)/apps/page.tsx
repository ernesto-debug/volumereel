import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getApps, getNiches } from '@/lib/queries'
import { compact, revenue } from '@/lib/fmt'

export const metadata: Metadata = {
  title: 'Apps that go viral',
  description: 'Apps behind the viral video formats, with what they earn and every format they ran.',
}

export default function AppsPage({ searchParams }: PageProps<'/apps'>) {
  return (
    <>
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Apps</h1>
      <p className="mt-1 mb-6 text-[14.5px] text-ink-2">The apps behind the formats, sorted by what they earn.</p>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-hover" />}>
        <AppsList searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function AppsList({ searchParams }: { searchParams: PageProps<'/apps'>['searchParams'] }) {
  const sp = await searchParams
  const niche = typeof sp.niche === 'string' ? sp.niche.slice(0, 60) : undefined
  const sort = sp.sort === 'formats' || sp.sort === 'views' ? sp.sort : 'revenue'
  const [apps, niches] = await Promise.all([getApps({ niche, sort }), getNiches()])
  const href = (p: Record<string, string | undefined>) => {
    const q = new URLSearchParams()
    const next = { niche, sort: sort === 'revenue' ? undefined : sort, ...p }
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v)
    return `/apps${q.size ? `?${q}` : ''}`
  }
  return (
    <>
      <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
        <Chip href={href({ niche: undefined })} on={!niche}>
          All niches
        </Chip>
        {niches.map((n) => (
          <Chip key={n.niche} href={href({ niche: n.niche })} on={niche === n.niche}>
            {n.niche}
          </Chip>
        ))}
      </div>
      <div className="mb-6 flex gap-4 text-[13px]">
        {(
          [
            ['revenue', 'Most revenue'],
            ['formats', 'Most formats'],
            ['views', 'Biggest video'],
          ] as const
        ).map(([k, label]) => (
          <Link key={k} href={href({ sort: k === 'revenue' ? undefined : k })} className={sort === k ? 'font-medium text-ink' : 'text-ink-3 hover:text-ink'}>
            {label}
          </Link>
        ))}
      </div>
      <div className="divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
        {apps.map((a, i) => (
          <Link key={a.id} href={`/apps/${a.slug}`} className="flex items-center gap-4 px-4 py-3 hover:bg-hover">
            <span className="num w-6 shrink-0 text-right text-[12.5px] text-ink-3">{i + 1}</span>
            {a.iconUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.iconUrl} alt="" className="size-10 shrink-0 rounded-xl" loading="lazy" />
            ) : (
              <span className="size-10 shrink-0 rounded-xl bg-hover" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-medium">{a.name}</div>
              <div className="truncate text-[12.5px] text-ink-3">{a.niche ?? 'App'}</div>
            </div>
            <div className="hidden w-28 text-right sm:block">
              <div className="num text-[13.5px]">{compact(a.formatCount)}</div>
              <div className="text-[11.5px] text-ink-3">formats</div>
            </div>
            <div className="w-24 text-right">
              <div className={`num text-[13.5px] font-semibold ${a.revenueMonth ? 'text-brand-ink' : 'text-ink-3'}`}>{revenue(a.revenueMonth) ?? '–'}</div>
              <div className="text-[11.5px] text-ink-3">revenue</div>
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}

function Chip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] whitespace-nowrap ring-1 ${on ? 'bg-ink text-bg ring-ink' : 'bg-card text-ink-2 ring-line-2 hover:text-ink'}`}
    >
      {children}
    </Link>
  )
}
