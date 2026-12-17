import data from '@/lib/prayerlock.json'
import { HoverVideo } from './HoverVideo'

const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M` : `${Math.round(n / 1000)}K`)


export function PrayerLock() {
  return (
    <div className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
      <figure className="mx-auto max-w-3xl text-center">
        <blockquote className="text-[20px] leading-relaxed text-ink sm:text-[24px]">
          &ldquo;I&apos;m the co-founder of Prayer Lock. Our app made $150K a month, and reaction UGC was a big part of what got it there. These are our own pages.&rdquo;
        </blockquote>
        <figcaption className="mt-4 text-[14px] text-ink-3">Ernesto, co-founder of Prayer Lock, founder of VolumeReel</figcaption>
      </figure>
      <div className="-mx-4 mt-8 flex gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {data.posts.map((p) => (
          <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Open the post by @${p.creator}`} className="relative block aspect-[9/16] w-[150px] shrink-0 overflow-hidden rounded-2xl bg-hover ring-1 ring-line sm:w-auto">
            <HoverVideo src={p.img.replace('.jpg', '.mp4')} poster={p.img} className="absolute inset-0 size-full object-cover" />
            <span className="pointer-events-none absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-10 pb-2.5">
              <span className="num flex items-center gap-1.5 text-[20px] leading-none font-semibold text-white">
                <Eye /> {short(p.views)}
              </span>
              <span className="mt-1 block truncate text-[11.5px] text-white/75">@{p.creator}</span>
            </span>
          </a>
        ))}
      </div>
      <p className="mx-auto mt-4 max-w-2xl text-center text-[13px] text-ink-3">
        Real posts from @ashley.prayerlock and @sofia.prayerlock, tracked in ViewTrack. {data.videos} videos, {short(data.views)} views between them.
      </p>
    </div>
  )
}

export function Eye({ className = 'size-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M1.8 10S4.8 4.2 10 4.2 18.2 10 18.2 10 15.2 15.8 10 15.8 1.8 10 1.8 10z" />
      <circle cx="10" cy="10" r="2.6" />
    </svg>
  )
}
