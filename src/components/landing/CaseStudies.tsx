import type { ReactNode } from 'react'
import cases from '@/lib/case-studies.json'
import { Carousel } from './Carousel'
import { Eye } from './PrayerLock'

/** A third-party post about VolumeReel. Fill src/lib/case-studies.json; nothing shows until there is a real one. */
type Tweet = { url: string; name: string; handle: string; avatar?: string; text: string; image?: string; views?: string; date?: string }
const TWEETS = cases.tweets as Tweet[]

/** "Plus, a few case studies": other people's results (tweets from case-studies.json) and the DM. */
export function CaseStudies() {
  return (
    <Carousel title="Plus, a few case studies.">
      {TWEETS.map((t) => (
        <Card key={t.url}>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {t.avatar && <img src={t.avatar} alt="" className="size-10 rounded-full object-cover" />}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold">{t.name}</div>
              <div className="truncate text-[13.5px] text-ink-3">@{t.handle}</div>
            </div>
            <svg viewBox="0 0 24 24" className="size-[18px] shrink-0 text-ink-2" fill="currentColor" aria-label="X">
              <path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L1.8 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.2 4.7H5.4l11.3 14.5z" />
            </svg>
          </div>
          <p className="mt-4 text-[15px] leading-snug whitespace-pre-line text-ink">{t.text}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {t.image && <img src={t.image} alt="" loading="lazy" className="mt-4 block h-auto w-full rounded-xl ring-1 ring-line" />}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-4 text-[12.5px] text-ink-3">
            <span className="flex items-center gap-1.5">
              {t.views && (
                <>
                  <Eye className="size-[14px]" /> {t.views} views
                </>
              )}
              {t.date && <span>{t.views ? ', ' : ''}{t.date}</span>}
            </span>
            <a href={t.url} target="_blank" rel="noopener noreferrer nofollow" className="whitespace-nowrap text-brand-ink underline decoration-brand/40 underline-offset-4 hover:decoration-brand-ink">
              Read the post on X
            </a>
          </div>
        </Card>
      ))}

      <Card>
        <p className="text-[20px] leading-snug font-medium text-ink">&ldquo;thanks for access to this, it&apos;s great!&rdquo;</p>
        <div className="mt-4 rounded-xl bg-black ring-1 ring-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/examples/my-app/dm-access.jpg" width={900} height={604} alt="A DM. Me: you now have access to volumereel. Them: thanks for access to this, it's great! Me: thats awesome, happy to hear" loading="lazy" className="block h-auto w-full rounded-xl" />
        </div>
        <p className="mt-auto pt-4 text-[12.5px] leading-snug text-ink-3">From my DMs, after I gave someone access. I kept their name out.</p>
      </Card>
    </Carousel>
  )
}

function Card({ children }: { children: ReactNode }) {
  return <article className="flex w-[84vw] max-w-[400px] shrink-0 snap-start flex-col rounded-2xl bg-card p-5 ring-1 ring-line sm:w-[400px]">{children}</article>
}
