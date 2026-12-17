import { connection } from 'next/server'

// GET -> { online } : how many visitors Beacon analytics saw on the site in the last 5 minutes.
// It is the real number from our own analytics (BEACON_API_KEY, a site-only key that never leaves the server).
// With no key, or if Beacon cannot be reached, it answers { online: null } and the page shows nothing.
const SITE = 'volumereel.com'
const BEACON = 'https://beacon-analytics-one.vercel.app'
const FRESH_MS = 20_000

let last: { at: number; online: Promise<number | null> } | null = null

async function ask(key: string): Promise<number | null> {
  const r = await fetch(`${BEACON}/api/v1/sites/${SITE}/overview?range=today`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(6000),
    cache: 'no-store',
  })
  if (!r.ok) return null
  const d = (await r.json()) as { data?: { online_now?: unknown } }
  const n = d.data?.online_now
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null
}

export async function GET() {
  await connection()
  const key = process.env.BEACON_API_KEY
  const headers = { 'Cache-Control': 'public, max-age=0, s-maxage=20, stale-while-revalidate=40', 'X-Content-Type-Options': 'nosniff' }
  if (!key) return Response.json({ online: null }, { headers })
  const now = Date.now()
  if (!last || now - last.at > FRESH_MS) last = { at: now, online: ask(key).catch(() => null) }
  return Response.json({ online: await last.online }, { headers })
}
