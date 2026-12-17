'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePaywall } from '@/components/Paywall'
import { blurUrl, downloadUrl, isFree, posterUrl, previewUrl, type Reaction } from '@/lib/reactions'
import { TileFlagButton } from '@/components/reactions/FlagControl'

/**
 * One reaction: the preview on a loop, and under it either the download (license holders) or a lock.
 * Previews are small and silent; the full size file only comes from the download route.
 * `blurred` = a locked clip shown to someone without a license: only public/blur/<id>.jpg is loaded, a few
 * blobs of colour. The real poster and preview of a locked clip are not public files (see src/lib/reactions.ts),
 * so there is nothing to un-blur in the browser.
 *
 * `onToggle` = the library is in select mode (license holders only): a click picks the tile instead of opening it,
 * and a check circle sits top left. Locked tiles are never given it.
 *
 * `onFlag` = a small "Report a problem" flag next to Download (license holders only, not in select mode).
 */
export function ReactionTile({
  clip,
  access,
  onOpen,
  onFlag,
  blurred,
  onToggle,
  selected,
}: {
  clip: Reaction
  access?: 'locked' | 'unlocked'
  onOpen?: (clip: Reaction) => void
  onFlag?: (clip: Reaction) => void
  blurred?: boolean
  onToggle?: (clip: Reaction, shift: boolean) => void
  selected?: boolean
}) {
  const picking = !!onToggle && !blurred
  const on = picking && !!selected
  const ref = useRef<HTMLVideoElement>(null)
  // Unlock opens the paywall overlay, which continues to checkout at the current price.
  const unlock = usePaywall()

  // Play only while on screen.
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {})
        else v.pause()
      },
      { threshold: 0.25 },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [])

  return (
    <div className={`overflow-hidden rounded-2xl bg-card ring-1 ${on ? 'ring-brand' : 'ring-line'}`}>
      <div className="relative isolate aspect-[9/16] overflow-hidden bg-hover">
        {blurred ? (
          // Locked: the tiny pre-blurred image, smoothed by CSS. No video is loaded and it cannot be opened. Clicking opens the paywall.
          <button type="button" onClick={unlock} aria-label="Unlock this reaction" className="absolute inset-0 block overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={blurUrl(clip)} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover blur-[14px] brightness-75" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex size-11 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20">
                <svg viewBox="0 0 16 16" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                  <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
                  <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
                </svg>
              </span>
            </span>
          </button>
        ) : (
          <>
            {/* A licensed preview comes through a route, so the colour blur holds the tile until the poster lands. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {!isFree(clip.id) && <img src={blurUrl(clip)} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover blur-[14px]" />}
            <video
              ref={ref}
              src={previewUrl(clip)}
              poster={posterUrl(clip)}
              muted
              loop
              playsInline
              preload="none"
              disablePictureInPicture
              controlsList="nodownload noplaybackrate"
              onContextMenu={(e) => e.preventDefault()}
              className="absolute inset-0 size-full object-cover"
            />
            {picking ? (
              <button type="button" aria-pressed={on} onClick={(e) => onToggle(clip, e.shiftKey)} aria-label={`Select ${clip.persona}, ${clip.emotion}`} className="absolute inset-0 cursor-pointer">
                <span className={`absolute top-2.5 left-2.5 flex size-6 items-center justify-center rounded-full ring-1 ${on ? 'bg-brand text-white ring-brand' : 'bg-black/45 text-transparent ring-white/70'}`}>
                  <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 8.4l2.6 2.6L12 5.4" />
                  </svg>
                </span>
              </button>
            ) : (
              onOpen && <button type="button" onClick={() => onOpen(clip)} aria-label={`Open ${clip.persona}, ${clip.emotion}`} className="absolute inset-0 cursor-zoom-in" />
            )}
          </>
        )}
      </div>
      <div className="p-3">
        <Link href={`/reactions/${clip.persona.toLowerCase()}`} className="group flex min-w-0 items-center gap-2.5" title={`All of ${clip.persona}'s reactions`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/personas/${clip.persona.toLowerCase()}.jpg`} alt="" loading="lazy" className="size-9 shrink-0 rounded-full object-cover ring-1 ring-line-2" />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold group-hover:text-brand-ink">{clip.persona}</div>
            <div className="truncate text-[13px] text-ink-2">
              {clip.emotion}
            </div>
          </div>
        </Link>
        {access === 'unlocked' && (
          <div className="mt-2.5 flex gap-1.5">
            <a href={downloadUrl(clip)} download className="btn-shine flex h-8 min-w-0 flex-1 items-center justify-center rounded-full text-[12.5px] font-medium">
              Download
            </a>
            {onFlag && <TileFlagButton clip={clip} onFlag={onFlag} />}
          </div>
        )}
        {access === 'locked' && (
          <button type="button" onClick={unlock} className="mt-2.5 flex h-8 w-full items-center justify-center gap-1.5 rounded-full bg-hover text-[12.5px] font-medium text-ink-2 ring-1 ring-line-2 hover:text-ink">
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
              <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
              <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
            </svg>
            Unlock
          </button>
        )}
      </div>
    </div>
  )
}
