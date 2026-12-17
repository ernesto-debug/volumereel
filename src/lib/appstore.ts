import { cacheLife } from 'next/cache'

/** Public App Store data (Apple's free iTunes endpoints), cached so repeat questions are instant. */

export const GENRES: Record<string, number> = {
  'Health & Fitness': 6013,
  Education: 6017,
  Lifestyle: 6012,
  Productivity: 6007,
  'Photo & Video': 6008,
  'Social Networking': 6005,
  Entertainment: 6016,
  Utilities: 6002,
  Finance: 6015,
  Games: 6014,
  Music: 6011,
  Travel: 6003,
  Business: 6000,
  'Food & Drink': 6023,
  Shopping: 6024,
  Medical: 6020,
  Sports: 6004,
  News: 6009,
  Reference: 6006,
  Books: 6018,
  'Graphics & Design': 6027,
  Navigation: 6010,
  Weather: 6001,
  'Developer Tools': 6026,
}

export function genreId(name?: string): number | null {
  if (!name) return null
  const hit = Object.entries(GENRES).find(([g]) => g.toLowerCase() === name.toLowerCase().replace(/\band\b/, '&'))
  return hit ? hit[1] : null
}

export interface StoreAppFull {
  storeId: number
  name: string
  developer: string
  genre: string
  price: string
  rating: number | null
  ratingsCount: number | null
  released: string | null
  lastUpdate: string | null
  version: string | null
  sizeMb: number | null
  description: string
  url: string
  icon: string
  screenshots: string[]
}

async function getJson(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) })
  if (!r.ok) throw new Error(`App Store returned ${r.status}`)
  return r.json()
}

function toFull(x: Record<string, unknown>): StoreAppFull {
  return {
    storeId: x.trackId as number,
    name: (x.trackName as string) ?? '',
    developer: (x.artistName as string) ?? '',
    genre: (x.primaryGenreName as string) ?? '',
    price: (x.formattedPrice as string) ?? 'Free',
    rating: typeof x.averageUserRating === 'number' ? Math.round((x.averageUserRating as number) * 100) / 100 : null,
    ratingsCount: typeof x.userRatingCount === 'number' ? (x.userRatingCount as number) : null,
    released: ((x.releaseDate as string) ?? '').slice(0, 10) || null,
    lastUpdate: ((x.currentVersionReleaseDate as string) ?? '').slice(0, 10) || null,
    version: (x.version as string) ?? null,
    sizeMb: x.fileSizeBytes ? Math.round(Number(x.fileSizeBytes) / 1e6) : null,
    description: (x.description as string) ?? '',
    url: ((x.trackViewUrl as string) ?? '').split('?')[0],
    icon: (x.artworkUrl512 as string) ?? (x.artworkUrl100 as string) ?? '',
    screenshots: ((x.screenshotUrls as string[]) ?? []).slice(0, 4),
  }
}

/** Search by name, or look up directly from an App Store link or id. */
export async function storeSearch(q: string, limit = 10): Promise<StoreAppFull[]> {
  'use cache'
  cacheLife('hours')
  const id = q.match(/id(\d{6,})/)?.[1] ?? (/^\d{6,}$/.test(q.trim()) ? q.trim() : null)
  const url = id
    ? `https://itunes.apple.com/lookup?id=${id}&country=us`
    : `https://itunes.apple.com/search?${new URLSearchParams({ term: q, entity: 'software', country: 'us', limit: String(limit) })}`
  const d = (await getJson(url)) as { results?: Record<string, unknown>[] }
  return (d.results ?? []).filter((x) => x.trackId).map(toFull)
}

export type Chart = 'grossing' | 'free' | 'paid'

export interface ChartEntry {
  rank: number
  storeId: number
  name: string
  developer: string
  genre: string
  price: string
  url: string
  icon: string
}

/** Apple's top charts (US), overall or for one category. */
export async function storeChart(chart: Chart, genre: number | null, limit: number): Promise<ChartEntry[]> {
  'use cache'
  cacheLife('hours')
  const feed = { grossing: 'topgrossingapplications', free: 'topfreeapplications', paid: 'toppaidapplications' }[chart]
  const d = (await getJson(`https://itunes.apple.com/us/rss/${feed}/limit=${Math.min(100, limit)}${genre ? `/genre=${genre}` : ''}/json`)) as {
    feed?: { entry?: Record<string, { label?: string; attributes?: Record<string, string> }>[] | Record<string, unknown> }
  }
  const raw = d.feed?.entry
  const entries = (Array.isArray(raw) ? raw : raw ? [raw] : []) as Record<string, { label?: string; attributes?: Record<string, string> } & Record<string, unknown>>[]
  return entries.map((e, i) => {
    const images = (e['im:image'] as unknown as { label: string }[] | undefined) ?? []
    return {
      rank: i + 1,
      storeId: Number(e.id?.attributes?.['im:id'] ?? 0),
      name: e['im:name']?.label ?? '',
      developer: e['im:artist']?.label ?? '',
      genre: e.category?.attributes?.label ?? '',
      price: e['im:price']?.attributes?.amount === '0.00000' ? 'Free' : (e['im:price']?.label ?? ''),
      url: (e.id?.label ?? '').split('?')[0],
      icon: images.at(-1)?.label ?? '',
    }
  })
}

export interface Review {
  rating: number
  title: string
  text: string
  version: string | null
  date: string | null
}

/** Up to 50 US reviews per page, newest first or most helpful first. */
export async function storeReviews(storeId: number, sort: 'mostrecent' | 'mosthelpful', page = 1): Promise<Review[]> {
  'use cache'
  cacheLife('hours')
  const d = (await getJson(`https://itunes.apple.com/us/rss/customerreviews/page=${page}/id=${storeId}/sortby=${sort}/json`)) as {
    feed?: { entry?: Record<string, { label?: string }>[] | Record<string, { label?: string }> }
  }
  const raw = d.feed?.entry
  const entries = Array.isArray(raw) ? raw : raw ? [raw] : []
  return entries
    .filter((e) => e['im:rating'])
    .map((e) => ({
      rating: Number(e['im:rating']?.label ?? 0),
      title: e.title?.label ?? '',
      text: (e.content?.label ?? '').slice(0, 700),
      version: e['im:version']?.label ?? null,
      date: (e.updated?.label ?? '').slice(0, 10) || null,
    }))
}
