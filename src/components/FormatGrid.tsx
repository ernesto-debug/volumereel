'use client'

import { useEffect, useRef, useState } from 'react'
import type { Format } from '@/lib/queries'
import { FormatCard } from './FormatCard'

/** First page comes from the server; the rest loads from /api/formats as you scroll. */
export function FormatGrid({ initial, total, query }: { initial: Format[]; total: number; query: string }) {
  const [items, setItems] = useState(initial)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const done = items.length >= total
  const sentinel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = sentinel.current
    if (!el || done) return
    const io = new IntersectionObserver(
      async (entries) => {
        if (!entries[0].isIntersecting || loading) return
        setLoading(true)
        try {
          const r = await fetch(`/api/formats?${query}${query ? '&' : ''}page=${page}`)
          const d = (await r.json()) as { formats: Format[] }
          setItems((x) => [...x, ...d.formats.filter((f) => !x.some((y) => y.id === f.id))])
          setPage((p) => p + 1)
        } finally {
          setLoading(false)
        }
      },
      { rootMargin: '1200px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [page, query, done, loading])

  if (items.length === 0) return <p className="py-24 text-center text-[15px] text-ink-2">Nothing matches. Try another niche or search.</p>

  return (
    <>
      <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {items.map((f) => (
          <FormatCard key={f.id} f={f} />
        ))}
      </div>
      <div ref={sentinel} className="py-10 text-center text-[13px] text-ink-3">
        {done ? `${items.length.toLocaleString()} formats` : loading ? 'Loading…' : ''}
      </div>
    </>
  )
}
