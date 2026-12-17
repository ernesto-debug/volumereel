import { cookies } from 'next/headers'
import { ZIP_MAX_CLIPS, zipName } from '@/lib/bulk'
import { getCurrentLicense, LICENSE_COOKIE, verifyLicenseCookie } from '@/lib/billing/license'
import { originalBytes, originalName } from '@/lib/original'
import { findReaction, type Reaction } from '@/lib/reactions'
import { budgetMessage, spendDownloads } from '@/lib/security/download-budget'
import { sameOrigin } from '@/lib/security/origin'
import { zipStream } from '@/lib/zip'

// POST { ids: string[] } -> one zip of the clean 1080 x 1920 originals, for the browser of a license holder.
// The same gate as the single download: a license cookie we signed, then the license must be active in the
// database. Without that: 402, whatever else is in the request. The zip is built here from the private
// Blob store and streamed (store mode, no compression), so no storage URL reaches the browser and memory
// stays flat. Each clip counts against the same download budget as a single download.

// A zip of 100 clips is about 115 MB (240 MB for the 100 largest). Reading storage is fast; the time goes to the buyer's line.
export const maxDuration = 300

const deny = (status: number, error: string, extra: Record<string, string> = {}) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } })

const BAD = 'Send { "ids": [...] } with 1 to ' + ZIP_MAX_CLIPS + ' reaction ids from the library.'

export async function POST(req: Request) {
  const locked = () => deny(402, 'Downloads need a license. Get one at /#pricing, or paste your key at /activate.')

  // First the cheap check, with no database and no storage: is there a cookie that we signed?
  const key = verifyLicenseCookie((await cookies()).get(LICENSE_COOKIE)?.value)
  if (!key) return locked()
  // Only this site's own pages may ask (CSRF), and only with JSON.
  if (!sameOrigin(req)) return deny(403, 'This request must come from volumereel.com.')
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return deny(415, 'Send JSON.')

  // The ids: a short list of strings, each one an exact match in the library list. Anything else is refused
  // whole. Request text is never put into a storage path: the path is built from the clip findReaction() returns.
  let text: string
  try {
    text = await req.text()
  } catch {
    return deny(400, BAD)
  }
  if (text.length > 8000) return deny(413, 'Request too large.')
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return deny(400, 'Bad JSON.')
  }
  const ids = body && typeof body === 'object' && !Array.isArray(body) ? (body as { ids?: unknown }).ids : null
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > ZIP_MAX_CLIPS) return deny(400, BAD)
  const clips = new Map<string, Reaction>()
  for (const id of ids) {
    const clip = typeof id === 'string' && id.length <= 64 ? findReaction(id) : null
    if (!clip) return deny(400, BAD)
    clips.set(clip.id, clip) // the same id twice is one file
  }
  const list = [...clips.values()]

  // The license must be active right now (a refund turns the cookie off), and inside its download budget.
  try {
    const lic = await getCurrentLicense()
    if (!lic) return locked()
    const budget = await spendDownloads(lic.key, list.length)
    if (!budget.ok) return deny(429, budgetMessage(budget), { 'Retry-After': String(budget.resetSec) })
  } catch (err) {
    console.error('[reactions] zip check', err)
    return deny(500, 'Something went wrong on our side. Try again in a minute.')
  }

  // Read the first file before answering, so broken storage is a clean 500 and not a cut-off zip.
  const reads = new Map<string, Promise<Uint8Array>>()
  try {
    reads.set(list[0].id, Promise.resolve(await originalBytes(list[0])))
  } catch (err) {
    console.error('[reactions] zip storage', list[0].id, err)
    return deny(500, 'That clip is missing on our side.')
  }
  const stream = zipStream(
    list.map((clip) => ({
      name: originalName(clip),
      read: () =>
        reads.get(clip.id) ??
        originalBytes(clip).catch((err) => {
          console.error('[reactions] zip storage', clip.id, err)
          throw err
        }),
    })),
  )

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${zipName(list.length)}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
