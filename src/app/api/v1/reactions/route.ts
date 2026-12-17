import { apiError, apiJson, reactionJson, withApiKey } from '@/lib/api/v1'
import { REACTIONS } from '@/lib/reactions'

// GET /api/v1/reactions?persona=&emotion=&limit=&offset=  ->  { data, total, limit, offset, has_more }

const MAX_LIMIT = 100
const MAX_OFFSET = 100_000

/** A whole number written in digits only, inside [min, max]. Anything else is refused, not guessed at. */
function int(raw: string | null, fallback: number, min: number, max: number): number | null {
  if (raw === null) return fallback
  if (!/^\d{1,6}$/.test(raw)) return null
  const n = Number(raw)
  return n >= min && n <= max ? n : null
}

function word(raw: string | null): string | null | undefined {
  if (raw === null || raw === '') return undefined
  return /^[\p{L}\p{N} -]{1,40}$/u.test(raw) ? raw.trim().toLowerCase() : null
}

export async function GET(req: Request) {
  return withApiKey(req, 'read', async () => {
    const q = new URL(req.url).searchParams
    const limit = int(q.get('limit'), 50, 1, MAX_LIMIT)
    const offset = int(q.get('offset'), 0, 0, MAX_OFFSET)
    const persona = word(q.get('persona'))
    const emotion = word(q.get('emotion'))
    if (limit === null) return apiError(400, 'invalid_request', `limit must be a whole number from 1 to ${MAX_LIMIT}.`)
    if (offset === null) return apiError(400, 'invalid_request', `offset must be a whole number from 0 to ${MAX_OFFSET}.`)
    if (persona === null) return apiError(400, 'invalid_request', 'persona must be a name, for example "mina".')
    if (emotion === null) return apiError(400, 'invalid_request', 'emotion must be a word, for example "shock".')

    const matches = REACTIONS.filter(
      (r) => (!persona || r.persona.toLowerCase() === persona) && (!emotion || r.emotion.toLowerCase() === emotion),
    )
    const data = matches.slice(offset, offset + limit).map(reactionJson)
    return apiJson({ data, total: matches.length, limit, offset, has_more: offset + data.length < matches.length })
  })
}
