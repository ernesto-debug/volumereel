'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { compact } from '@/lib/fmt'

/** One row of `pairs` in src/lib/examples.json. VsViral (the server side) picks which ones reach the browser. */
export interface Pair {
  slug: string
  reaction: string
  persona: string
  emotion: string
  creator: string
  views: number
  app: string
  url: string
}

/** A pair plays this many times, then the next one comes up (until the visitor picks one). */
const PLAYS = 2

/**
 * A real viral reaction post next to the VolumeReel clip remade from it.
 * Both clips are the same 2.9 seconds and restart together on every loop, so they stay in step.
 */
export function VsViralPlayer({ pairs: PAIRS }: { pairs: Pair[] }) {
  const [idx, setIdx] = useState(0)
  const [auto, setAuto] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  const real = useRef<HTMLVideoElement>(null)
  const ours = useRef<HTMLVideoElement>(null)
  const count = PAIRS.length
  const pair = PAIRS[idx]

  useEffect(() => {
    const a = real.current
    const b = ours.current
    const el = box.current
    if (!a || !b || !el) return
    let visible = false
    let started = false
    let plays = 0

    const restart = () => {
      a.currentTime = 0
      b.currentTime = 0
      a.play().catch(() => {})
      b.play().catch(() => {})
    }
    const tryStart = () => {
      if (started || !visible || a.readyState < 3 || b.readyState < 3) return
      started = true
      restart()
    }
    const onEnded = () => {
      plays += 1
      if (auto && plays >= PLAYS) setIdx((i) => (i + 1) % count)
      else restart()
    }
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting
        if (!visible) {
          a.pause()
          b.pause()
        } else if (started) {
          // Coming back on screen: line them up again before playing.
          b.currentTime = a.currentTime
          a.play().catch(() => {})
          b.play().catch(() => {})
        } else tryStart()
      },
      { threshold: 0.3 },
    )
    io.observe(el)
    a.addEventListener('canplay', tryStart)
    b.addEventListener('canplay', tryStart)
    a.addEventListener('ended', onEnded)
    tryStart()
    return () => {
      io.disconnect()
      a.removeEventListener('canplay', tryStart)
      b.removeEventListener('canplay', tryStart)
      a.removeEventListener('ended', onEnded)
    }
  }, [idx, auto, count])

  const video = 'absolute inset-0 size-full object-cover'
  const badge = 'absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11.5px] font-medium text-white backdrop-blur-sm sm:text-[12.5px]'

  return (
    <div className="mx-auto mt-14 max-w-[680px]">
      <div ref={box} className="grid grid-cols-2 gap-3 sm:gap-4">
        <figure>
          <div className="relative aspect-[9/16] overflow-hidden rounded-[22px] bg-hover ring-1 ring-line sm:rounded-[28px]">
            <video key={pair.slug} ref={real} src={`/examples/pairs/${pair.slug}-real.mp4`} poster={`/examples/pairs/${pair.slug}-real.jpg`} muted playsInline preload="auto" disablePictureInPicture className={video} />
            <span className={badge}>
              Viral post <span className="num text-white/70">· {compact(pair.views)} views</span>
            </span>
          </div>
          <figcaption className="mt-3 px-1 text-[13px] leading-snug text-ink-3">
            A real creator&apos;s post for {pair.app}.{' '}
            <a href={pair.url} target="_blank" rel="noreferrer nofollow" className="whitespace-nowrap text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
              See the post
            </a>
          </figcaption>
        </figure>
        <figure>
          <div className="relative aspect-[9/16] overflow-hidden rounded-[22px] bg-hover ring-1 ring-brand/60 sm:rounded-[28px]">
            <video key={pair.slug} ref={ours} src={`/examples/pairs/${pair.slug}-ours.mp4`} poster={`/examples/pairs/${pair.slug}-ours.jpg`} muted playsInline preload="auto" disablePictureInPicture className={video} />
            <span className={badge}>
              <span className="size-1.5 rounded-full bg-brand-ink" />
              VolumeReel
            </span>
          </div>
          <figcaption className="mt-3 px-1 text-[13px] leading-snug text-ink-3">
            Our AI clip. {pair.persona}, {pair.emotion.toLowerCase()}.{' '}
            <Link href={`/reactions/${pair.persona.toLowerCase()}`} className="whitespace-nowrap text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
              In the library
            </Link>
          </figcaption>
        </figure>
      </div>

      <div className="mt-8 flex justify-center gap-2 sm:gap-2.5" role="tablist" aria-label="Comparisons">
        {PAIRS.map((p, i) => {
          const on = i === idx
          return (
            <button
              key={p.slug}
              role="tab"
              aria-selected={on}
              aria-label={`${p.persona}, ${compact(p.views)} views`}
              onClick={() => {
                setAuto(false)
                setIdx(i)
              }}
              className={`w-[56px] overflow-hidden rounded-xl bg-card text-left ring-1 transition-opacity sm:w-[68px] ${on ? 'ring-brand' : 'opacity-55 ring-line hover:opacity-100'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/examples/pairs/${p.slug}-ours.jpg`} alt="" loading="lazy" className="aspect-[3/4] w-full object-cover" />
              <span className="num block px-1.5 py-1 text-center text-[11px] text-ink-2">{compact(p.views)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
