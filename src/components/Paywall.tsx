'use client'

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { requestCheckout, startCheckout } from '@/lib/checkout'
import { useLicensed } from '@/lib/use-licensed'
import { CALL_LINES_SHORT, CALL_PLAN, seatsLine, type PlanId } from '@/lib/call-plan'
import { usd } from '@/lib/flash-sale'
import { DISCOUNT_LINK_ERROR, matchDiscountPost, parseXPost } from '@/lib/discount-link'
import { LiveNow } from '@/components/landing/LiveNow'
import { acceptPrice, DiscountTag, endClock, SaleTimer, usePrice, useSale } from '@/components/landing/LivePrice'
import { priceUrl } from '@/lib/dev-price'

// The paywall overlay. Every "Get VolumeReel" / unlock button opens it (usePaywall), and its one button
// continues to Stripe checkout. It offers two plans: lifetime, and lifetime plus the group call (src/lib/call-plan.ts).
// The call plan is only offered when the server says what it costs (callPriceCents from /api/price). Mounted once per layout by <PaywallProvider>.
//
// Every number on it comes from the server:
//   - the tiers and the size of a tier are the ladder config, passed in by the layout (src/lib/billing/ladder.ts)
//   - the price that is open now and the spots left come from GET /api/price, asked each time it opens
//     (the same paid-sales count the checkout route uses to set the price)
// If /api/price cannot be read, the ladder is shown with no price marked and no spots line. Nothing is guessed.
// During the flash sale (the `sale` in the same answer, src/lib/flash-sale.ts) Lifetime shows its normal price struck
// through next to the half price and a count down to the real end. At zero it goes back to the normal price by itself.
// The checkout route sets the price on its own clock either way: what is drawn here never decides what is charged.
//
// The discount, during the sale only. Every buy button opens the plan picker as always. Continue with Lifetime picked
// then asks first (the group call plan goes straight to its own checkout, never discounted):
//   step 'ask'   "There's a discount available. Want it?"  Yes, take 50% off | No thanks, pay $99 (straight to checkout)
//   step 'link'  Take me there (opens the announcement post on X), copy its link, paste it here. Checked here
//                (src/lib/discount-link.ts) for a fast answer, then sent to POST /api/checkout, which checks it again
//                and only then charges the sale price.
// Outside the sale none of this shows: the overlay is the plan picker it always was.

interface LivePrice {
  priceCents: number
  nextPriceCents: number | null
  leftAtThisPrice: number | null
  sold: number
  bonusAtThisPrice: number
  /** The call plan's price, from the server. null when that plan is closed. */
  callPriceCents: number | null
  /** Seats left on the call, counted by the server. null when it did not say. */
  callSeatsLeft: number | null
  /** This visitor's price in the price test ("49"), for the Beacon checkout_start event. null when no test runs. */
  variant: string | null
  /** "IN" on the regional price (src/lib/billing/price-test.ts): one flat price, outside the ladder. */
  region: string | null
}

type Load = { state: 'loading' } | { state: 'ok'; price: LivePrice } | { state: 'failed' }

function readPrice(d: unknown, tiersCents: number[]): LivePrice | null {
  if (!d || typeof d !== 'object') return null
  const o = d as Record<string, unknown>
  const { priceCents, nextPriceCents, leftAtThisPrice } = o
  // The regional price is not on the ladder, so it is taken when the server marks it as regional.
  const region = typeof o.region === 'string' && /^[A-Z]{2}$/.test(o.region) ? o.region : null
  if (typeof priceCents !== 'number' || !Number.isInteger(priceCents) || priceCents <= 0) return null
  if (!tiersCents.includes(priceCents) && !region) return null
  const next = typeof nextPriceCents === 'number' ? nextPriceCents : null
  const left = typeof leftAtThisPrice === 'number' && Number.isInteger(leftAtThisPrice) && leftAtThisPrice > 0 ? leftAtThisPrice : null
  const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0)
  const call = typeof o.callPriceCents === 'number' && Number.isInteger(o.callPriceCents) && o.callPriceCents > priceCents ? o.callPriceCents : null
  const variant = typeof o.priceVariant === 'string' && /^\d{1,7}$/.test(o.priceVariant) ? o.priceVariant : null
  return { priceCents, nextPriceCents: next, leftAtThisPrice: next == null ? null : left, sold: count(o.sold), bonusAtThisPrice: count(o.bonusAtThisPrice), callPriceCents: call, callSeatsLeft: call != null && count(o.callSeatsLeft) > 0 ? count(o.callSeatsLeft) : null, variant, region }
}

