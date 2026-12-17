import { apiJson, withApiKey } from '@/lib/api/v1'
import { PERSONAS } from '@/lib/reactions'

// GET /api/v1/personas  ->  every face in the library, with how many clips it has.

export async function GET(req: Request) {
  return withApiKey(req, 'read', async () =>
    apiJson({
      data: PERSONAS.map((p) => ({
        slug: p.slug,
        name: p.name,
        count: p.clips.length,
        emotions: [...new Set(p.clips.map((c) => c.emotion))].sort(),
      })),
    }),
  )
}
