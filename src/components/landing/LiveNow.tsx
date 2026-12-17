'use client'

import { useEffect, useState } from 'react'

// One look-up shared by every copy on the page, refreshed every 30 seconds while the tab is open.
let current: number | null = null
let started = false
const subs = new Set<() => void>()
function load() {
  fetch('/api/live')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      current = d && typeof d.online === 'number' ? d.online : null
      subs.forEach((f) => f())
    })
    .catch(() => {})
}

/** People on the site in the last 5 minutes, from our analytics. null until known. */
export function useLiveNow(): number | null {
  const [n, setN] = useState<number | null>(current)
  useEffect(() => {
    const f = () => setN(current)
    subs.add(f)
    f()
    if (!started) {
      started = true
      load()
      setInterval(() => {
        if (document.visibilityState === 'visible') load()
      }, 30_000)
    }
    return () => {
      subs.delete(f)
    }
  }, [])
  return n
}

/**
 * "23 people shopping right now". The real count from analytics; it is hidden when it is not known
 * or when fewer than `min` people are on the site, so the page never shows a made-up or an empty-room number.
 */
export function LiveNow({ className = '', min = 3 }: { className?: string; min?: number }) {
  const n = useLiveNow()
  if (n == null || n < min) return null
  return (
    <span className={`num inline-flex items-center gap-2 ${className}`}>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-brand" />
      <span>
        <span className="font-semibold text-ink">{n}</span> people shopping right now
      </span>
    </span>
  )
}
