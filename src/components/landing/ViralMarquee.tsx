import data from '@/lib/examples.json'
import { compact } from '@/lib/fmt'
import { isHiddenApp } from '@/lib/hidden-apps'
import { AutoVideo } from './AutoVideo'

/**
 * Real reaction-hook posts by real creators (not VolumeReel clips), sliding on a loop.
 * Same build as ReactionSlider (list drawn twice, padding instead of gap), moving the other way.
 */
export function ViralMarquee() {
  const posts = data.viral.filter((p) => !isHiddenApp(p.app))
  return (
    <div className="group overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_5%,#000_95%,transparent)]">
      <div className="flex w-max animate-[marquee_60s_linear_infinite] [animation-direction:reverse] group-hover:[animation-play-state:paused]">
        {[...posts, ...posts].map((p, i) => (
          <div key={`${p.id}-${i}`} className="w-[172px] shrink-0 pr-3 sm:w-[212px]" aria-hidden={i >= posts.length || undefined}>
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer nofollow"
              tabIndex={i >= posts.length ? -1 : undefined}
              className="block overflow-hidden rounded-2xl bg-card ring-1 ring-line hover:ring-line-2"
            >
              <div className="relative aspect-[9/16] bg-hover">
                <AutoVideo src={`/examples/viral/${p.id}.mp4`} poster={`/examples/viral/${p.id}.jpg`} className="absolute inset-0 size-full object-cover" />
                <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white backdrop-blur-sm">Real post</span>
              </div>
              <div className="p-3">
                <div className="num text-[15px] font-semibold">{compact(p.views)} views</div>
                <div className="truncate text-[12.5px] text-ink-3">
                  {p.app} · @{p.creator}
                </div>
              </div>
            </a>
          </div>
        ))}
      </div>
    </div>
  )
}
