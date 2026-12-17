import type { NextRequest } from 'next/server'
import { getFormats } from '@/lib/queries'
import { parseFormatQuery } from '@/lib/params'

export async function GET(req: NextRequest) {
  // The pages that used this are gone (they redirect to /reactions), so the route is closed too.
  // LEGACY_API=1 opens it again.
  if (process.env.LEGACY_API !== '1') return Response.json({ error: 'Gone.' }, { status: 410 })
  const { query } = parseFormatQuery(Object.fromEntries(req.nextUrl.searchParams))
  const { formats, total } = await getFormats(query)
  return Response.json({ formats, total })
}
