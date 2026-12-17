'use client'

import { useEffect, useState } from 'react'

export interface BuyButtonProps {
  kind: 'lifetime' | 'pack'
  slug?: string
  label?: string
  className?: string
}

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-wait disabled:opacity-80'
const BG = 'bg-ink hover:bg-ink/85'
const TEXT = 'text-bg'
const SIZE = 'h-11 px-6 text-[14.5px]'
// text-* utilities that set size/alignment rather than color
const TEXT_NOT_COLOR = /^text-(xs|sm|base|lg|\d*xl|\[[\d.]+(px|rem|em)\]|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/

function has(tokens: string[], test: (utility: string) => boolean) {
  return tokens.some((t) => test(t.slice(t.lastIndexOf(':') + 1)))
}

/**
 * Starts a Stripe Checkout and sends the browser there.
 * `className` is added to the button. A bg-* class replaces the default ink
 * background, a text color class replaces text-bg, and h-* or py-*
 * replaces the default size. Add w-full for a full-width button.
 */
export function BuyButton({ kind, slug, label, className = '' }: BuyButtonProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Coming back from Stripe with the back button restores this page from the
  // bfcache with the spinner still on; reset it.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLoading(false)
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const buy = async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kind === 'pack' ? { kind, slug } : { kind }),
      })
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not start checkout. Try again.')
      window.location.assign(data.url)
    } catch (err) {
      setError(err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'Could not reach checkout. Check your connection.')
      setLoading(false)
    }
  }

  const tokens = className.split(/\s+/).filter(Boolean)
  const classes = [
    BASE,
    has(tokens, (u) => u.startsWith('bg-')) ? '' : BG,
    has(tokens, (u) => u.startsWith('text-') && !TEXT_NOT_COLOR.test(u)) ? '' : TEXT,
    has(tokens, (u) => u.startsWith('h-') || u.startsWith('py-')) ? '' : SIZE,
    ...tokens,
  ]
    .filter(Boolean)
    .join(' ')
  const fullWidth = tokens.includes('w-full')

  return (
    <span className={`${fullWidth ? 'flex w-full' : 'inline-flex'} flex-col items-center`}>
      <button type="button" onClick={buy} disabled={loading} aria-busy={loading} className={classes}>
        {loading && (
          <svg viewBox="0 0 24 24" className="size-4 animate-spin" aria-hidden>
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
            <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        )}
        {loading ? 'Opening checkout…' : (label ?? (kind === 'lifetime' ? 'Get lifetime access' : 'Buy this pack'))}
      </button>
      {error && (
        // w-0 + min-w-full: wraps under the button instead of widening (and shifting) it
        <span role="alert" className="mt-2 w-0 min-w-full text-center text-[12.5px] leading-snug text-red-600">
          {error}
        </span>
      )}
    </span>
  )
}

export default BuyButton
