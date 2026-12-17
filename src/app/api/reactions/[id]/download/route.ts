import { getCurrentLicense } from '@/lib/billing/license'
import { checkDownloadToken, spendDownloadToken } from '@/lib/mcp/download-link'
import { originalResponse } from '@/lib/original'
import { findReaction } from '@/lib/reactions'
import { budgetMessage, spendDownloads } from '@/lib/security/download-budget'

// GET -> the clean 1080 x 1920 clip, for the browser of a license holder (the signed
// license cookie). Programs use an API key instead: /api/v1/reactions/{id}/download.
// A license key in the URL is NOT accepted any more: URLs end up in logs and history.
// Everyone else gets the preview only. Many at once: POST /api/reactions/download-zip.
//
// ?t=<token>: a link made by the MCP tool download_reaction (src/lib/mcp/download-link.ts). It names this clip and
// one API key, lasts 10 minutes and works once. With a token the cookie is not looked at: the token alone decides,
// and the license behind its API key must still be active.

const noStore = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const fail = (status: number, error: string, extra: Record<string, string> = {}) => Response.json({ error }, { status, headers: { ...noStore, ...extra } })

export async function GET(req: Request, ctx: RouteContext<'/api/reactions/[id]/download'>) {
  const { id } = await ctx.params
  // Only ids from the list are ever turned into a path.
  const clip = findReaction(id)
  if (!clip) return Response.json({ error: 'No such reaction.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })

  const token = new URL(req.url).searchParams.get('t')
  if (token !== null) {
    // A HEAD must not use up a one-time link.
    if (req.method !== 'GET') return fail(405, 'Use GET.', { Allow: 'GET' })
    try {
      const link = await checkDownloadToken(token, clip.id)
      if (!link.ok) return fail(link.status, link.error)
      // Marked used before the budget is charged, so replaying a used link costs the buyer nothing.
      if (!(await spendDownloadToken(link.nonce, link.exp))) {
        return fail(410, 'This download link was already used. Ask for a new one with download_reaction.')
      }
      const budget = await spendDownloads(link.licenseKey, 1)
      if (!budget.ok) return fail(429, budgetMessage(budget), { 'Retry-After': String(budget.resetSec) })
    } catch (err) {
      console.error('[reactions] download link', err)
      return fail(500, 'Something went wrong on our side. Try again in a minute.')
    }
    const file = await originalResponse(clip)
    return file ?? fail(500, 'That clip is missing on our side.')
  }

  const lic = await getCurrentLicense().catch(() => null)
  if (!lic) {
    return Response.json(
      { error: 'Downloads need a license. Get one at /#pricing, or sign in at /signin.' },
      { status: 402, headers: { 'Cache-Control': 'no-store' } },
    )
  }

  // Every download streams a file out of storage through a function, so one license (or one
  // stolen cookie) cannot loop it without end. The budget is shared with the zip route.
  try {
    const budget = await spendDownloads(lic.key, 1)
    if (!budget.ok) {
      return Response.json(
        { error: budgetMessage(budget) },
        { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(budget.resetSec) } },
      )
    }
  } catch (err) {
    console.error('[reactions] download limit', err)
    return Response.json({ error: 'Something went wrong on our side. Try again in a minute.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }

  const file = await originalResponse(clip)
  return file ?? Response.json({ error: 'That clip is missing on our side.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
}
