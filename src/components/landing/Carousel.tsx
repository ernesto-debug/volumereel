'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * A plain horizontal row of cards: swipe (or trackpad) to move, snap per card, arrows on desktop.
 * The cards are server-rendered children; this only scrolls them.
 */
export function Carousel({ title, gray, children }: { title: string; gray?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })

  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 })
  }, [])

  useEffect(() => {
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [update])

  const move = (dir: 1 | -1) => {
    const el = ref.current
    if (!el) return
    const card = el.firstElementChild as HTMLElement | null
    const step = card ? card.offsetWidth + 12 : el.clientWidth * 0.8
    el.scrollBy({ left: dir * step, behavior: 'smooth' })
  }

  return (
    <div className="mx-auto max-w-6xl">
      <h2 className="px-4 text-center text-[38px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:px-6 sm:text-[52px]">
        {title}
        {gray && (
          <>
            <br />
            <span className="text-ink-3">{gray}</span>
          </>
        )}
      </h2>
      <div className={`mt-6 flex justify-center gap-2 max-sm:hidden ${edge.start && edge.end ? 'hidden' : ''}`}>
        <Arrow dir={-1} disabled={edge.start} onClick={() => move(-1)} />
        <Arrow dir={1} disabled={edge.end} onClick={() => move(1)} />
      </div>
      <div
        ref={ref}
        onScroll={update}
        className="no-scrollbar mt-10 flex snap-x lg:justify-center snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:scroll-px-6 sm:px-6"
      >
        {children}
      </div>
    </div>
  )
}

function Arrow({ dir, disabled, onClick }: { dir: 1 | -1; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === 1 ? 'Next case study' : 'Previous case study'}
      className="flex size-10 items-center justify-center rounded-full text-ink-2 ring-1 ring-line-2 transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-30"
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={dir === 1 ? 'M6 3.5L10.5 8 6 12.5' : 'M10 3.5L5.5 8 10 12.5'} />
      </svg>
    </button>
  )
}
