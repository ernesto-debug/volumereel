import { licensedPreview } from '@/lib/preview'

// GET -> the poster frame of the preview (540 x 960 jpg) of a clip, for the browser of a license holder
// (the signed license cookie). Everyone else gets 402. The file comes from the private Blob store: there is
// no public file behind this for a locked clip. Programs use an API key: /api/v1/reactions/{id}/poster.

export async function GET(req: Request, ctx: RouteContext<'/api/reactions/[id]/poster'>) {
  const { id } = await ctx.params
  return licensedPreview(req, id, 'poster')
}
