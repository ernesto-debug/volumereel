import { connection } from 'next/server'
import { touchApiKey, verifyApiKey } from '../apikeys'
import { isFree, type Reaction } from '../reactions'
import { clientTag, hit, LIMITS, type LimitResult } from '../security/ratelimit'
import { SITE } from '../site'

// Shared by every /api/v1 route: the key check, the rate limit, and one shape for errors.
// Auth is the Authorization header only. A key in the URL would end up in server logs,
// browser history and Referer headers, so it is refused outright.

export type ErrorCode =
  | 'missing_key'
  | 'invalid_key'
  | 'key_in_url'
  | 'license_inactive'
  | 'invalid_request'
  | 'not_found'
  | 'method_not_allowed'
  | 'rate_limited'
  | 'internal_error'

const BASE_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

export function apiError(status: number, code: ErrorCode, message: string, headers: Record<string, string> = {}): Response {
  return Response.json({ error: { code, message } }, { status, headers: { ...BASE_HEADERS, ...headers } })
}

export function apiJson(body: unknown): Response {
  return Response.json(body, { headers: BASE_HEADERS })
}

const limitHeaders = (r: LimitResult): Record<string, string> => ({
  'X-RateLimit-Limit': String(r.limit),
  'X-RateLimit-Remaining': String(r.remaining),
  'X-RateLimit-Reset': String(r.resetSec),
})

const tooMany = (r: LimitResult, message: string) => apiError(429, 'rate_limited', message, { ...limitHeaders(r), 'Retry-After': String(r.resetSec) })

export interface ApiCtx {
  keyId: string
  licenseKey: string
}

/** Runs `handler` for a request that carries a working API key. Everything else gets a JSON error. */
export async function withApiKey(req: Request, kind: 'read' | 'download', handler: (ctx: ApiCtx) => Promise<Response>): Promise<Response> {
  await connection() // request time only: nothing here may be prerendered or cached
  try {
    const params = new URL(req.url).searchParams
    if (['key', 'api_key', 'apikey', 'token', 'access_token'].some((p) => params.has(p))) {
      return apiError(400, 'key_in_url', 'Send the API key in the Authorization header, never in the URL.')
    }
    const header = req.headers.get('authorization') ?? ''
    const raw = /^Bearer\s+(\S+)$/i.exec(header.trim())?.[1]
    if (!raw) {
      return apiError(401, 'missing_key', `Send your API key as "Authorization: Bearer <key>". Make one at ${SITE}/api-keys.`, { 'WWW-Authenticate': 'Bearer' })
    }

    const auth = await verifyApiKey(raw)
    if (auth.status === 'invalid') {
      // Slow down anyone trying keys. (A key is 256 random bits, so this is about load, not luck.)
      const bad = await hit(`apibad:${clientTag(req.headers)}`, LIMITS.apiBadKey)
      if (!bad.ok) return tooMany(bad, 'Too many requests with a bad key. Wait a minute.')
      return apiError(401, 'invalid_key', 'That API key is not valid or was revoked.', { 'WWW-Authenticate': 'Bearer error="invalid_token"' })
    }
    if (auth.status === 'inactive') {
      return apiError(403, 'license_inactive', 'The license behind this key is not active.')
    }

    const main = await hit(`api:${auth.keyId}`, LIMITS.api)
    if (!main.ok) return tooMany(main, `Rate limit: ${LIMITS.api.limit} requests a minute per key.`)
    let shown = main
    if (kind === 'download') {
      const dl = await hit(`apidl:${auth.keyId}`, LIMITS.apiDownload)
      if (!dl.ok) return tooMany(dl, `Rate limit: ${LIMITS.apiDownload.limit} downloads a minute per key.`)
      shown = dl
    }
    await touchApiKey(auth.keyId)

    const res = await handler({ keyId: auth.keyId, licenseKey: auth.licenseKey })
    for (const [k, v] of Object.entries(limitHeaders(shown))) res.headers.set(k, v)
    return res
  } catch (err) {
    // The details go to the server log only.
    console.error('[api/v1]', err)
    return apiError(500, 'internal_error', 'Something went wrong on our side. Try again in a minute.')
  }
}

/** Reaction ids are lowercase words and numbers joined by dashes. Anything else never reaches a lookup. */
export const REACTION_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+){1,6}$/

/**
 * Free clips have a public preview file. Every other preview is behind the API key, like the download:
 * the link alone gives nothing.
 */
export function reactionJson(r: Reaction) {
  const free = isFree(r.id)
  return {
    id: r.id,
    persona: r.persona,
    emotion: r.emotion,
    seconds: r.seconds,
    preview_url: free ? `${SITE}/free/${r.id}.mp4` : `${SITE}/api/v1/reactions/${r.id}/preview`,
    poster_url: free ? `${SITE}/free/${r.id}.jpg` : `${SITE}/api/v1/reactions/${r.id}/poster`,
  }
}

export const apiDownloadUrl = (r: Reaction) => `${SITE}/api/v1/reactions/${r.id}/download`
