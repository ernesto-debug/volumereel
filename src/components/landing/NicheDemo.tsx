'use client'

import { useState } from 'react'
import type { Format } from '@/lib/queries'
import { compact, outlier, revenue } from '@/lib/fmt'

/** Pick a niche, see the formats that broke out in it. All real rows, picked on the server. */
export function NicheDemo({ niches }: { niches: { niche: string; formats: Format[] }[] }) {
  const [i, setI] = useState(0)
  const cur = niches[i]
  return (
    <div className="rounded-[28px] bg-card p-3 ring-1 ring-line sm:p-5">
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {niches.map((n, j) => (
          <button
            key={n.niche}
            onClick={() => setI(j)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] whitespace-nowrap ring-1 transition-colors ${
              i === j ? 'bg-ink text-bg ring-ink' : 'bg-card text-ink-2 ring-line-2 hover:text-ink'
            }`}
          >
            {n.niche}
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cur.formats.slice(0, 6).map((f) => (
          <a key={f.id} href={`/f/${f.id}`} className="group block">
            <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.coverUrl && <img src={f.coverUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
              {outlier(f.outlier) && (
                <span className="absolute top-2 left-2 rounded-full bg-black/55 text-white backdrop-blur-sm px-2 py-0.5 text-[11.5px] font-semibold">{outlier(f.outlier)} normal</span>
              )}
              <span className="num absolute bottom-2 left-2 text-[12px] font-semibold text-white drop-shadow">{compact(f.views)} views</span>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.app?.iconUrl && <img src={f.app.iconUrl} alt="" className="size-4 rounded" loading="lazy" />}
              <span className="truncate text-[12.5px] font-medium">{f.app?.name}</span>
            </div>
            {revenue(f.app?.revenueMonth) && <div className="num text-[12px] text-brand-ink">{revenue(f.app?.revenueMonth)}</div>}
          </a>
        ))}
      </div>
    </div>
  )
}
