import { apiError, REACTION_ID_RE, withApiKey } from '@/lib/api/v1'
import { previewResponse } from '@/lib/preview'
import { findReaction } from '@/lib/reactions'

// GET /api/v1/reactions/{id}/poster  ->  the poster frame of the preview (540 x 960 jpg), streamed.
// Needs the API key like every other /api/v1 call. The id is looked up in the library list first.

export async function GET(req: Request, ctx: RouteContext<'/api/v1/reactions/[id]/poster'>) {
  return withApiKey(req, 'read', async () => {
    const { id } = await ctx.params
    const clip = REACTION_ID_RE.test(id) ? findReaction(id) : null
    if (!clip) return apiError(404, 'not_found', 'No reaction has that id.')
    const file = await previewResponse(clip, 'poster', req)
    return file ?? apiError(500, 'internal_error', 'That clip is missing on our side.')
  })
}
