import { apiDownloadUrl, apiError, apiJson, REACTION_ID_RE, reactionJson, withApiKey } from '@/lib/api/v1'
import { findReaction } from '@/lib/reactions'

// GET /api/v1/reactions/{id}  ->  one reaction, with the link to its full-size file.

export async function GET(req: Request, ctx: RouteContext<'/api/v1/reactions/[id]'>) {
  return withApiKey(req, 'read', async () => {
    const { id } = await ctx.params
    const clip = REACTION_ID_RE.test(id) ? findReaction(id) : null
    if (!clip) return apiError(404, 'not_found', 'No reaction has that id.')
    return apiJson({
      ...reactionJson(clip),
      width: 1080,
      height: 1920,
      bytes: clip.bytes,
      // Needs the same Authorization header. The link alone gives nothing.
      download_url: apiDownloadUrl(clip),
    })
  })
}
