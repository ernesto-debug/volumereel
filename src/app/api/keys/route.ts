import { cleanKeyName, createApiKey, listApiKeys, MAX_ACTIVE_KEYS } from '@/lib/apikeys'
import { connection } from 'next/server'
import { guardKeys, keysError, keysJson } from '@/lib/api/keys-guard'

// GET  /api/keys           -> { keys }            the visitor's active keys (prefix only)
// POST /api/keys { name }  -> { key, secret }     makes a key; `secret` is shown this once
// Both need the license cookie. POST also needs a same-origin request and is rate limited.

export async function GET(req: Request) {
  await connection()
  try {
    const g = await guardKeys(req, false)
    if (!g.ok) return g.response
    return keysJson({ keys: await listApiKeys(g.licenseKey) })
  } catch (err) {
    console.error('[api/keys] list', err)
    return keysError(500, 'internal_error', 'Something went wrong on our side.')
  }
}

export async function POST(req: Request) {
  await connection()
  try {
    const g = await guardKeys(req, true)
    if (!g.ok) return g.response
    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
      return keysError(415, 'invalid_request', 'Send JSON.')
    }
    const text = await req.text()
    if (text.length > 1000) return keysError(413, 'invalid_request', 'Request too large.')
    let body: { name?: unknown }
    try {
      body = JSON.parse(text || '{}')
    } catch {
      return keysError(400, 'invalid_request', 'Bad JSON.')
    }
    const made = await createApiKey(g.licenseKey, cleanKeyName(body?.name))
    if (!made.ok) {
      return made.reason === 'limit'
        ? keysError(409, 'key_limit', `You can have ${MAX_ACTIVE_KEYS} keys. Revoke one to make another.`)
        : keysError(402, 'license_required', 'API keys need an active license.')
    }
    return keysJson({ key: made.key, secret: made.secret }, 201)
  } catch (err) {
    console.error('[api/keys] create', err)
    return keysError(500, 'internal_error', 'Something went wrong on our side.')
  }
}
