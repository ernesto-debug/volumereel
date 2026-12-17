/**
 * CSRF check for routes that change something. True only when the browser says the request
 * comes from this same site: an Origin header whose host is the host being asked, and, where
 * the browser sends it, Sec-Fetch-Site: same-origin. Browsers always send Origin on POST and
 * DELETE, so a request without one is refused too.
 */
export function sameOrigin(req: Request): boolean {
  const fetchSite = req.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin') return false
  const origin = req.headers.get('origin')
  const host = req.headers.get('host')
  if (!origin || !host) return false
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase()
  } catch {
    return false
  }
}
