import { createHash } from 'node:crypto'
import { get } from '@vercel/blob'
import { cookies } from 'next/headers'
import { getCurrentLicense, LICENSE_COOKIE, verifyLicenseCookie } from './billing/license'
import { findReaction, type Reaction } from './reactions'
import { hit, LIMITS } from './security/ratelimit'

/**
 * The small silent preview of a clip (540 x 960 mp4) or its poster frame (jpg), read from the PRIVATE
 * Vercel Blob store (previews/<id>.mp4, previews/<id>.jpg). These files are not in public/ and not in the
 * deployment: the store refuses every read without our server token, so the routes that call this are the
 * only way to them. `clip` must come from findReaction(): the path is built from an id that is in the
 * library list, never from request text.
 *
 * Answers Range requests (Safari will not play a video without them) and If-None-Match. The browser may
 * keep its copy for a day (`private`: no shared cache or CDN may store it).
 */
export type PreviewKind = 'preview' | 'poster'

const FILE = {
  preview: { ext: 'mp4', type: 'video/mp4' },
  poster: { ext: 'jpg', type: 'image/jpeg' },
} as const

export async function previewResponse(clip: Reaction, kind: PreviewKind, req: Request): Promise<Response | null> {
  const { ext, type } = FILE[kind]
  const file = await get(`previews/${clip.id}.${ext}`, { access: 'private' }).catch((err) => {
    console.error('[reactions] preview storage error', clip.id, err)
    return null
  })
  if (file?.statusCode !== 200) {
    console.error('[reactions] missing preview', clip.id, kind)
    return null
  }
  const etag = `"${createHash('sha256').update(`${clip.id}.${ext}:${file.blob.etag}`).digest('hex').slice(0, 24)}"`
  const base = {
    'Content-Type': type,
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, max-age=86400',
    'Accept-Ranges': 'bytes',
    ETag: etag,
    Vary: 'Cookie, Authorization',
    'X-Content-Type-Options': 'nosniff',
  }
  if (req.headers.get('if-none-match') === etag) {
    await file.stream.cancel().catch(() => {})
    return new Response(null, { status: 304, headers: base })
  }
  // Previews are a few hundred KB at most, so the whole file is read and a range is cut from it.
  const bytes = new Uint8Array(await new Response(file.stream).arrayBuffer())
  const size = bytes.byteLength
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')?.trim() ?? '')
  if (range && (range[1] || range[2])) {
    let start: number
    let end: number
    if (range[1]) {
      start = Number(range[1])
      end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
    } else {
      start = Math.max(0, size - Number(range[2]))
      end = size - 1
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) {
      return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${size}` } })
    }
    return new Response(bytes.subarray(start, end + 1), {
      status: 206,
      headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    })
  }
  return new Response(bytes, { headers: { ...base, 'Content-Length': String(size) } })
}

const deny = (status: number, error: string, extra: Record<string, string> = {}) =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } })

/**
 * The browser routes /api/reactions/[id]/preview and /poster: a signed license cookie whose license is active,
 * or 402. Free clips are public files (public/free), so the pages never ask this route for them, but it
 * answers for every clip in the list all the same, by the same rule.
 */
export async function licensedPreview(req: Request, id: string, kind: PreviewKind): Promise<Response> {
  // Only ids from the list are ever turned into a path.
  const clip = findReaction(id)
  if (!clip) return deny(404, 'No such reaction.')
  const locked = () => deny(402, 'This reaction is locked. Get a license at /#pricing, or sign in at /signin.')

  // First the cheap check, with no database and no storage: is there a cookie that we signed?
  // Nobody without one gets any further, so the open internet cannot make this route read storage.
  const key = verifyLicenseCookie((await cookies()).get(LICENSE_COOKIE)?.value)
  if (!key) return locked()

  // Then three things at once, to keep a grid of 40 tiles quick: the license must be active in the database,
  // the license must be inside its rate limit, and the file is read from storage. The file is only sent when
  // the first two pass; otherwise it is dropped here.
  const file = previewResponse(clip, kind, req).catch((err) => {
    console.error('[reactions] preview', clip.id, err)
    return null
  })
  let lic: Awaited<ReturnType<typeof getCurrentLicense>>
  let rate: Awaited<ReturnType<typeof hit>>
  try {
    // One license (or one stolen cookie) cannot pull the library in a loop. The bucket name holds a hash, not the key.
    ;[lic, rate] = await Promise.all([getCurrentLicense(), hit(`pv:${createHash('sha256').update(key).digest('hex').slice(0, 32)}`, LIMITS.preview)])
  } catch (err) {
    console.error('[reactions] preview check', err)
    return deny(500, 'Something went wrong on our side. Try again in a minute.')
  }
  if (!lic) return locked()
  if (!rate.ok) return deny(429, 'Too many previews at once. Wait a minute, then carry on.', { 'Retry-After': String(rate.resetSec) })

  return (await file) ?? deny(500, 'That clip is missing on our side.')
}
