import { connection } from 'next/server'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { touchApiKey, verifyApiKey } from '@/lib/apikeys'
import { buildServer, type Caller } from '@/lib/mcp/server'
import { clientTag, hit, LIMITS, type LimitResult } from '@/lib/security/ratelimit'
import { SITE } from '@/lib/site'

// https://volumereel.com/mcp: the MCP server for Claude Code and other MCP clients.
// Streamable HTTP, stateless (no sessions), JSON answers. One McpServer per request, built for that caller only.
//
// Auth is the same as /api/v1: an API key (vrk_live_...) in "Authorization: Bearer", checked with verifyApiKey()
// (hash lookup, key not revoked, license active). A key in the URL is refused. A key that is wrong, revoked or whose
// license is not active is refused with 401/403 before any tool runs. No Authorization header at all = the free tier
// (the 100 free clips, previews only, no downloads). Rate limits are the /api/v1 ones: with a key every request
// counts in `api:<key id>`; without one, in `mcpfree:<ip tag>`; wrong keys in `apibad:<ip tag>`.

const MAX_BODY = 64 * 1024
const BASE_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const ALLOWED_ORIGINS = new Set([SITE, 'https://www.volumereel.com'])

const fail = (status: number, code: string, message: string, headers: Record<string, string> = {}) =>
  Response.json({ error: { code, message } }, { status, headers: { ...BASE_HEADERS, ...headers } })

const limitHeaders = (r: LimitResult): Record<string, string> => ({
  'X-RateLimit-Limit': String(r.limit),
  'X-RateLimit-Remaining': String(r.remaining),
  'X-RateLimit-Reset': String(r.resetSec),
})
const tooMany = (r: LimitResult, message: string) => fail(429, 'rate_limited', message, { ...limitHeaders(r), 'Retry-After': String(r.resetSec) })

/** Reads at most MAX_BODY bytes. Null when the body is bigger. */
async function readBody(req: Request): Promise<string | null> {
  const declared = Number(req.headers.get('content-length') ?? '0')
  if (declared > MAX_BODY) return null
  if (!req.body) return ''
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export async function POST(req: Request): Promise<Response> {
  await connection() // request time only: nothing here may be prerendered or cached
  try {
    // A web page on another site must not drive this endpoint with a visitor's browser.
    const origin = req.headers.get('origin')
    if (origin && !ALLOWED_ORIGINS.has(origin)) return fail(403, 'bad_origin', 'Requests from other websites are not allowed.')

    const params = new URL(req.url).searchParams
    if (['key', 'api_key', 'apikey', 'token', 'access_token'].some((p) => params.has(p))) {
      return fail(400, 'key_in_url', 'Send the API key in the Authorization header, never in the URL.')
    }

    // ---- who is calling ----
    let caller: Caller
    let rate: LimitResult
    const header = (req.headers.get('authorization') ?? '').trim()
    if (!header) {
      caller = { tier: 'free' }
      rate = await hit(`mcpfree:${clientTag(req.headers)}`, LIMITS.mcpFree)
      if (!rate.ok) return tooMany(rate, `Rate limit: ${LIMITS.mcpFree.limit} requests a minute without an API key.`)
    } else {
      const raw = /^Bearer\s+(\S+)$/i.exec(header)?.[1] ?? ''
      const auth = await verifyApiKey(raw)
      if (auth.status === 'invalid') {
        const bad = await hit(`apibad:${clientTag(req.headers)}`, LIMITS.apiBadKey)
        if (!bad.ok) return tooMany(bad, 'Too many requests with a bad key. Wait a minute.')
        return fail(401, 'invalid_key', `That API key is not valid or was revoked. Keys start with vrk_live_ and are made at ${SITE}/api-keys.`, {
          'WWW-Authenticate': 'Bearer error="invalid_token"',
        })
      }
      if (auth.status === 'inactive') return fail(403, 'license_inactive', 'The license behind this key is not active.')
      caller = { tier: 'licensed', keyId: auth.keyId, licenseKey: auth.licenseKey }
      rate = await hit(`api:${auth.keyId}`, LIMITS.api)
      if (!rate.ok) return tooMany(rate, `Rate limit: ${LIMITS.api.limit} requests a minute per key (shared with the REST API).`)
      await touchApiKey(auth.keyId)
    }

    // ---- the message ----
    const text = await readBody(req)
    if (text === null) return fail(413, 'too_large', `Request bodies are limited to ${MAX_BODY / 1024} KB.`)
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: the body is not JSON.' } }, { status: 400, headers: BASE_HEADERS })
    }
    // One message per request, so the rate limit above counts every tool call.
    if (Array.isArray(body)) {
      return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Batches are not supported. Send one message per request.' } }, { status: 400, headers: BASE_HEADERS })
    }

    const server = buildServer(caller)
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    await server.connect(transport)
    try {
      const res = await transport.handleRequest(req, { parsedBody: body })
      const headers = new Headers(res.headers)
      for (const [k, v] of Object.entries({ ...BASE_HEADERS, ...limitHeaders(rate) })) headers.set(k, v)
      // The answer is read here, before the server is closed, so nothing streams after this function returns.
      const out = res.body ? await res.arrayBuffer() : null
      return new Response(out, { status: res.status, headers })
    } finally {
      await server.close().catch(() => {})
    }
  } catch (err) {
    // The details go to the server log only.
    console.error('[mcp]', err instanceof Error ? err.message : 'error')
    return fail(500, 'internal_error', 'Something went wrong on our side. Try again in a minute.')
  }
}

// No server-to-client stream and no sessions: only POST is answered.
async function onlyPost(): Promise<Response> {
  await connection()
  return fail(405, 'method_not_allowed', `This is the VolumeReel MCP endpoint. Clients POST to it. Setup: ${SITE}/docs#mcp`, { Allow: 'POST' })
}

export { onlyPost as GET, onlyPost as DELETE, onlyPost as PUT, onlyPost as PATCH }
