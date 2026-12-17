'use client'

import { useEffect, useState } from 'react'

/**
 * Counts down to the start of the live call (a real, fixed moment: CALL_PLAN.startsAt).
 * Nothing is drawn until the browser has the time, so the server and the browser never disagree.
 */
export function CallCountdown({ startsAt, className = '' }: { startsAt: string; className?: string }) {
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    const end = Date.parse(startsAt)
    const tick = () => setLeft(Math.max(0, end - Date.now()))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [startsAt])
  if (left == null) return <span className={`num ${className}`} aria-hidden>&nbsp;</span>
  if (left === 0) return <span className={`num ${className}`}>Starting now</span>
  const s = Math.floor(left / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const two = (n: number) => String(n).padStart(2, '0')
  const parts: [string, string][] = d > 0 ? [[String(d), 'd'], [two(h), 'h'], [two(m), 'm'], [two(s % 60), 's']] : [[two(h), 'h'], [two(m), 'm'], [two(s % 60), 's']]
  return (
    <span className={`num inline-flex items-baseline gap-1.5 ${className}`} role="timer" aria-label={`Starts in ${d} days, ${h} hours and ${m} minutes`}>
      {parts.map(([n, u]) => (
        <span key={u}>
          <span className="font-semibold text-ink">{n}</span>
          <span className="text-ink-3">{u}</span>
        </span>
      ))}
    </span>
  )
}
