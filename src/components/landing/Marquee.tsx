import type { Format } from '@/lib/queries'
import { compact, revenue } from '@/lib/fmt'

/** A slow strip of real formats with their views and the app's revenue. Pauses on hover. */
export function Marquee({ items }: { items: Format[] }) {
  const row = [...items, ...items]
  return (
    <div className="group relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
      <div className="flex w-max animate-[marquee_80s_linear_infinite] gap-4 group-hover:[animation-play-state:paused]">
        {row.map((f, i) => (
          <a key={`${f.id}-${i}`} href={`/f/${f.id}`} className="w-[200px] shrink-0">
            <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-hover">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.coverUrl && <img src={f.coverUrl} alt="" loading="lazy" className="size-full object-cover" />}
            </div>
            <div className="num mt-2 flex items-center gap-3 text-[12.5px] text-ink-2">
              <span className="font-semibold text-ink">▶ {compact(f.views)}</span>
              <span>♥ {compact(f.likes)}</span>
              {f.shares > 0 && <span>↗ {compact(f.shares)}</span>}
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.app?.iconUrl && <img src={f.app.iconUrl} alt="" className="size-4 rounded" loading="lazy" />}
              <span className="truncate text-[12px] text-ink-3">{f.app?.name}</span>
              {revenue(f.app?.revenueMonth) && <span className="num shrink-0 text-[12px] text-brand-ink">{revenue(f.app?.revenueMonth)}</span>}
            </div>
          </a>
        ))}
      </div>
    </div>
  )
}
