import { get } from '@vercel/blob'
import { clipFileName } from './bulk'
import type { Reaction } from './reactions'

/**
 * The clean 1080 x 1920 original, streamed from the PRIVATE Vercel Blob store
 * (originals/<id>.mp4). The store refuses every read without our server token, so
 * the routes that call this are the only way to a file, and the caller never sees a
 * storage URL. `clip` must come from findReaction(): the path is built from an id that
 * is in the library list, never from request text. Returns null when the file is missing.
 */
export async function originalResponse(clip: Reaction): Promise<Response | null> {
  const file = await get(`originals/${clip.id}.mp4`, { access: 'private' }).catch((err) => {
    console.error('[reactions] storage error', clip.id, err)
    return null
  })
  if (file?.statusCode !== 200) {
    console.error('[reactions] missing original', clip.id)
    return null
  }
  return new Response(file.stream, {
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(file.blob.size),
      'Content-Disposition': `attachment; filename="${originalName(clip)}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** The file name a downloaded original gets, alone or inside a zip. */
export const originalName = (clip: Reaction) => clipFileName(clip.id)

/**
 * The same original as bytes, for the zip route (a clip is about 1 MB, 7 MB at most). Same rule: `clip` must
 * come from findReaction(). Throws when the file is missing or storage fails.
 */
export async function originalBytes(clip: Reaction): Promise<Uint8Array> {
  const file = await get(`originals/${clip.id}.mp4`, { access: 'private' })
  if (file?.statusCode !== 200) throw new Error(`missing original ${clip.id}`)
  return new Uint8Array(await new Response(file.stream).arrayBuffer())
}