const PaywallContext = createContext<((plan?: unknown) => void) | null>(null)

/**
 * Opens the paywall overlay. Call it with 'call' to open it with the group call plan picked; anything else
 * (a click event included, so it can be an onClick handler as it is) opens it on lifetime.
 * Outside a provider it falls back to going straight to checkout.
 */
export function usePaywall(): (plan?: unknown) => void {
  const open = useContext(PaywallContext)
  return open ?? fallbackOpen
}

function fallbackOpen() {
  void startCheckout()
}

export function PaywallProvider({
  children,
  lines,
  tiersCents,
  every,
  flat = tiersCents.length === 1,
}: {
  children: React.ReactNode
  /** What comes with the plan (planLines in src/lib/plan.ts). */
  lines: string[]
  /** The ladder config from the server: each tier's price, and how many paid sales a tier holds. */
  tiersCents: number[]
  every: number
  /** One flat price (one tier, or the price test): no spots line, no "then it goes to" copy. */
  flat?: boolean
}) {
  const [shown, setShown] = useState(false)
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [plan, setPlan] = useState<PlanId>('base')
  const [step, setStep] = useState<'plans' | 'ask' | 'link'>('plans')
  const [link, setLink] = useState('')
  const [linkErr, setLinkErr] = useState<string | null>(null)
  const licensed = useLicensed()
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const cta = useRef<HTMLButtonElement>(null)
  const asked = useRef(0)
  const titleId = useId()
  const linkErrId = useId()
  const linkInputId = useId()
  const takeMeThere = useRef<HTMLAnchorElement>(null)
  const liveSale = useSale()
  const sharedPrice = usePrice()

  const open = useCallback((want?: unknown) => {
    // A buyer never sees the paywall.
    if (licensed) {
      router.push('/reactions')
      return
    }
    setErr(null)
    setBusy(false)
    setPlan(want === 'call' ? 'call' : 'base')
    setStep('plans')
    setLink('')
    setLinkErr(null)
    setLoad({ state: 'loading' })
    setShown(true)
    const mine = ++asked.current
    fetch(priceUrl(), { cache: 'no-store' })
      .then(async (r) => (r.ok ? { d: (await r.json()) as unknown, age: Number.parseInt(r.headers.get('age') ?? '', 10) } : null))
      .then((res) => {
        if (asked.current !== mine) return
        const price = res ? readPrice(res.d, tiersCents) : null
        // The whole page shares this answer, so the bar, the buttons and this overlay show the same sale.
        if (price && res) acceptPrice(res.d, Number.isFinite(res.age) ? res.age : 0)
        setLoad(price ? { state: 'ok', price } : { state: 'failed' })
      })
      .catch(() => {
        if (asked.current === mine) setLoad({ state: 'failed' })
      })
  }, [licensed, router, tiersCents])

  const close = useCallback(() => setShown(false), [])

  // Show it as a modal dialog: the browser traps focus inside, makes the page behind inert,
  // closes it on Esc, and puts focus back on the button that opened it.
  useEffect(() => {
    const d = dialog.current
    if (!d || !shown) return
    if (!d.open) d.showModal()
    cta.current?.focus()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Keys typed in the paywall stay in it (the clip viewer behind listens for Esc and the arrows on the document).
    const keep = (e: KeyboardEvent) => e.stopPropagation()
    d.addEventListener('keydown', keep)
    return () => {
      d.removeEventListener('keydown', keep)
      document.body.style.overflow = prev
      if (d.open) d.close()
    }
  }, [shown])

  // Coming back from Stripe with the back button restores the page with the button still busy; reset it.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false)
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  /** To Stripe. `discountFrom` only on the discount path; the server checks it again and sets the price. */
  async function checkout(which: PlanId, discountFrom?: string) {
    if (busy) return
    setBusy(true)
    setErr(null)
    const res = await requestCheckout(which, discountFrom)
    if ('url' in res) {
      window.location.assign(res.url)
      return
    }
    setErr(res.error)
    setBusy(false)
  }

  // Continue: during the sale, Lifetime asks about the discount first. Everything else goes to checkout as before.
  function go() {
    if (picked === 'base' && discount) {
      setErr(null)
      setStep('ask')
      return
    }
    void checkout(picked)
  }

  function applyDiscount(e: React.FormEvent) {
    e.preventDefault()
    // Only the post the server named: the same check the checkout route runs again.
    const c = matchDiscountPost(link, discount ? discountPostOf(discount) : null)
    if (!c.ok) {
      setLinkErr(DISCOUNT_LINK_ERROR)
      return
    }
    setLinkErr(null)
    void checkout('base', c.link)
  }

  const price = load.state === 'ok' ? (readPrice(sharedPrice, tiersCents) ?? load.price) : null
  // The flash sale, only when it belongs to the price shown here (the same answer from the server).
  const sale = price && liveSale && liveSale.regularCents === price.priceCents ? liveSale : null
  // While this overlay's own price is still loading, the sale the page already showed (the button that opened it).
  const discount = load.state === 'ok' ? sale : liveSale
  // The discount steps exist only while the sale is on; if it ends while they are open, the plans come back.
  const view = discount ? step : 'plans'
  // On the link step, "Take me there" is the first thing to do: put focus on it (not on the input, which would
  // open the phone keyboard over the video and the steps).
  useEffect(() => {
    if (view === 'link') takeMeThere.current?.focus({ preventScroll: true })
  }, [view])
  /** What Lifetime costs right now: the sale price during the sale. */
  const baseCents = price ? (sale ? sale.priceCents : price.priceCents) : null
  // The call plan can only be picked while the server offers it.
  const callCents = price?.callPriceCents ?? null
  const picked: PlanId = plan === 'call' && callCents != null ? 'call' : 'base'
  const payCents = price ? (picked === 'call' && callCents != null ? callCents : baseCents) : null
  // Price test: the checkout_start event says which price this visitor saw (no attribute when there is no test).
  const variant = price?.variant ?? undefined

  return (
    <PaywallContext.Provider value={open}>
      {children}
      <dialog
        ref={dialog}
        aria-modal="true"
        aria-labelledby={titleId}
        onClose={close}
        onClick={(e) => {
          // A click on the dialog box itself is a click on the backdrop: the content fills the box.
          if (e.target === e.currentTarget) close()
        }}
        className="paywall fixed inset-0 m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[28px] bg-card p-0 text-ink ring-1 ring-line backdrop:bg-black/70 sm:m-auto sm:max-h-[calc(100dvh-48px)] sm:w-[440px] sm:rounded-[28px]"
      >
        {shown && (
          <div className="relative px-5 pt-6 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-7 sm:pt-7 sm:pb-7">
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute top-4 right-4 flex size-9 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-hover hover:text-ink"
            >
              <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
              </svg>
            </button>

            {view === 'plans' ? (
            <>
            <h2 id={titleId} className="pr-10 text-[20px] leading-tight font-semibold tracking-tight">
              {callCents != null ? 'Choose your plan' : 'VolumeReel lifetime'}
            </h2>
            <p className="mt-1 text-[14px] text-ink-2">One payment. Yours for life. No subscription.</p>

            {price && callCents != null ? (
              <div role="radiogroup" aria-labelledby={titleId} className="mt-5 grid gap-2.5">
                {(['base', 'call'] as const).map((id) => {
                  const on = picked === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPlan(id)}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl p-4 text-left outline-offset-2 outline-white/35 focus-visible:outline-2 ${on ? 'ring-[1.5px] ring-brand' : 'bg-hover'}`}
                    >
                      <span aria-hidden className={`mt-[5px] flex size-4 shrink-0 items-center justify-center rounded-full ring-1 ${on ? 'ring-brand' : 'ring-line-2'}`}>
                        {on && <span className="size-2 rounded-full bg-brand" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="flex items-center gap-2 text-[15.5px] font-semibold">
                            {id === 'call' ? CALL_PLAN.title : 'Lifetime'}
                            {id === 'base' && sale && <DiscountTag />}
                          </span>
                          <span className="flex items-baseline gap-2">
                            {id === 'base' && sale && (
                              <s className="num text-[15px] text-ink-3">
                                <span className="sr-only">Normal price </span>
                                {usd(sale.regularCents)}
                              </s>
                            )}
                            <span className="num text-[24px] leading-none font-semibold tracking-tight">{usd(id === 'call' ? callCents : baseCents!)}</span>
                          </span>
                        </span>
                        <span className="mt-1.5 block text-[13.5px] leading-snug text-ink-2">{id === 'call' ? CALL_PLAN.short : 'Every reaction, and every new one we add.'}</span>
                        {id === 'base' && sale && (
                          <span className="mt-1 block text-[13px] leading-snug text-brand-ink">
                            {sale.percentOff}% off · Ends in <SaleTimer className="font-semibold" />
                          </span>
                        )}
                        {id === 'call' && (
                          <span className="mt-1 block text-[13px] leading-snug text-brand-ink">
                            {CALL_PLAN.whenLabel}
                            {price.callSeatsLeft != null && <span className="num block text-ink-2">{seatsLine(price.callSeatsLeft)}</span>}
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="mt-4 flex h-[52px] items-baseline gap-2">
                {price ? (
                  <>
                    <span className="num text-[48px] leading-[52px] font-semibold tracking-tight">{usd(baseCents!)}</span>
                    {sale && (
                      <s className="num text-[22px] text-ink-3">
                        <span className="sr-only">Normal price </span>
                        {usd(sale.regularCents)}
                      </s>
                    )}
                    <span className="text-[14px] text-ink-3">once</span>
                    {sale && <DiscountTag className="self-center" />}
                  </>
                ) : load.state === 'loading' ? (
                  <span aria-hidden className="h-10 w-24 animate-pulse self-center rounded-xl bg-hover" />
                ) : (
                  <span className="self-center text-[26px] font-semibold tracking-tight">Lifetime access</span>
                )}
              </div>
            )}

            {/* During the sale: the sale and its count down (outside a live region, so a screen reader is not read every second). */}
            {sale ? (
              <p className="mt-4 min-h-[20px] text-[13.5px] leading-[20px] text-ink-2">
                {/* With two plans the Lifetime row already counts down: one timer on screen. */}
                {callCents != null ? (
                  <>The discount ends at {endClock(sale.endsAtMs)} your time.</>
                ) : (
                  <>
                    The discount ends in <SaleTimer className="font-semibold text-ink" />, at {endClock(sale.endsAtMs)} your time.
                  </>
                )}
              </p>
            ) : (
            /* One line about the ladder. The full ladder is in the pricing section of the page. */
            <p className="mt-4 min-h-[20px] text-[13.5px] leading-[20px] text-ink-2" aria-live="polite">
              {price ? (
                price.region === 'IN' ? (
                  <>Price for India.</>
                ) : price.nextPriceCents != null && price.leftAtThisPrice != null && !flat ? (
                  <>
                    <span className="num font-semibold text-brand-ink">
                      {price.leftAtThisPrice} {price.leftAtThisPrice === 1 ? 'spot' : 'spots'} left
                    </span>{' '}
                    at {usd(price.priceCents)}. Then it goes to {usd(price.nextPriceCents)}.
                  </>
                ) : flat && price.sold > 0 ? (
                  <span className="num">{price.sold} sold since launch.</span>
                ) : null
              ) : load.state === 'failed' ? (
                'Checkout shows the price before you pay.'
              ) : null}
            </p>
            )}
            <LiveNow className="mt-1.5 text-[13.5px] text-ink-2" />

            <ul className="mt-5 space-y-2 text-[14px]">
              {picked === 'call' &&
                CALL_LINES_SHORT.map((l) => (
                  <li key={l} className="flex gap-2.5 font-medium">
                    <span className="w-[13px] shrink-0 text-center text-brand">+</span>
                    {l}
                  </li>
                ))}
              {lines.map((l) => (
                <li key={l} className="flex gap-2.5">
                  <span className="w-[13px] shrink-0 text-center text-brand">✓</span>
                  {l}
                </li>
              ))}
            </ul>

            {/* The pay button stays in view while the list above scrolls (the two-plan list is taller than a phone). */}
            <div className="sticky bottom-0 -mx-5 mt-5 bg-card px-5 pt-3 sm:-mx-7 sm:px-7">
            <button
              ref={cta}
              type="button"
              data-beacon-goal={picked === 'base' && discount ? undefined : 'checkout_start'}
              data-beacon-goal-price_variant={variant}
              onClick={go}
              disabled={busy}
              aria-busy={busy}
              className="btn-shine flex h-12 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-[15px] font-medium outline-offset-[3px] outline-white/35 focus-visible:outline-2 disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? (
                'Opening checkout…'
              ) : payCents != null ? (
                <>
                  Continue to checkout · <span className="num">{usd(payCents)}</span>
                </>
              ) : (
                'Continue to checkout'
              )}
            </button>
            {err && (
              <p role="alert" className="mt-2.5 text-center text-[12.5px] text-red-500">
                {err}
              </p>
            )}
            <p className="mt-3 text-center text-[12.5px] leading-snug text-balance text-ink-3">You pay on Stripe. To sign in later, use the email you pay with. <a href="/privacy" target="_blank" rel="noopener" className="text-ink-2 underline">Privacy policy</a></p>
            </div>
            </>
            ) : view === 'ask' && discount ? (
              /* Step 1: offer the discount. "No thanks" is a normal checkout at the normal price. */
              <>
                <h2 id={titleId} className="pr-10 text-[20px] leading-tight font-semibold tracking-tight">
                  There&apos;s a discount available. Want it?
                </h2>
                <p className="num mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-ink-2">
                  <s className="text-ink-3">
                    <span className="sr-only">Normal price </span>
                    {usd(discount.regularCents)}
                  </s>
                  <span className="text-[17px] font-semibold text-ink">
                    <span className="sr-only">Discounted price </span>
                    {usd(discount.priceCents)}
                  </span>
                  <DiscountTag />
                  <span>
                    Ends in <SaleTimer className="font-semibold text-ink" />
                  </span>
                </p>
                <div className="mt-6 grid gap-2.5">
                  <button
                    ref={cta}
                    type="button"
                    autoFocus
                    onClick={() => {
                      setErr(null)
                      setStep('link')
                    }}
                    disabled={busy}
                    className="btn-shine flex h-12 w-full cursor-pointer items-center justify-center rounded-full text-[15px] font-medium outline-offset-[3px] outline-white/35 focus-visible:outline-2 disabled:opacity-60"
                  >
                    Yes, take {discount.percentOff}% off
                  </button>
                  <button
                    type="button"
                    data-beacon-goal="checkout_start"
                    data-beacon-goal-price_variant={variant}
                    onClick={() => void checkout('base')}
                    disabled={busy}
                    aria-busy={busy}
                    className="flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-hover text-[15px] font-medium text-ink-2 ring-1 ring-line-2 outline-offset-[3px] outline-white/35 hover:text-ink focus-visible:outline-2 disabled:cursor-wait disabled:opacity-60"
                  >
                    {busy ? 'Opening checkout…' : `No thanks, pay ${usd(discount.regularCents)}`}
                  </button>
                </div>
                {err && (
                  <p role="alert" className="mt-2.5 text-center text-[12.5px] text-red-500">
                    {err}
                  </p>
                )}
              </>
            ) : discount ? (
              /* Step 2: one instruction, Take me there, how copying looks on X, then paste. Checked here for a fast answer, and again by the server. */
              <form noValidate onSubmit={applyDiscount}>
                <h2 id={titleId} className="pr-10 text-[17px] leading-snug font-semibold tracking-tight text-balance">
                  To unlock {discount.percentOff}% off, copy the link to the post offering the discount and paste it below. Tap Take me there to open the post.
                </h2>
                <a
                  ref={takeMeThere}
                  href={discount.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-hover px-4 text-[14px] font-medium text-ink ring-1 ring-line-2 outline-offset-[3px] outline-white/35 hover:ring-ink-3 focus-visible:outline-2"
                >
                  Take me there
                  <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 3.5h6.5V10M12.5 3.5L4 12" />
                  </svg>
                </a>
                {/* How it looks on X: Share, Copy link, then paste here. Silent, loops, no controls. */}
                <video
                  src="/discount/copy-the-link.mp4"
                  poster="/discount/copy-the-link.jpg"
                  autoPlay
                  muted
                  loop
                  playsInline
                  disablePictureInPicture
                  aria-label="How to copy the link to the post on X and paste it here"
                  className="mx-auto mt-5 block aspect-[4/5] h-[min(232px,28dvh)] rounded-2xl bg-hover object-cover ring-1 ring-line"
                />
                <label htmlFor={linkInputId} className="sr-only">
                  Link to the post
                </label>
                <input
                  id={linkInputId}
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={link}
                  onChange={(e) => {
                    setLink(e.target.value)
                    if (linkErr) setLinkErr(null)
                  }}
                  placeholder="Paste the post link here"
                  aria-invalid={linkErr ? true : undefined}
                  aria-describedby={linkErr ? linkErrId : undefined}
                  className={`mt-5 h-12 w-full rounded-2xl bg-hover px-4 text-[15px] text-ink ring-1 outline-none placeholder:text-ink-3 focus:ring-ink-3 ${linkErr ? 'ring-red-500/70' : 'ring-line-2'}`}
                />
                {linkErr && (
                  <p id={linkErrId} role="alert" className="mt-2 text-[13px] leading-snug text-red-500">
                    {linkErr}
                  </p>
                )}
                <button
                  type="submit"
                  data-beacon-goal="checkout_start"
                  data-beacon-goal-price_variant={variant}
                  disabled={busy}
                  aria-busy={busy}
                  className="btn-shine mt-3 flex h-12 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-[15px] font-medium outline-offset-[3px] outline-white/35 focus-visible:outline-2 disabled:cursor-wait disabled:opacity-60"
                >
                  {busy ? (
                    'Opening checkout…'
                  ) : (
                    <>
                      Apply discount · <span className="num">{usd(discount.priceCents)}</span>
                    </>
                  )}
                </button>
                {err && (
                  <p role="alert" className="mt-2.5 text-center text-[12.5px] text-red-500">
                    {err}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLinkErr(null)
                    setStep('ask')
                  }}
                  className="mx-auto mt-3 block cursor-pointer text-[13px] text-ink-3 underline decoration-line-2 underline-offset-4 hover:text-ink"
                >
                  Back
                </button>
              </form>
            ) : null}
          </div>
        )}
      </dialog>
    </PaywallContext.Provider>
  )
}

/** The post a sale is tied to, read from the link the server sent. */
function discountPostOf(sale: { postUrl: string }) {
  return parseXPost(sale.postUrl)
}
