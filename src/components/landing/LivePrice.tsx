'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { usd } from '@/lib/flash-sale'
import { parseXPost } from '@/lib/discount-link'
import { noteRegion, priceUrl } from '@/lib/dev-price'
import { LiveNow } from './LiveNow'

/** The flash sale as the server reported it (src/lib/flash-sale.ts, GET /api/price). */
export interface SaleInfo {
  percentOff: number
  /** What the plain lifetime plan costs in the sale. */
  priceCents: number
  /** Its normal price, struck through next to the sale price. */
  regularCents: number
  startsAtMs: number
  endsAtMs: number
  /** Lifetime licenses bought since the sale started, counted by the server. null when not counted. */
  soldInSale: number | null
  /** The X post the discount is tied to ("Take me there"). The server sends a sale only when it has one. */
  postUrl: string
}

interface Price {
  priceCents: number
  nextPriceCents: number | null
  leftAtThisPrice: number | null
  sold: number
  tiersCents: number[]
  every: number
  /** Spots in each tier below the peak. */
  sizes?: number[]
  /** Extra spots added to the tier that is open now. */
  bonusAtThisPrice?: number
  /** What the call plan costs now. null when it is closed (or not known yet). */
  callPriceCents?: number | null
  /** Seats left on the call, counted by the server. null when the call is closed (or not known yet). */
  callSeatsLeft?: number | null
  /** False until the live price has come back. Nothing on the page states a price or a spot count before that. */
  known?: boolean
  /** The flash sale, or null when there is none. */
  sale?: SaleInfo | null
  /** This visitor's price in the price test ("49"), or null when no test is running (src/lib/billing/price-test.ts). */
  priceVariant?: string | null
  /** "IN" when this visitor has the regional price (src/lib/billing/price-test.ts), else null. */
  region?: string | null
}

const dollars = (c: number) => `$${Math.round(c / 100)}`

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

/** The sale from an /api/price answer, or null if it is missing or does not add up. */
function readSale(v: unknown, regularCents: number): SaleInfo | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const startsAtMs = typeof o.startsAt === 'string' ? Date.parse(o.startsAt) : NaN
  const endsAtMs = typeof o.endsAt === 'string' ? Date.parse(o.endsAt) : NaN
  if (!isCount(o.priceCents) || o.regularCents !== regularCents || o.priceCents <= 0 || o.priceCents >= regularCents) return null
  if (!isCount(o.percentOff) || !Number.isFinite(startsAtMs) || !Number.isFinite(endsAtMs) || endsAtMs <= startsAtMs) return null
  // No post, no discount: the whole sale hangs on the link the buyer has to open and copy.
  const post = parseXPost(o.postUrl)
  if (!post) return null
  return { percentOff: o.percentOff, priceCents: o.priceCents, regularCents, startsAtMs, endsAtMs, soldInSale: isCount(o.soldInSale) ? o.soldInSale : null, postUrl: post.url }
}

// The visitor's clock against the server's, in ms. Only a clear difference is corrected (latency is noise), so a device
// set to the wrong time still counts down to the real end. `now` in the answer plus the edge cache's Age is the server's time.
let skewMs = 0

const UNKNOWN: Price = { priceCents: 0, nextPriceCents: null, leftAtThisPrice: null, sold: 0, tiersCents: [4900, 7000, 9900, 14900, 19700, 24000, 30000, 39700, 49700], every: 10, sizes: [10, 10, 492, 30, 30, 30, 30, 30], known: false, sale: null }
let current: Price = UNKNOWN
let refresh: ReturnType<typeof setInterval> | undefined
function refreshVisiblePrice() {
  if (document.visibilityState === 'visible') load()
}
const subs = new Set<() => void>()

/**
 * Takes an /api/price answer into the shared price (the paywall calls this with the answer it asked for, so the
 * whole page agrees). `ageSec` is the answer's Age header. False if the answer is not a price.
 */
