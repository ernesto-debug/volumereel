'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { FlagStatus } from '@/lib/flag-reasons'

/**
 * A flagged clip's preview on the owner page, playing while on screen. `src` and `poster` are the same URLs the
 * library uses (public/free for a free clip, the license-checked preview route for a locked one), so this page
 * opens no new way to a clip: the owner's own license cookie is what lets a locked preview load.
 */
export function ClipLoop({ src, poster, blur }: { src: string; poster: string; blur: string | null }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.25 })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {blur && <img src={blur} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover blur-[14px]" />}
      <video
        ref={ref}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        disablePictureInPicture
        controlsList="nodownload noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
        className="absolute inset-0 size-full object-cover"
      />
    </>
  )
}

/** Mark fixed / Dismiss (open flags), or Reopen (fixed or dismissed ones). Moves every flag of the clip in this list. */
export function FlagActions({ id, status }: { id: string; status: FlagStatus }) {
  const router = useRouter()
  const [busy, setBusy] = useState<FlagStatus | null>(null)
  const [last, setLast] = useState<FlagStatus | null>(null)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  // The button that says "Saving…": the one clicked, until the page has the new list.
  const saving = busy ?? (pending ? last : null)

  async function move(to: FlagStatus) {
    if (busy || pending) return
    setBusy(to)
    setLast(to)
    setError(null)
    try {
      const res = await fetch('/api/owner/flags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, from: status, to }),
      })
      // 404 = nothing left to move (already done in another tab): the refresh shows the truth either way.
      if (!res.ok && res.status !== 404) throw new Error()
      startTransition(() => router.refresh())
    } catch {
      setError('Could not save that. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const quiet = 'h-8 rounded-full bg-hover px-3.5 text-[12.5px] font-medium text-ink-2 ring-1 ring-line-2 hover:text-ink disabled:opacity-50'
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === 'open' ? (
        <>
          <button type="button" onClick={() => move('fixed')} disabled={!!busy || pending} className="h-8 rounded-full bg-ink px-3.5 text-[12.5px] font-medium text-bg hover:bg-ink/85 disabled:opacity-50">
            {saving === 'fixed' ? 'Saving…' : 'Mark fixed'}
          </button>
          <button type="button" onClick={() => move('dismissed')} disabled={!!busy || pending} className={quiet}>
            {saving === 'dismissed' ? 'Saving…' : 'Dismiss'}
          </button>
        </>
      ) : (
        <button type="button" onClick={() => move('open')} disabled={!!busy || pending} className={quiet}>
          {saving === 'open' ? 'Saving…' : 'Reopen'}
        </button>
      )}
      {error && (
        <span role="alert" className="text-[12.5px] text-red-400">
          {error}
        </span>
      )}
    </div>
  )
}
