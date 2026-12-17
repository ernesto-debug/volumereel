import { revokeApiKey } from '@/lib/apikeys'
import { connection } from 'next/server'
import { guardKeys, keysError, keysJson } from '@/lib/api/keys-guard'

// DELETE /api/keys/{id} -> revokes one of the visitor's own keys, at once.

export async function DELETE(req: Request, ctx: RouteContext<'/api/keys/[id]'>) {
  await connection()
  try {
    const g = await guardKeys(req, true)
    if (!g.ok) return g.response
    const { id } = await ctx.params
    const done = await revokeApiKey(g.licenseKey, id)
    return done ? keysJson({ revoked: true }) : keysError(404, 'not_found', 'No such key.')
  } catch (err) {
    console.error('[api/keys] revoke', err)
    return keysError(500, 'internal_error', 'Something went wrong on our side.')
  }
}