export function acceptPrice(d: unknown, ageSec = 0): boolean {
  if (!d || typeof d !== 'object') return false
  const o = d as Record<string, unknown>
  if (typeof o.priceCents !== 'number' || !Array.isArray(o.tiersCents)) return false
  const sale = readSale(o.sale, o.priceCents)
  const serverNow = o.sale && typeof (o.sale as { now?: unknown }).now === 'number' ? (o.sale as { now: number }).now : null
  if (sale && serverNow != null) {
    const skew = serverNow + Math.max(0, ageSec) * 1000 - Date.now()
    skewMs = Math.abs(skew) > 5000 ? skew : 0
  }
  const priceVariant = typeof o.priceVariant === 'string' && /^\d{1,7}$/.test(o.priceVariant) ? o.priceVariant : null
  const region = typeof o.region === 'string' && /^[A-Z]{2}$/.test(o.region) ? o.region : null
  noteRegion(region)
  current = { ...(o as unknown as Price), sale, priceVariant, region, known: true }
  if (priceVariant) markPriceView(priceVariant)
  subs.forEach((f) => f())
  return true
}

type BeaconFn = ((name: string, props?: Record<string, string>) => void) & { q?: [string, Record<string, string>?][] }

/**
 * A Beacon event. If the tracker (public/js/beacon.js, loaded with defer) is not running yet, the event waits in
 * the queue it reads when it starts (window.beacon.q).
 */
export function beaconEvent(name: string, props?: Record<string, string>) {
  if (!document.cookie.split('; ').includes('vr_analytics=allow')) return
  const w = window as unknown as { beacon?: BeaconFn }
  if (!w.beacon) {
    const q: [string, Record<string, string>?][] = []
    w.beacon = Object.assign((n: string, p?: Record<string, string>) => void q.push([n, p]), { q })
  }
  w.beacon(name, props)
}

// Price test: one price_view_<variant> event per page load, so Beacon can split every number by price (filter by the
// goal price_view_49 and the checkout_start and purchase goals below it are that price's funnel).
let viewMarked = false
function markPriceView(variant: string) {
  if (viewMarked || typeof window === 'undefined') return
  viewMarked = true
  beaconEvent(`price_view_${variant}`, { price_variant: variant })
}

function load(attempt = 0) {
  fetch(priceUrl())
    .then(async (r) => {
      if (!r.ok) throw new Error('no price')
      const age = Number.parseInt(r.headers.get('age') ?? '', 10)
      if (!acceptPrice(await r.json(), Number.isFinite(age) ? age : 0)) throw new Error('no price')
    })
    .catch(() => {
      if (attempt < 5) setTimeout(() => load(attempt + 1), 800 * (attempt + 1))
    })
}

// One clock for every count down on the page, ticking on the second, running only while something shows the sale.
let clockNow = 0
let clockTimer: ReturnType<typeof setTimeout> | null = null
const clockSubs = new Set<() => void>()
function tick() {
  clockNow = Date.now()
  // The sale is over: drop it from the shared price, so everything goes back to the normal price and the clock stops.
  if (current.sale && clockNow + skewMs >= current.sale.endsAtMs) {
    current = { ...current, sale: null }
    subs.forEach((f) => f())
  }
  clockSubs.forEach((f) => f())
  clockTimer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5)
}
function subscribeClock(f: () => void) {
  clockSubs.add(f)
  if (!clockTimer) {
    clockNow = Date.now()
    clockTimer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5)
    queueMicrotask(f)
  }
  return () => {
    clockSubs.delete(f)
    if (!clockSubs.size && clockTimer) {
      clearTimeout(clockTimer)
      clockTimer = null
    }
  }
}
const noSubscribe = () => () => {}

/**
 * The flash sale while it is on, with the time left, or null. It turns null by itself when the count down reaches
 * the end time the server gave, so every sale price and the bar go away without a reload. Nothing is shown before
 * the live answer from /api/price.
 */
