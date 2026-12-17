'use client'

import { useEffect, useRef, useState } from 'react'
import type { DiscoverApp, DiscoverPost } from '@/lib/discover'
import { compact, revenue, PLATFORM } from '@/lib/fmt'
import { emojiFor as baseEmoji } from '@/lib/emoji'
import { usePaywall } from '@/components/Paywall'
import { AutoVideo } from '@/components/landing/AutoVideo'
import { CopyPrompt } from '@/components/landing/CopyPrompt'
import { Dropdown, type DropdownOption } from '@/components/reactions/Dropdown'

/** Cards drawn at first and added as the end of the grid comes near. */
const PAGE = 20

type Sort = 'views' | 'revenue'
type Apps = Record<string, DiscoverApp>
export type CardPost = Omit<DiscoverPost, 'reaction' | 'caption'>
/** Only sent to a visitor with an active license: post id -> the prompt and the hook to write. */
export type Unlocked = Record<string, { prompt: string; caption: string }>

const emojiFor = (e: string) => (e === 'Crying' ? '😭' : baseEmoji(e))
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "2026-01-28" -> "Jan 28, 2026", with no time zone math. */
const day = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}` : 'Unknown')
const month = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`
const posts = (n: number) => `${n} ${n === 1 ? 'post' : 'posts'}`

const SORTS: DropdownOption[] = [
  { value: 'views', label: 'Most views' },
  { value: 'revenue', label: 'App revenue' },
]

/** Blurred tiles drawn after the free posts for a visitor with no license. */
const LOCKED_TILES = 20

export function DiscoverGrid({ posts: all, apps, unlocked, lockedCount = 0 }: { posts: CardPost[]; apps: DiscoverApp[]; unlocked?: Unlocked; lockedCount?: number }) {
  const [emotion, setEmotion] = useState('all')
  const [app, setApp] = useState('all')
  const [sort, setSort] = useState<Sort>('views')
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<CardPost | null>(null)
  const more = useRef<HTMLDivElement>(null)
  const byName: Apps = Object.fromEntries(apps.map((a) => [a.name, a]))

  const filtered = all.filter((p) => (emotion === 'all' || p.emotion === emotion) && (app === 'all' || p.app === app))
  // The list arrives sorted by views. For revenue: the app's revenue first, apps with no number last.
  const shown = sort === 'views' ? filtered : [...filtered].sort((a, b) => (byName[b.app]?.revenue ?? -1) - (byName[a.app]?.revenue ?? -1) || b.views - a.views)
  const hasMore = shown.length > limit

  useEffect(() => {
    const el = more.current
    if (!el || !hasMore) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE)
      },
      { rootMargin: '900px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, limit, emotion, app, sort])

  // A new filter or sort starts from the top.
  const pick = (set: (v: string) => void) => (v: string) => {
    set(v)
    setLimit(PAGE)
  }

  const counts = all.reduce<Record<string, number>>((a, p) => ((a[p.emotion] = (a[p.emotion] ?? 0) + 1), a), {})
  const emotionOptions: DropdownOption[] = [
    { value: 'all', label: 'All reactions', count: all.length, emoji: '🎬' },
    ...Object.keys(counts)
      .sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))
      .map((v) => ({ value: v, label: v, count: counts[v], emoji: emojiFor(v) })),
  ]
  const appOptions: DropdownOption[] = [
    { value: 'all', label: 'All apps', count: all.length, emoji: '📱' },
    ...[...apps]
      .sort((a, b) => b.posts - a.posts || a.name.localeCompare(b.name))
      .map((a) => ({ value: a.name, label: a.name, count: a.posts, ...(a.icon ? { image: `/discover/apps/${a.icon}` } : { emoji: '📱' }) })),
  ]

  return (
    <>
      {lockedCount > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <span className="num text-[13.5px] text-ink-2">
            Top {all.length} of {all.length + lockedCount} posts. A license unlocks the rest.
          </span>
          <UnlockButton>Unlock all {all.length + lockedCount} posts</UnlockButton>
        </div>
      )}
      <div className={lockedCount > 0 ? 'hidden' : 'mt-6 flex flex-wrap items-center gap-2.5'}>
        <Dropdown label="Reaction type" options={emotionOptions} value={emotion} onChange={pick(setEmotion)} />
        <Dropdown label="App" options={appOptions} value={app} onChange={pick(setApp)} />
        <Dropdown label="Sort" options={SORTS} value={sort} onChange={pick((v) => setSort(v as Sort))} />
        <span className="num ml-auto text-[13px] text-ink-3">{posts(shown.length)}</span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {shown.slice(0, limit).map((p) => (
          <Card key={p.id} post={p} app={byName[p.app]} onOpen={setOpen} prompt={unlocked?.[p.id]?.prompt} />
        ))}
        {Array.from({ length: Math.min(lockedCount, LOCKED_TILES) }, (_, i) => (
          <LockedCard key={`locked-${i}`} poster={all[i % all.length]?.poster} />
        ))}
      </div>
      {lockedCount > 0 && (
        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <p className="num text-[15px] text-ink-2">{lockedCount} more posts are locked.</p>
          <UnlockButton>Get VolumeReel</UnlockButton>
        </div>
      )}
      {shown.length === 0 && <p className="mt-10 text-center text-[14px] text-ink-3">No posts match both filters.</p>}
      {hasMore && <div ref={more} aria-hidden className="h-px" />}
      {open && (
        <Viewer
          post={open}
          app={byName[open.app]}
          paid={unlocked?.[open.id]}
          list={shown}
          onChange={setOpen}
          onApp={(name) => {
            pick(setApp)(name)
            setOpen(null)
          }}
        />
      )}
    </>
  )
}

