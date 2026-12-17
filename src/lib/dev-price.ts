// Local preview of the price test only: open any page with ?price=49 (or 70, 99) and this tab shows and checks out at
// that price until it is closed (sessionStorage is per tab, so three tabs can show three prices side by side).
// In a production build process.env.NODE_ENV is 'production', so devPrice() is always null and nothing is sent; the
// server ignores the value in production as well (src/lib/billing/price-test.ts).

const KEY = 'vr_dev_price'

export function devPrice(): string | null {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null
  try {
    const q = new URLSearchParams(window.location.search).get('price')
    if (q && /^\d{2,7}$/.test(q)) {
      sessionStorage.setItem(KEY, q)
      return q
    }
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

/** Local preview of the regional price only: /?region=IN, kept for the tab like ?price=. Always null in production. */
export function devRegion(): string | null {
  if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null
  try {
    const q = new URLSearchParams(window.location.search).get('region')
    if (q && /^[A-Za-z]{2}$/.test(q)) {
      sessionStorage.setItem('vr_dev_region', q.toUpperCase())
      return q.toUpperCase()
    }
    return sessionStorage.getItem('vr_dev_region')
  } catch {
    return null
  }
}

// The regional price (src/lib/billing/price-test.ts). The site the visitor landed from is sent once, on the first
// look-up of the page they arrived on; the server decides with the country it sees, so the host alone never lowers a
// price. After the server has answered with a regional price, look-ups carry rg=1 so the edge never serves them a
// shared answer (the price itself is still read from the signed cookie on the server).
const REGION_KEY = 'vr_rg'
let refSent = false

function landingRef(): string | null {
  if (refSent || typeof document === 'undefined') return null
  refSent = true
  try {
    const host = new URL(document.referrer).hostname.toLowerCase()
    return host && host !== window.location.hostname.toLowerCase() ? host : null
  } catch {
    return null
  }
}

/** Remembers (or forgets) that this browser is on the regional price. Called with each /api/price answer. */
export function noteRegion(region: unknown) {
  try {
    if (typeof region === 'string' && region) localStorage.setItem(REGION_KEY, '1')
    else localStorage.removeItem(REGION_KEY)
  } catch {}
}

function regionSeen(): boolean {
  try {
    return localStorage.getItem(REGION_KEY) === '1'
  } catch {
    return false
  }
}

/** `/api/price`, plus the landing site on the first look-up, the regional flag, and the local overrides. */
export function priceUrl(): string {
  const q = new URLSearchParams()
  const p = devPrice()
  if (p) q.set('price', p)
  const r = devRegion()
  if (r) q.set('region', r)
  const ref = landingRef()
  if (ref) q.set('ref', ref)
  if (regionSeen()) q.set('rg', '1')
  const s = q.toString()
  return s ? `/api/price?${s}` : '/api/price'
}
