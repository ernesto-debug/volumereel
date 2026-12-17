import { apiError, REACTION_ID_RE, withApiKey } from '@/lib/api/v1'
import { originalResponse } from '@/lib/original'
import { findReaction } from '@/lib/reactions'

// GET /api/v1/reactions/{id}/download  ->  the clean 1080 x 1920 mp4, streamed.
// The id is looked up in the library list first; only an id from that list becomes a storage path.

export async function GET(req: Request, ctx: RouteContext<'/api/v1/reactions/[id]/download'>) {
  return withApiKey(req, 'download', async () => {
    const { id } = await ctx.params
    const clip = REACTION_ID_RE.test(id) ? findReaction(id) : null
    if (!clip) return apiError(404, 'not_found', 'No reaction has that id.')
    const file = await originalResponse(clip)
    return file ?? apiError(500, 'internal_error', 'That clip is missing on our side.')
  })
}