/** The app's icon, or its first letter when we have no icon for it. */
function AppIcon({ app, size }: { app: DiscoverApp | undefined; size: number }) {
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.24) }
  if (app?.icon)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/discover/apps/${app.icon}`} alt="" width={size} height={size} loading="lazy" style={style} className="shrink-0 bg-hover object-cover ring-1 ring-line-2" />
  return (
    <span aria-hidden style={{ ...style, fontSize: Math.round(size * 0.45) }} className="flex shrink-0 items-center justify-center bg-hover font-semibold text-ink-3 ring-1 ring-line-2">
      {(app?.name ?? '?').slice(0, 1).toUpperCase()}
    </span>
  )
}

const TAG = 'absolute rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white backdrop-blur-sm'
const LINK = 'text-[12.5px] text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink'

function Eye({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10z" />
      <circle cx="10" cy="10" r="2.4" />
    </svg>
  )
}

/** Copies the prompt for a license holder. For everyone else: a locked button that opens the paywall. The prompt text is only in the page when licensed. */
function PromptButton({ prompt }: { prompt: string | undefined }) {
  const openPaywall = usePaywall()
  if (prompt) return <CopyPrompt text={prompt} />
  return (
    <button
      type="button"
      title="A license unlocks the prompts"
      onClick={openPaywall}
      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-card px-3.5 text-[12.5px] font-medium text-ink ring-1 ring-line-2 transition-colors hover:bg-hover disabled:opacity-60"
    >
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="7" width="10" height="6.5" rx="1.5" />
        <path d="M5.3 7V5.2a2.7 2.7 0 015.4 0V7" />
      </svg>
      Copy prompt
    </button>
  )
}

function UnlockButton({ children }: { children: React.ReactNode }) {
  const openPaywall = usePaywall()
  return (
    <button type="button" onClick={openPaywall} className="btn-shine cursor-pointer rounded-full px-4 py-2.5 text-[13.5px] font-medium whitespace-nowrap">
      {children}
    </button>
  )
}

/** A locked post: a tiny blurred still and a lock. No video, no views, no app, no link. Clicking opens the paywall. */
function LockedCard({ poster }: { poster: string }) {
  const openPaywall = usePaywall()
  return (
    <article className="overflow-hidden rounded-2xl bg-card ring-1 ring-line">
      <button type="button" onClick={openPaywall} aria-label="Unlock this post" className="relative block aspect-[9/16] w-full cursor-pointer overflow-hidden bg-hover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={poster} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover blur-[18px] brightness-75" />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20">
            <svg viewBox="0 0 16 16" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
              <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
              <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
            </svg>
          </span>
        </span>
      </button>
      <div aria-hidden className="p-3">
        <div className="flex items-center gap-2">
          <span className="size-7 shrink-0 rounded-[7px] bg-hover" />
          <span className="h-3 w-24 rounded-full bg-hover" />
        </div>
        <div className="mt-3 h-8 w-28 rounded-full bg-hover" />
      </div>
    </article>
  )
}

/** A card is only: the video, its views, the link to the real post, the app, the prompt. The rest is in the viewer. */
function Card({ post, app, onOpen, prompt }: { post: CardPost; app: DiscoverApp | undefined; onOpen: (p: CardPost) => void; prompt: string | undefined }) {
  return (
    <article className="overflow-hidden rounded-2xl bg-card ring-1 ring-line">
      <div className="relative aspect-[9/16] w-full bg-hover">
        <button type="button" onClick={() => onOpen(post)} className="absolute inset-0 block size-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset" aria-label={`Preview @${post.creator}’s viral post, ${compact(post.views)} views, ${post.app}`}>
          <AutoVideo src={post.preview} poster={post.poster} className="absolute inset-0 size-full object-cover" />
          <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 to-transparent" />
          <span className="num pointer-events-none absolute bottom-2.5 left-3 flex items-center gap-1.5 text-[24px] leading-none font-semibold tracking-tight text-white sm:text-[28px]">
            <Eye className="size-[22px] sm:size-6" />
            {compact(post.views)}
          </span>
        </button>
        <a
          href={post.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          aria-label={`Open the real post on ${PLATFORM[post.platform] ?? 'the platform'} in a new tab`}
          title="Open the real post"
          className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm outline-none hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-brand"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6.5 3.5h-2a1 1 0 00-1 1v7a1 1 0 001 1h7a1 1 0 001-1v-2M9.5 3.5h3v3M12.5 3.5L7.5 8.5" />
          </svg>
        </a>
      </div>
      <div className="p-3">
        <div className="flex items-center gap-2">
          <AppIcon app={app} size={28} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-semibold">{post.app}</div>
            <div className="num truncate text-[12px]">{app?.revenue ? <span className="text-brand-ink">{revenue(app.revenue)}</span> : <span className="text-ink-3">Revenue not tracked</span>}</div>
          </div>
        </div>
        <div className="mt-3">
          <PromptButton prompt={prompt} />
        </div>
      </div>
    </article>
  )
}

function PostPreview({ post }: { post: CardPost }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="relative aspect-[9/16] h-[min(52vh,560px)] shrink-0 self-center bg-black md:h-[min(84vh,760px)] md:self-auto">
      <video src={post.preview} poster={post.poster} controls autoPlay muted loop playsInline
        controlsList="nodownload" onError={() => setFailed(true)} className="size-full object-contain" />
      <span className={`${TAG} top-2 left-2`}>{failed ? 'Preview unavailable' : '3-second preview'}</span>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card px-3 py-2.5">
      <div className="text-[11.5px] text-ink-3">{label}</div>
      <div className="num mt-0.5 text-[15px] font-semibold">{value}</div>
    </div>
  )
}

function Viewer({
  post,
  app,
  paid,
  list,
  onChange,
  onApp,
}: {
  post: CardPost
  app: DiscoverApp | undefined
  /** The prompt and the hook to write, for a license holder only. */
  paid: { prompt: string; caption: string } | undefined
  list: CardPost[]
  onChange: (p: CardPost | null) => void
  onApp: (name: string) => void
}) {
  const i = list.findIndex((p) => p.id === post.id)
  const go = (d: number) => {
    const n = list[(i + d + list.length) % list.length]
    if (n) onChange(n)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onChange(null)
      // On the video itself the arrows belong to the player (seek).
      if ((e.target as HTMLElement | null)?.tagName === 'VIDEO') return
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  })
  const arrow = 'flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-card text-ink-2 ring-1 ring-line hover:text-ink'
  const small = 'flex h-8 cursor-pointer items-center rounded-full bg-hover px-3.5 text-[12.5px] font-medium text-ink-2 ring-1 ring-line-2 hover:text-ink'
  const platform = PLATFORM[post.platform] ?? 'the platform'
  return (
    <div role="dialog" aria-modal="true" aria-label={`${post.app}, ${post.emotion}, by @${post.creator}`} className="fixed inset-0 z-[80] flex items-center justify-center gap-3 bg-black/80 p-3 sm:p-4" onClick={() => onChange(null)}>
      <button type="button" aria-label="Previous" className={`${arrow} max-lg:hidden`} onClick={(e) => (e.stopPropagation(), go(-1))}>
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 3L5 8l5 5" /></svg>
      </button>
      <div className="flex max-h-full w-full max-w-[420px] flex-col overflow-y-auto overscroll-contain rounded-3xl bg-card ring-1 ring-line md:w-auto md:max-w-none md:flex-row md:overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* Phones: a close button that stays on screen above the video, so there is always a way out. */}
        <button
          type="button"
          aria-label="Close"
          onClick={() => onChange(null)}
          className="sticky top-2 z-10 -mb-12 mr-2 flex size-10 shrink-0 cursor-pointer items-center justify-center self-end rounded-full bg-black/70 text-white ring-1 ring-white/25 md:hidden"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>
        </button>
        <PostPreview key={post.id} post={post} />
        <div className="flex min-w-0 flex-col gap-4 p-4 md:w-[340px] md:overflow-y-auto md:p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="num text-[12.5px] text-ink-3">
              {i + 1} of {list.length}
            </span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Previous" className={`${small} lg:hidden`} onClick={() => go(-1)}>Prev</button>
              <button type="button" aria-label="Next" className={`${small} lg:hidden`} onClick={() => go(1)}>Next</button>
              <button type="button" onClick={() => onChange(null)} className={small}>Close</button>
            </div>
          </div>

          <div>
            <div className="num flex items-center gap-2 text-[30px] leading-none font-semibold tracking-tight">
              <Eye className="size-7 text-ink-2" />
              {compact(post.views)}
            </div>
            <div className="mt-3 text-[13px] text-ink-3">
              {post.emotion} · @{post.creator}
            </div>
            <p className="mt-1 text-[14px] leading-snug text-ink-2">{post.idea}.</p>
          </div>

          <div className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line">
            <Stat label="Likes" value={compact(post.likes)} />
            <Stat label="Shares" value={compact(post.shares)} />
            <Stat label="Posted" value={day(post.posted)} />
          </div>

          <div className="rounded-2xl p-3 ring-1 ring-line">
            <div className="flex items-center gap-3">
              <AppIcon app={app} size={44} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-semibold">{post.app}</div>
                {app?.revenue ? (
                  <div className="num text-[13px]">
                    <span className="font-semibold text-brand-ink">{revenue(app.revenue)}</span>
                    <span className="text-ink-3"> estimated{app.checked ? `, ${month(app.checked)}` : ''}</span>
                  </div>
                ) : (
                  <div className="text-[13px] text-ink-3">Revenue not tracked</div>
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {app && (
                <button type="button" onClick={() => onApp(app.name)} className={`${LINK} cursor-pointer`}>
                  All {posts(app.posts)} from {app.name}
                </button>
              )}
              {app?.store && (
                <a href={app.store} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>
                  App Store
                </a>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11.5px] text-ink-3">Hook to write on your video</div>
            {paid ? <div className="mt-0.5 text-[14px]">&ldquo;{paid.caption}&rdquo;</div> : <div className="mt-0.5 text-[13.5px] text-ink-3">Comes with the prompt, for license holders.</div>}
          </div>

          <div className="mt-auto flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>
                View original on {platform}
              </a>
              <PromptButton prompt={paid?.prompt} />
            </div>
            <p className="text-[12px] leading-relaxed text-ink-3">
              Preview of @{post.creator}’s post. Watch the full video on {platform}.
            </p>
          </div>
        </div>
      </div>
      <button type="button" aria-label="Next" className={`${arrow} max-lg:hidden`} onClick={(e) => (e.stopPropagation(), go(1))}>
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3l5 5-5 5" /></svg>
      </button>
    </div>
  )
}
