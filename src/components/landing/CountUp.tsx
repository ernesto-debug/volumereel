'use client'

import { useEffect, useState } from 'react'

/**
 * The library count in the headline. It runs up fast from a few hundred below the real number, then keeps ticking
 * one by one, slower and slower, for about a minute. It always ends on the true count from reactions.json and never
 * goes past it: the number on the page is never more than what a buyer gets.
 */
export function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(to) // the server and no-JS render show the real number
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const SLOW = 36 // the last clips tick in one at a time
    const start = Math.max(0, to - 320)
    const fastEnd = Math.max(start, to - SLOW)
    let raf = 0
    let timer: ReturnType<typeof setTimeout>
    const t0 = performance.now()
    const FAST_MS = 2600
    const fast = (now: number) => {
      const p = Math.min(1, (now - t0) / FAST_MS)
      const eased = 1 - Math.pow(1 - p, 3)
      setN(Math.round(start + (fastEnd - start) * eased))
      if (p < 1) raf = requestAnimationFrame(fast)
      else slow(fastEnd)
    }
    const slow = (v: number) => {
      if (v >= to) return
      const done = (v - fastEnd) / Math.max(1, to - fastEnd) // 0 -> 1 over the slow part
      timer = setTimeout(() => {
        setN(v + 1)
        slow(v + 1)
      }, 500 + done * done * 3200) // 0.5 s between ticks at first, about 3.7 s by the end
    }
    raf = requestAnimationFrame(fast)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
    }
  }, [to])
  return <span className="num tabular-nums">{n.toLocaleString('en-US')}</span>
}