export function useSale(): (SaleInfo & { leftMs: number }) | null {
  const p = usePrice()
  const sale = p.known ? (p.sale ?? null) : null
  const now = useSyncExternalStore(sale ? subscribeClock : noSubscribe, () => clockNow, () => 0)
  if (!sale || !now) return null
  const t = now + skewMs
  if (t < sale.startsAtMs || t >= sale.endsAtMs) return null
  return { ...sale, leftMs: sale.endsAtMs - t }
}

/** "01:59:32". Rounded up, so it shows 00:00:01 in the last second and is gone at zero. */
export function hms(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
}

/** The sale's count down, "01:59:32", or nothing when there is no sale. */
export function SaleTimer({ className = '' }: { className?: string }) {
  const sale = useSale()
  if (!sale) return null
  const s = Math.ceil(sale.leftMs / 1000)
  return (
    <span role="timer" aria-label={`${Math.floor(s / 3600)} hours ${Math.floor((s % 3600) / 60)} minutes left`} className={`num ${className}`}>
      {hms(sale.leftMs)}
    </span>
  )
}

/** "9:00 PM" in the visitor's own time. */
export function endClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** "50% off": the sale in plain words. No length is printed; the count down says how long is left. */
export function saleWords(sale: SaleInfo): string {
  return `${sale.percentOff}% off`
}

