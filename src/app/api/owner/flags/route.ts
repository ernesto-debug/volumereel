import { connection } from 'next/server'
import { isFlagStatus } from '@/lib/flag-reasons'
import { flagCounts, flagGroups, setFlagStatus } from '@/lib/flags'
import { isOwnerRequest } from '@/lib/security/owner-session'
import { sameOrigin } from '@/lib/security/origin'

// The owner's side of the flags (the page is /owner/flags). Everyone who is not the owner gets 404 from every method,
// the same answer whether or not they have a license, so the route says nothing about itself.
//   GET  ?status=open|fixed|dismissed            -> { counts, groups }   flagged clips, most flagged first
//   POST { id, from, to }                        -> { moved }            Mark fixed / Dismiss / Reopen every flag of one clip
// Text only: no clip, preview or storage URL is in any answer.

const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' }
const deny = (status: number, error: string) => Response.json({ error }, { status, headers: HEADERS })
const notFound = () => deny(404, 'Not found.')
const ID_RE = /^[a-z0-9-]{1,64}$/

async function owner(): Promise<boolean> {
  try {
    return await isOwnerRequest()
  } catch (err) {
    console.error('[owner] check', err instanceof Error ? err.message : 'error')
    return false
  }
}

export async function GET(req: Request) {
  await connection()
  if (!(await owner())) return notFound()
  const status = new URL(req.url).searchParams.get('status') ?? 'open'
  if (!isFlagStatus(status)) return deny(400, 'status must be open, fixed or dismissed.')
  try {
    const [counts, groups] = await Promise.all([flagCounts(), flagGroups(status)])
    return Response.json({ counts, groups }, { headers: HEADERS })
  } catch (err) {
    console.error('[owner] flags', err instanceof Error ? err.message : 'error')
    return deny(500, 'Something went wrong on our side.')
  }
}

export async function POST(req: Request) {
  if (!(await owner())) return notFound()
  if (!sameOrigin(req)) return deny(403, 'This request must come from volumereel.com.')
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return deny(415, 'Send JSON.')
  let body: unknown
  try {
    const text = await req.text()
    if (text.length > 1000) return deny(413, 'Request too large.')
    body = JSON.parse(text)
  } catch {
    return deny(400, 'Bad JSON.')
  }
  const { id, from, to } = (body && typeof body === 'object' ? body : {}) as { id?: unknown; from?: unknown; to?: unknown }
  // The id is matched against stored rows only (a clip taken out of the library can still have flags), never used as a path.
  if (typeof id !== 'string' || !ID_RE.test(id) || !isFlagStatus(from) || !isFlagStatus(to) || from === to) {
    return deny(400, 'Send { "id", "from", "to" } with two different statuses.')
  }
  try {
    const moved = await setFlagStatus(id, from, to)
    return moved ? Response.json({ moved }, { headers: HEADERS }) : deny(404, 'No flags like that on this clip.')
  } catch (err) {
    console.error('[owner] set status', err instanceof Error ? err.message : 'error')
    return deny(500, 'Something went wrong on our side.')
  }
}
