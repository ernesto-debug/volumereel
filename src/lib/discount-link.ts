/**
 * The discount link. During the flash sale (src/lib/flash-sale.ts) the discount is tied to ONE post on X: the owner's
 * announcement post, set on the server as DISCOUNT_POST_URL. The buyer opens it ("Take me there"), copies its link,
 * and pastes it back. The pasted link must be that post.
 *
 * One check, used twice: by the paywall for a fast answer, and by POST /api/checkout, which is the only one that
 * decides the price. No imports, so both sides can use it.
 *
 * Two links are the same post when, after normalizing:
 *   - the host is x.com or twitter.com (www., mobile. and m. in front are the same site), over http or https
 *   - the path is /<handle>/status/<id> (anything after the id, like /photo/1, and a trailing slash are ignored)
 *   - the query string (?s=20&t=...) and the #fragment are ignored
 *   - the id is the same digits, and the handle is the same ignoring case
 * Spaces around the pasted link are ignored, and when other text was pasted with it, the x.com / twitter.com link in it is used.
 */

export interface XPost {
  handle: string
  id: string
  /** The canonical link: https://x.com/<handle>/status/<id> */
  url: string
  /** The link as it was given (trimmed; the link part only, when other text came with it). */
  given: string
}

/** Stripe allows 500 characters in a metadata value. */
export const DISCOUNT_LINK_MAX = 500

/** What the paywall says for any link that is not the post. Plain words, no dashes. */
export const DISCOUNT_LINK_ERROR = "That's not the link to the post. Tap Take me there and copy its link."

/** Longer input than this is not looked at. */
const INPUT_MAX = 2048
const X_HOSTS = new Set(['x.com', 'twitter.com'])
const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/
const ID_RE = /^[0-9]{1,25}$/

/** The X post a link points to, or null when it is not a link to a post on x.com / twitter.com. */
export function parseXPost(input: unknown): XPost | null {
  if (typeof input !== 'string') return null
  let raw = input.trim()
  if (!raw || raw.length > INPUT_MAX) return null
  if (/\s/.test(raw)) {
    // Text pasted around the link ("look at this https://x.com/..."): take the x.com / twitter.com part.
    raw = raw.split(/\s+/).find((t) => /(^|\/\/|\.)(x|twitter)\.com\//i.test(t)) ?? ''
    if (!raw) return null
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^(www|mobile|m)\./, '')
  if (!X_HOSTS.has(host)) return null
  const [handle, status, id] = url.pathname.split('/').filter(Boolean)
  if (!handle || status !== 'status' || !id || !HANDLE_RE.test(handle) || !ID_RE.test(id)) return null
  return { handle, id, url: `https://x.com/${handle}/status/${id}`, given: raw }
}

export type DiscountLinkCheck = { ok: true; link: string } | { ok: false }

/** Is the pasted text the link to `post`? On a match, the pasted link as it is kept (cut to Stripe's 500 characters). */
export function matchDiscountPost(input: unknown, post: XPost | null): DiscountLinkCheck {
  if (!post) return { ok: false }
  const got = parseXPost(input)
  if (!got || got.id !== post.id || got.handle.toLowerCase() !== post.handle.toLowerCase()) return { ok: false }
  return { ok: true, link: got.given.slice(0, DISCOUNT_LINK_MAX) }
}
