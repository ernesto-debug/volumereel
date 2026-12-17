'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { HookBankData, HookCard } from '@/lib/hook-types'
import { compact, PLATFORM } from '@/lib/fmt'
import { emojiFor } from '@/lib/emoji'
import { usePaywall } from '@/components/Paywall'
import { BuyCta } from '@/components/landing/BuyCta'
import { Dropdown, type DropdownOption } from '@/components/reactions/Dropdown'

/** Rows drawn at first and added as the end of the list comes near. */
const PAGE = 40
/** Grey placeholder rows drawn under the free hooks for a visitor with no license. */
const LOCKED_ROWS = 4
const APP_KEY = 'vr_hook_app'

type Sort = 'views' | 'short'
const SORTS: DropdownOption[] = [
  { value: 'views', label: 'Most views' },
  { value: 'short', label: 'Shortest first' },
]

// The buyer's app name: a convenience kept in this browser only (it can come back empty, which is fine).
let appName = ''
let appLoaded = false
const appListeners = new Set<() => void>()
function readApp() {
  if (!appLoaded) {
    appLoaded = true
    try {
      appName = localStorage.getItem(APP_KEY) ?? ''
    } catch {}
  }
  return appName
}
function subscribeApp(l: () => void) {
  appListeners.add(l)
  return () => {
    appListeners.delete(l)
  }
}
function changeApp(v: string) {
  appName = v
  try {
    localStorage.setItem(APP_KEY, v)
  } catch {}
  appListeners.forEach((l) => l())
}

const words = (t: string) => t.split(/\s+/).length
/** The hook as it will be pasted: [app] becomes the buyer's app name once they type one. */
const fill = (text: string, app: string) => (app.trim() ? text.replaceAll('[app]', app.trim()) : text)

/**
 * The hook bank: search, three filters, a sort and one-click copy. Text only.
 * With a license `data.hooks` is every hook. Without one it is the free sample and `data.locked` holds only the tags
 * of the rest, so the filters can say how many hooks are locked without the page holding their text.
 */
