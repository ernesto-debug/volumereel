import Link from 'next/link'
import type { Format } from '@/lib/queries'
import { compact, outlier, revenue } from '@/lib/fmt'
import { Cover } from './Cover'

export function FormatCard({ f }: { f: Format }) {
  const ox = outlier(f.outlier)
  const rev = revenue(f.app?.revenueMonth)
  return (
    <Link href={`/f/${f.id}`} className="group block">
      <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-hover">
        {f.coverUrl && <Cover src={f.coverUrl} className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-black/45 to-transparent" />
        <span className="num absolute bottom-2.5 left-2.5 text-[12.5px] font-semibold text-white drop-shadow">{compact(f.views)} views</span>
        {ox && <span className="absolute top-2.5 left-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11.5px] font-semibold text-white backdrop-blur-sm">{ox}</span>}
        {f.slideshow && <span className="absolute top-2.5 right-2.5 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">Slides</span>}
      </div>
      <div className="mt-2.5 flex items-center gap-2 px-0.5">
        {f.app?.iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={f.app.iconUrl} alt="" className="size-5 shrink-0 rounded-md" loading="lazy" />
        ) : (
          <span className="size-5 shrink-0 rounded-md bg-hover" />
        )}
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{f.app?.name ?? 'Unknown app'}</span>
        {rev && <span className="num shrink-0 text-[12px] text-brand-ink">{rev}</span>}
      </div>
      <p className="mt-1 line-clamp-2 px-0.5 text-[12.5px] leading-snug text-ink-2">{f.hook || ' '}</p>
    </Link>
  )
}
