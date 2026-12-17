import { NextResponse, type NextRequest } from 'next/server'
import { cookieIsOwner } from '@/lib/security/owner'

// Only for the owner pages (/owner/...). With Cache Components a page sends its static shell with a 200 before any
// request-time check runs, so a notFound() inside the page cannot make the status a 404. This runs first and gives
// everyone who is not the owner the site's normal 404 page, with a 404 status.
//
// It checks the license cookie's signature and that its key is on the owner list (OWNER_LICENSE_SHA256), with no
// database. The page then checks again in full (license active in the database too) and renders nothing for
// anyone else, so this is the status code, not the only lock.

const LICENSE_COOKIE = 'vr_license' // LICENSE_COOKIE in src/lib/billing/license.ts. Not imported: that file pulls in the database client.

export function proxy(req: NextRequest) {
  if (cookieIsOwner(req.cookies.get(LICENSE_COOKIE)?.value)) return NextResponse.next()
  // A path with no route behind it, so the answer is exactly the one any unknown URL gets: the 404 page with a 404
  // status. Not '/404' itself: on Vercel a rewrite to '/404' serves that static page with a 200 (seen Dec 6 2026).
  return NextResponse.rewrite(new URL('/_vr-no-page', req.url))
}

export const config = {
  matcher: ['/owner', '/owner/:path*'],
}