export function HookBank({ data, licensed }: { data: HookBankData; licensed: boolean }) {
  const app = useSyncExternalStore(subscribeApp, readApp, () => '')
  const [q, setQ] = useState('')
  const [emotion, setEmotion] = useState('all')
  const [niche, setNiche] = useState('all')
  const [format, setFormat] = useState('all')
  const [sort, setSort] = useState<Sort>('views')
  const [limit, setLimit] = useState(PAGE)
  const more = useRef<HTMLDivElement>(null)

  const query = q.trim().toLowerCase()
  const tagMatch = (e: string, n: string, f: string) => (emotion === 'all' || e === emotion) && (niche === 'all' || n === niche) && (format === 'all' || f === format)
  const filtered = data.hooks.filter(
    (h) => tagMatch(h.emotion, h.niche, h.format) && (!query || `${h.text} ${h.app ?? ''} ${h.creator ?? ''}`.toLowerCase().includes(query)),
  )
  const shown = sort === 'views' ? filtered : [...filtered].sort((a, b) => words(a.text) - words(b.text) || b.views - a.views)
  const hasMore = shown.length > limit
  const locked = data.locked ?? []
  const lockedHere = locked.filter(([e, n, f]) => tagMatch(data.emotions[e], data.niches[n], data.formats[f])).length

  useEffect(() => {
    const el = more.current
    if (!el || !hasMore) return
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setLimit((n) => n + PAGE), { rootMargin: '900px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, limit, emotion, niche, format, sort, query])

  // A new filter or sort starts from the top.
  const pick = (set: (v: string) => void) => (v: string) => {
    set(v)
    setLimit(PAGE)
  }

  // Counts over the whole bank: the hooks in the page plus the tags of the locked ones.
  const count = (key: 'emotion' | 'niche' | 'format', list: string[], i: 0 | 1 | 2) => {
    const c: Record<string, number> = {}
    for (const h of data.hooks) c[h[key]] = (c[h[key]] ?? 0) + 1
    for (const t of locked) c[list[t[i]]] = (c[list[t[i]]] ?? 0) + 1
    return c
  }
  const ec = count('emotion', data.emotions, 0)
  const nc = count('niche', data.niches, 1)
  const fc = count('format', data.formats, 2)
  const emotionOptions: DropdownOption[] = [
    { value: 'all', label: 'All reactions', count: data.total, emoji: '🎬' },
    ...data.emotions.map((e) => ({ value: e, label: e, count: ec[e] ?? 0, emoji: emojiFor(e) })),
  ]
  const nicheOptions: DropdownOption[] = [{ value: 'all', label: 'All niches', count: data.total }, ...data.niches.map((n) => ({ value: n, label: n, count: nc[n] ?? 0 }))]
  const formatOptions: DropdownOption[] = [{ value: 'all', label: 'All formats', count: data.total }, ...data.formats.map((f) => ({ value: f, label: f, count: fc[f] ?? 0 }))]

  const field =
    'h-10 rounded-full bg-card px-4 text-[13.5px] text-ink ring-1 ring-line outline-none placeholder:text-ink-3 hover:ring-line-2 focus:ring-line-2'

  return (
    <>
      {!licensed && (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-line sm:mt-6 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <div className="num text-[15px] font-semibold">
              {data.hooks.length} free. Unlock all {data.total.toLocaleString('en-US')} with one payment.
            </div>
            <p className="mt-0.5 text-[14px] text-ink-2">Same license as the reactions. Every hook, search, and every new one we add.</p>
          </div>
          <BuyCta size="md" className="max-sm:hidden" />
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <label className="relative">
          <span className="sr-only">Your app&apos;s name</span>
          <input value={app} onChange={(e) => changeApp(e.target.value)} placeholder="Your app's name" maxLength={40} className={`${field} w-[170px] pl-9`} />
          <svg viewBox="0 0 16 16" className="pointer-events-none absolute top-3 left-3.5 size-4 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="4.5" y="1.5" width="7" height="13" rx="1.8" />
            <path d="M7 12.5h2" />
          </svg>
        </label>
        <label className="relative min-w-[200px] flex-1 sm:max-w-[320px]">
          <span className="sr-only">Search hooks</span>
          <input
            type="search"
            value={q}
            onChange={(e) => pick(setQ)(e.target.value)}
            placeholder={licensed ? `Search ${data.total.toLocaleString('en-US')} hooks` : 'Search the free hooks'}
            className={`${field} w-full pl-9`}
          />
          <svg viewBox="0 0 16 16" className="pointer-events-none absolute top-3 left-3.5 size-4 text-ink-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5L14 14" />
          </svg>
        </label>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
        <Dropdown label="Reaction" options={emotionOptions} value={emotion} onChange={pick(setEmotion)} />
        <Dropdown label="Niche" options={nicheOptions} value={niche} onChange={pick(setNiche)} />
        <Dropdown label="Format" options={formatOptions} value={format} onChange={pick(setFormat)} />
        <Dropdown label="Sort" options={SORTS} value={sort} onChange={pick((v) => setSort(v as Sort))} />
        <span className="num ml-auto text-[13px] text-ink-3">
          {licensed || query ? `${shown.length.toLocaleString('en-US')} ${shown.length === 1 ? 'hook' : 'hooks'}` : `${shown.length} free · ${lockedHere.toLocaleString('en-US')} locked`}
        </span>
      </div>

      <ul className="mt-5 divide-y divide-line overflow-hidden rounded-2xl bg-card ring-1 ring-line">
        {shown.slice(0, limit).map((h) => (
          <Row key={h.id} hook={h} app={app} />
        ))}
        {!licensed && !query && lockedHere > 0 && Array.from({ length: Math.min(lockedHere, LOCKED_ROWS) }, (_, i) => <LockedRow key={`locked-${i}`} n={i} />)}
        {shown.length === 0 && (licensed || query || lockedHere === 0) && (
          <li className="px-5 py-10 text-center text-[14px] text-ink-3">{query && !licensed ? 'None of the free hooks match. A license searches all of them.' : 'No hooks match these filters.'}</li>
        )}
      </ul>
      {hasMore && <div ref={more} aria-hidden className="h-px" />}

      {!licensed && lockedHere > 0 && (
        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <p className="num text-[15px] text-ink-2">
            {lockedHere.toLocaleString('en-US')} more {emotion === 'all' && niche === 'all' && format === 'all' ? '' : 'matching '}hooks are locked.
          </p>
          <BuyCta size="md" />
        </div>
      )}

    </>
  )
}

/** The hook text, with [app] shown as a chip (or the buyer's app name once typed). */
function HookText({ text, app }: { text: string; app: string }) {
  const parts = text.split(/(\[app\])/g)
  return (
    <>
      {parts.map((p, i) =>
        p === '[app]' ? (
          <span key={i} className="rounded-md bg-brand-soft px-1 text-brand-ink">
            {app.trim() || '[app]'}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

function Dot() {
  return <span aria-hidden className="text-line-2">·</span>
}

/** One hook: the text, a small line about where it is from, and Copy. Text only: no clip loads on this page. */
function Row({ hook: h, app }: { hook: HookCard; app: string }) {
  const where = h.source === 'ours' ? 'our post' : h.platform ? PLATFORM[h.platform] ?? 'the post' : 'the post'
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="text-[16px] leading-snug font-medium text-ink">
          <HookText text={h.text} app={app} />
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-3">
          <span>
            {emojiFor(h.emotion)} {h.emotion}
          </span>
          <Dot />
          <span>{h.niche}</span>
          <Dot />
          <span>{h.format}</span>
          <Dot />
          {h.url ? (
            <a href={h.url} target="_blank" rel="noopener noreferrer nofollow" title={`Open ${where} in a new tab`} className="num text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
              {compact(h.views)} views
            </a>
          ) : (
            <span className="num text-ink-2">{compact(h.views)} views</span>
          )}
          {(h.app || h.creator) && <span className="truncate">{h.source === 'ours' ? `${h.app}, our own post` : h.app ? `${h.app} · @${h.creator}` : `@${h.creator}`}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center">
        <CopyButton text={fill(h.text, app)} />
      </div>
    </li>
  )
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Older Safari or no permission: copy through a hidden field.
      const el = document.createElement('textarea')
      el.value = text
      el.setAttribute('readonly', '')
      el.style.position = 'fixed'
      el.style.opacity = '0'
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      el.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? 'Copied' : `Copy: ${text}`}
      className={`inline-flex h-8 min-w-[84px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium ring-1 transition-colors ${
        copied ? 'bg-brand-soft text-brand-ink ring-brand/40' : 'bg-card text-ink ring-line-2 hover:bg-hover'
      }`}
    >
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {copied ? <path d="M3.5 8.5l3 3 6-7" /> : <path d="M5.5 5.5v-2a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1h-2M3.5 5.5h6a1 1 0 011 1v6a1 1 0 01-1 1h-6a1 1 0 01-1-1v-6a1 1 0 011-1z" />}
      </svg>
      {copied ? 'Copied' : label}
    </button>
  )
}

/** A locked hook: grey bars and a lock. No text, no views, no source. Clicking opens the paywall. */
function LockedRow({ n }: { n: number }) {
  const openPaywall = usePaywall()
  const widths = ['w-[62%]', 'w-[48%]', 'w-[70%]', 'w-[40%]']
  return (
    <li>
      <button type="button" onClick={openPaywall} aria-label="Unlock this hook" className="flex w-full cursor-pointer items-center gap-4 px-4 py-4 text-left hover:bg-hover/60 sm:px-5">
        <span className="min-w-0 flex-1" aria-hidden>
          <span className={`block h-3.5 rounded-full bg-hover ${widths[n % widths.length]}`} />
          <span className="mt-2.5 block h-2.5 w-40 rounded-full bg-hover/70" />
        </span>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-3 ring-1 ring-line-2">
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
            <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
            <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
          </svg>
        </span>
      </button>
    </li>
  )
}

