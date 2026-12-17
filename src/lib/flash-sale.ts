/**
 * The flash sale: 50% off lifetime access for one fixed window of time, tied to one post on X.
 *
 * Three environment variables, read on the server only:
 *   FLASH_SALE_START=2026-12-05T18:00:00-05:00   (ISO with a time zone: the moment the post goes up)
 *   FLASH_SALE_END=2026-12-05T20:10:00-05:00     (at most SALE_MAX_MS, 2 hours 10 minutes, after the start)
 *   DISCOUNT_POST_URL=https://x.com/<handle>/status/<id>   (the announcement post)
 * The sale is on only between start and end AND with a valid post link. Anything else (one missing, no time zone, a
 * typo, a window longer than 2 hours 10 minutes, a link that is not an X post) means no sale at all, so a mistake can
 * never turn into a sale that runs forever, and nothing can start before the post exists. Before the start and after
 * the end the site is exactly as without them.
 *
 * What is discounted: the plain lifetime plan only. The "Lifetime + group call" plan, the call add-on and packs
 * keep their normal price. On the page the sale is called "Discounted". A buyer takes it by opening the post
 * ("Take me there"), copying its link and pasting it back (src/lib/discount-link.ts). The checkout route decides the
 * price: the sale price only when saleOpen() is true by the server's clock AND the pasted link is that post, checked
 * again on the server. Anything else pays the normal price; the browser cannot turn the sale on or pick the amount.
 *
 * This file is imported by client components for the math. Only saleWindow(), discountPost() and saleOpen() read
 * the environment, and only the server calls them.
 */

import { parseXPost, type XPost } from './discount-link'

export const SALE_PERCENT_OFF = 50
/** The sale lasts at most 2 hours 10 minutes. A longer window is treated as a mistake: no sale. */
export const SALE_MAX_MS = 130 * 60 * 1000

export interface SaleWindow {
  startMs: number
  endMs: number
}

/** A sale that is on: its window and the post it is tied to. */
export interface OpenSale extends SaleWindow {
  post: XPost
}

// An ISO date and time with seconds optional and a time zone required (Z or +hh:mm / -hh:mm).
const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/

function parseIso(v: string | undefined): number | null {
  const s = (v ?? '').trim()
  if (!ISO_WITH_ZONE.test(s)) return null
  const t = Date.parse(s)
  return Number.isFinite(t) ? t : null
}

let warned = false

/** The configured window, or null when there is none (or it is not a valid one). Server only. */
export function saleWindow(env: Record<string, string | undefined> = process.env): SaleWindow | null {
  if (!env.FLASH_SALE_START && !env.FLASH_SALE_END) return null
  const startMs = parseIso(env.FLASH_SALE_START)
  const endMs = parseIso(env.FLASH_SALE_END)
  if (startMs == null || endMs == null || endMs <= startMs || endMs - startMs > SALE_MAX_MS) {
    if (!warned) {
      warned = true
      console.error('[flash-sale] FLASH_SALE_START / FLASH_SALE_END are not a valid window (ISO with a time zone, end after start, at most 2 hours 10 minutes). No sale.')
    }
    return null
  }
  return { startMs, endMs }
}

let warnedPost = false

/** The post the discount is tied to (DISCOUNT_POST_URL), or null when it is unset or not a link to a post on X. Server only. */
export function discountPost(env: Record<string, string | undefined> = process.env): XPost | null {
  if (!env.DISCOUNT_POST_URL) return null
  const post = parseXPost(env.DISCOUNT_POST_URL)
  if (!post && !warnedPost) {
    warnedPost = true
    console.error('[flash-sale] DISCOUNT_POST_URL is not a link to a post on X (https://x.com/<handle>/status/<id>). No sale.')
  }
  return post
}

/**
 * The sale, when it is on at `now` by the server's clock: inside the window AND with a valid DISCOUNT_POST_URL.
 * null before the start, after the end, with no window, or with no post. Server only.
 */
export function saleOpen(now: number = Date.now(), env: Record<string, string | undefined> = process.env): OpenSale | null {
  const w = saleWindow(env)
  if (!w || now < w.startMs || now >= w.endMs) return null
  const post = discountPost(env)
  if (!post) {
    if (!warnedPost) {
      warnedPost = true
      console.error('[flash-sale] The sale window is open but DISCOUNT_POST_URL is not set. No sale until it is.')
    }
    return null
  }
  return { ...w, post }
}

/** The sale price of a normal price, rounded down to the cent (so it is never more than half). */
export function salePriceCents(regularCents: number): number {
  return Math.floor((regularCents * (100 - SALE_PERCENT_OFF)) / 100)
}

/** "$99" for whole dollars, "$49.50" otherwise. */
export function usd(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`
}

