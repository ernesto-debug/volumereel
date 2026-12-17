'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { categoryLabel } from '@/lib/fmt'

/** Niche chips, format type, sort and search. Every change rewrites the URL, so a view can be shared. */
export function FilterBar({
  niches,
  categories,
  total,
}: {
  niches: { niche: string; formats: number }[]
  categories: { category: string; formats: number }[]
  total: number
}) {
  const router = useRouter()
  const path = usePathname()
  const params = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (patch.sort === 'shuffle') next.set('seed', Math.random().toString(36).slice(2, 7))
    if (patch.sort && patch.sort !== 'shuffle') next.delete('seed')
    router.push(`${path}${next.size ? `?${next}` : ''}`, { scroll: false })
  }

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') ?? '') !== q.trim()) set({ q: q.trim() || null })
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const niche = params.get('niche')
  const category = params.get('category') ?? ''
  const sort = params.get('sort') ?? 'top'

  return (
    <div className="sticky top-[calc(76px+var(--sale-h))] z-20 md:top-(--sale-h) -mx-4 mb-6 border-b border-line bg-bg/90 px-4 pt-3 pb-3 backdrop-blur-md sm:-mx-6 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search hooks or apps: pov, screen time, bible, gym…"
          className="h-10 min-w-0 flex-1 rounded-full bg-card px-4 text-[14px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40 sm:max-w-md"
        />
        <Pick value={category} onChange={(v) => set({ category: v || null })}>
          <option value="">All formats</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {categoryLabel(c.category)}
            </option>
          ))}
        </Pick>
        <Pick value={sort} onChange={(v) => set({ sort: v === 'top' ? null : v })}>
          <option value="top">Most views</option>
          <option value="outliers">Biggest outliers</option>
          <option value="new">Newest</option>
          <option value="shuffle">Shuffle</option>
        </Pick>
        <span className="num ml-auto hidden text-[12.5px] text-ink-3 sm:block">{total.toLocaleString()} formats</span>
      </div>
      <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
        <Chip on={!niche} onClick={() => set({ niche: null })}>
          All niches
        </Chip>
        {niches.map((n) => (
          <Chip key={n.niche} on={niche === n.niche} onClick={() => set({ niche: n.niche })}>
            {n.niche}
          </Chip>
        ))}
      </div>
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] whitespace-nowrap ring-1 transition-colors ${
        on ? 'bg-ink text-bg ring-ink' : 'bg-card text-ink-2 ring-line-2 hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

function Pick({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <span className="relative inline-flex">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 appearance-none rounded-full bg-card pr-9 pl-4 text-[13.5px] font-medium ring-1 ring-line-2 outline-none hover:bg-hover"
      >
        {children}
      </select>
      <svg viewBox="0 0 12 12" className="pointer-events-none absolute top-1/2 right-3.5 size-2.5 -translate-y-1/2 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3 4.5l3 3 3-3" />
      </svg>
    </span>
  )
}