/** The small "Discounted" label that goes next to the sale price. Only drawn by callers that already know the sale is on. */
export function DiscountTag({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 text-[11.5px] leading-[19px] font-medium tracking-normal whitespace-nowrap text-brand-ink ring-1 ring-brand/50 ${className}`}>
      Discounted
    </span>
  )
}

/** Shows `on` while the flash sale is on and `off` the rest of the time (also before the price has loaded). */
export function WhenSale({ on, off }: { on: React.ReactNode; off: React.ReactNode }) {
  return <>{useSale() ? on : off}</>
}

/** Live price from /api/price. `known` is false until it has loaded. */
export function usePrice(): Price {
  const [p, setP] = useState<Price>(current)
  useEffect(() => {
    const f = () => setP(current)
    subs.add(f)
    f()
    if (!refresh) {
      refresh = setInterval(refreshVisiblePrice, 30000)
      document.addEventListener('visibilitychange', refreshVisiblePrice)
      load()
    }
    return () => {
      subs.delete(f)
      if (!subs.size) {
        clearInterval(refresh)
        refresh = undefined
        document.removeEventListener('visibilitychange', refreshVisiblePrice)
      }
    }
  }, [])
  return p
}

/**
 * The live price. `lead` is text that only makes sense with a price after it (" · "), so it is hidden with it.
 * During the flash sale: the normal price struck through, then the sale price. `wasClassName` sizes the struck one.
 */
export function PriceTag({ className = '', lead = '', wasClassName = '' }: { className?: string; lead?: string; wasClassName?: string }) {
  const p = usePrice()
  const sale = useSale()
  if (!p.known) return null
  if (sale) {
    return (
      <>
        {lead}
        <s className={`num font-normal opacity-55 ${wasClassName}`}>
          <span className="sr-only">Normal price </span>
          {usd(sale.regularCents)}
        </s>{' '}
        <span className={`num ${className}`}>
          <span className="sr-only">, sale price </span>
          {usd(sale.priceCents)}
        </span>
      </>
    )
  }
  return (
    <>
      {lead}
      <span className={`num ${className}`}>{dollars(p.priceCents)}</span>
    </>
  )
}

export function PriceNote() {
  const p = usePrice()
  const sale = useSale()
  if (!p.known) return null
  if (sale) {
    return (
      <span>
        <span className="text-brand-ink">{saleWords(sale)}.</span> Ends in <SaleTimer className="text-ink" />, then {usd(sale.regularCents)} again.
      </span>
    )
  }
  if (p.region === 'IN') return <span>Price for India. One payment, lifetime access.</span>
  if (!p.nextPriceCents || p.leftAtThisPrice == null) return <span>{p.tiersCents.length === 1 ? 'One payment, lifetime access.' : 'Final price. One payment, lifetime access.'}</span>
  return (
    <span>
      {p.leftAtThisPrice} {p.leftAtThisPrice === 1 ? 'spot' : 'spots'} left at this price, then {dollars(p.nextPriceCents)}.
    </span>
  )
}

/**
 * The hero's urgency line: how many spots are left at the price that is open now. It only appears once the
 * live number has come back from /api/price, so it never shows a count the server did not give.
 */
export function SpotsBadge() {
  const live = usePrice()
  const sale = useSale()
  const p = live.known ? live : null
  const open = p && p.nextPriceCents != null && p.leftAtThisPrice != null
  // The flash sale takes this spot: one message at a time. Every number is the server's (the end time, the count).
  if (sale) {
    return (
      <div className="mt-6 flex min-h-[46px] flex-col items-center gap-2.5">
        <div className="inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 rounded-full bg-brand-soft px-5 py-2.5 ring-1 ring-brand/50">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-brand-ink" />
          <span className="text-[17px] leading-tight font-semibold text-ink sm:text-[19px]">Discounted · {saleWords(sale)}</span>
        </div>
        <div className="num flex items-baseline gap-2 text-[14px] text-ink-2">
          Ends in <SaleTimer className="text-[22px] leading-none font-semibold tracking-tight text-ink" />
        </div>
        {sale.soldInSale != null && sale.soldInSale >= 3 ? (
          <div className="num text-[14px] text-ink-2">
            <span className="font-semibold text-ink">{sale.soldInSale}</span> bought since the discount started
          </div>
        ) : null}
        <LiveNow className="text-[14px] text-ink-2" />
      </div>
    )
  }
  return (
    <div className="mt-6 flex min-h-[46px] flex-col items-center gap-2">
      {open ? (
        <div className="inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 rounded-full bg-brand-soft px-5 py-2.5 ring-1 ring-brand/50">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-brand-ink" />
          <span className="num text-[17px] leading-tight font-semibold text-ink sm:text-[19px]">
            Only {p.leftAtThisPrice} {p.leftAtThisPrice === 1 ? 'spot' : 'spots'} left at {dollars(p.priceCents)}
          </span>
          <span className="num text-[14.5px] text-ink-2">then {dollars(p.nextPriceCents!)}</span>
        </div>
      ) : null}
      {open && p.sold > 0 ? (
        <div className="num text-[14px] text-ink-2">
          <span className="font-semibold text-ink">{p.sold}</span> sold so far
        </div>
      ) : null}
      {p && !open && p.tiersCents.length > 1 ? <div className="text-[15px] font-medium text-ink-2">Final price. One payment, lifetime access.</div> : null}
      {p && !open && p.tiersCents.length === 1 && p.sold > 0 ? (
        <div className="inline-flex items-center gap-2.5 rounded-full bg-brand-soft px-5 py-2.5 ring-1 ring-brand/50">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-brand-ink" />
          <span className="num text-[16px] leading-tight font-semibold text-ink sm:text-[17px]">{p.sold} sold since launch</span>
        </div>
      ) : null}
      <LiveNow className="text-[14px] text-ink-2" />
    </div>
  )
}

/** Ladder-only copy ("each price has a set number of spots..."), hidden for a visitor on the regional price. */
export function LadderOnly({ children }: { children: React.ReactNode }) {
  const p = usePrice()
  return p.region ? null : <>{children}</>
}

/** The whole ladder: every tier, which one is open now, and how many spots it has left. */
export function PriceLadder() {
  const p = usePrice()
  const sale = useSale()
  if (p.region) return null
  const now = p.known ? Math.max(0, p.tiersCents.indexOf(p.priceCents)) : -1
  const size = (i: number) => p.sizes?.[i] ?? p.every
  return (
    <ol className="mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-3 px-4 sm:[grid-template-columns:repeat(var(--steps),minmax(0,1fr))] sm:px-6" style={{ '--steps': p.tiersCents.length > 6 ? Math.ceil(p.tiersCents.length / 2) : p.tiersCents.length } as React.CSSProperties}>
      {p.tiersCents.map((c, i) => {
        const last = i === p.tiersCents.length - 1
        const state = i < now ? 'sold' : i === now ? 'now' : 'later'
        return (
          <li key={c} className={`rounded-[22px] px-3 py-5 text-center ${last && p.tiersCents.length % 2 === 1 ? 'max-sm:col-span-2' : ''} ${state === 'now' ? 'bg-card ring-1 ring-brand' : 'bg-hover'} ${state === 'sold' ? 'opacity-50' : ''}`}>
            <div className={`num text-[30px] leading-none font-semibold tracking-tight ${state === 'sold' ? 'line-through' : ''}`}>{dollars(c)}</div>
            <div className="mt-2.5 text-[13px] text-ink-2">
              {last ? 'Peak price' : i === 0 ? `First ${size(i)} buyers` : `Next ${size(i)} buyers`}
            </div>
            <div className={`mt-1 text-[12.5px] ${state === 'now' ? 'text-brand-ink' : 'text-ink-3'}`}>
              {!p.known ? '' : state === 'sold' ? 'Sold out' : state === 'now' ? (sale ? `${usd(sale.priceCents)} discounted` : last || p.leftAtThisPrice == null ? 'Open now' : `${p.leftAtThisPrice} left`) : last ? 'Stays here' : i === now + 1 ? 'Up next' : 'Later'}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** The hero's small price line: four points climbing from the first price to the peak, the open one marked. */
export function PriceLine() {
  const p = usePrice()
  // During the flash sale the hero shows the sale only; this line would say "$99 now" next to the half price.
  const sale = useSale()
  const t = p.tiersCents
  if (sale || p.region) return null
  const now = p.known ? Math.max(0, t.indexOf(p.priceCents)) : -1
  const W = t.length > 6 ? 560 : 420, H = 96, padX = 34, top = 30, bottom = 70
  const max = t[t.length - 1], min = t[0]
  const pts = t.map((c, i) => ({
    x: padX + (i * (W - 2 * padX)) / Math.max(1, t.length - 1),
    y: bottom - ((c - min) / Math.max(1, max - min)) * (bottom - top),
    c,
  }))
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ')
  const done = pts.slice(0, now + 1).map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Price ladder: ${t.map(dollars).join(', then ')}.${p.known ? ` ${dollars(p.priceCents)} now.` : ''}`} className="mx-auto mt-6 w-full" style={{ maxWidth: W }}>
      <path d={line} fill="none" stroke="var(--color-line-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 7" />
      {now > 0 && <path d={done} fill="none" stroke="var(--color-brand)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
      {pts.map((q, i) => {
        const on = i === now
        return (
          <g key={q.c}>
            <circle cx={q.x} cy={q.y} r={on ? 6 : 4} fill={i <= now ? 'var(--color-brand)' : 'var(--color-bg)'} stroke={i <= now ? 'var(--color-brand)' : 'var(--color-ink-3)'} strokeWidth="1.5" />
            <text x={q.x} y={q.y - 12} textAnchor="middle" fontSize={on ? 15 : 13} fontWeight={on ? 600 : 500} fill={on ? 'var(--color-ink)' : 'var(--color-ink-3)'} className="num">
              {dollars(q.c)}
            </text>
            <text x={q.x} y={H - 6} textAnchor="middle" fontSize="11" fill={on ? 'var(--color-brand-ink)' : 'var(--color-ink-3)'}>
              {on ? 'now' : i === t.length - 1 ? 'peak' : i < now ? (t.length > 6 ? 'sold' : 'sold out') : i === now + 1 || t.length <= 6 ? 'next' : ''}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
