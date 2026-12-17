import type { NextRequest } from 'next/server'

export interface StoreApp {
  storeId: number
  name: string
  icon: string
  genre: string
  developer: string
  url: string
  rating: number | null
}

/** App Store search by name, or a direct lookup when given an App Store link or id. Free iTunes API. */
export async function GET(req: NextRequest) {
  // The pages that used this are gone (they redirect to /reactions), so the route is closed too.
  // LEGACY_API=1 opens it again.
  if (process.env.LEGACY_API !== '1') return Response.json({ error: 'Gone.' }, { status: 410 })
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 120)
  if (q.length < 2) return Response.json({ apps: [] })
  const id = q.match(/id(\d{6,})/)?.[1] ?? (/^\d{6,}$/.test(q) ? q : null)
  const url = id
    ? `https://itunes.apple.com/lookup?id=${id}&country=us`
    : `https://itunes.apple.com/search?${new URLSearchParams({ term: q, entity: 'software', country: 'us', limit: '8' })}`
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
    const d = (await r.json()) as { results?: Record<string, unknown>[] }
    const apps: StoreApp[] = (d.results ?? [])
      .filter((x) => x.trackId)
      .map((x) => ({
        storeId: x.trackId as number,
        name: (x.trackName as string) ?? '',
        icon: (x.artworkUrl100 as string) ?? '',
        genre: (x.primaryGenreName as string) ?? '',
        developer: (x.artistName as string) ?? '',
        url: ((x.trackViewUrl as string) ?? '').split('?')[0],
        rating: typeof x.averageUserRating === 'number' ? (x.averageUserRating as number) : null,
      }))
    return Response.json({ apps })
  } catch {
    return Response.json({ apps: [], error: 'App Store search is busy. Try again.' }, { status: 502 })
  }
}
