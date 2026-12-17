import { cacheLife } from 'next/cache'
import { sql } from './db'

export interface AppLite {
  id: number
  name: string
  slug: string
  iconUrl: string | null
  niche: string | null
  revenueMonth: number | null
}

export interface Format {
  id: string
  hook: string
  videoUrl: string | null
  downloadUrl: string | null
  coverUrl: string | null
  views: number
  likes: number
  shares: number
  outlier: number | null
  durationSec: number | null
  platform: string | null
  creator: string | null
  category: string | null
  postedAt: string | null
  /** A TikTok photo post (swipeable slides), not a video. */
  slideshow: boolean
  app: AppLite | null
}

export interface App extends AppLite {
  storeUrl: string | null
  storeId: number | null
  downloadsMonth: number | null
  rating: number | null
  reviews: number | null
  developer: string | null
  checkedAt: string | null
  formatCount: number
  topViews: number
}

export type Sort = 'top' | 'outliers' | 'new' | 'shuffle'

export interface FormatQuery {
  niche?: string
  category?: string
  q?: string
  app?: number
  sort?: Sort
  seed?: string
  page?: number
}

export const PAGE_SIZE = 40

const formatCols = sql`
  f.id::text, f.hook, f.video_url, f.download_url, f.cover_url,
  f.views::float8 as views, f.likes::float8 as likes, f.shares::float8 as shares,
  f.outlier::float8 as outlier, f.duration_sec, f.platform, f.creator, f.category,
  f.posted_at::text as posted_at,
  a.id as app_id, a.name as app_name, a.slug as app_slug, a.icon_url as app_icon,
  a.niche as app_niche, a.revenue_month as app_revenue
`

function toFormat(r: Record<string, unknown>): Format {
  return {
    id: r.id as string,
    hook: (r.hook as string) ?? '',
    videoUrl: (r.video_url as string) ?? null,
    downloadUrl: (r.download_url as string) ?? null,
    coverUrl: (r.cover_url as string) ?? null,
    views: Number(r.views ?? 0),
    likes: Number(r.likes ?? 0),
    shares: Number(r.shares ?? 0),
    outlier: r.outlier == null ? null : Number(r.outlier),
    durationSec: (r.duration_sec as number) ?? null,
    platform: (r.platform as string) ?? null,
    creator: (r.creator as string) ?? null,
    category: (r.category as string) ?? null,
    postedAt: (r.posted_at as string) ?? null,
    slideshow: /\/photo\//.test((r.video_url as string) ?? ''),
    app: r.app_id
      ? {
          id: r.app_id as number,
          name: r.app_name as string,
          slug: r.app_slug as string,
          iconUrl: (r.app_icon as string) ?? null,
          niche: (r.app_niche as string) ?? null,
          revenueMonth: (r.app_revenue as number) ?? null,
        }
      : null,
  }
}

export async function getFormats(q: FormatQuery): Promise<{ formats: Format[]; total: number }> {
  'use cache'
  cacheLife('hours')
  const like = q.q ? `%${q.q.toLowerCase().replace(/[\\%_]/g, (c) => '\\' + c)}%` : null
  const where = sql`
    where f.cover_url is not null and f.app_id is not null
    ${q.niche ? sql`and a.niche = ${q.niche}` : sql``}
    ${q.category === 'slideshow' ? sql`and f.video_url ilike '%/photo/%'` : q.category ? sql`and f.category = ${q.category}` : sql``}
    ${q.app ? sql`and f.app_id = ${q.app}` : sql``}
    ${like ? sql`and (lower(f.hook) like ${like} or lower(a.name) like ${like})` : sql``}
  `
  const order =
    q.sort === 'outliers'
      ? sql`order by coalesce(f.outlier between 2 and 999, false) desc, f.outlier desc nulls last, f.views desc`
      : q.sort === 'new'
        ? sql`order by f.posted_at desc nulls last, f.views desc`
        : q.sort === 'shuffle'
          ? sql`order by hashtext(f.id::text || ${q.seed ?? '1'})`
          : sql`order by f.views desc`
  const page = Math.max(0, q.page ?? 0)
  const rows = await sql`
    select ${formatCols} from formats f left join apps a on a.id = f.app_id
    ${where} ${order} limit ${PAGE_SIZE} offset ${page * PAGE_SIZE}
  `
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from formats f left join apps a on a.id = f.app_id ${where}`
  return { formats: rows.map(toFormat), total: n }
}

export async function getFormat(id: string): Promise<Format | null> {
  'use cache'
  cacheLife('days')
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const [row] = await sql`select ${formatCols} from formats f left join apps a on a.id = f.app_id where f.id = ${id}`
  return row ? toFormat(row) : null
}

export async function getNiches(): Promise<{ niche: string; formats: number }[]> {
  'use cache'
  cacheLife('days')
  return sql<{ niche: string; formats: number }[]>`
    select a.niche, count(*)::int as formats from formats f join apps a on a.id = f.app_id
    where a.niche is not null group by a.niche order by formats desc limit 20
  `
}

export async function getCategories(): Promise<{ category: string; formats: number }[]> {
  'use cache'
  cacheLife('days')
  const [cats, [slides]] = await Promise.all([
    sql<{ category: string; formats: number }[]>`
      select category, count(*)::int as formats from formats
      where category ~ '^[a-zA-Z-]+$' and category not in ('other', 'Uncategorized')
      group by category having count(*) > 200 order by formats desc
    `,
    sql<{ formats: number }[]>`select count(*)::int as formats from formats where video_url ilike '%/photo/%' and app_id is not null and cover_url is not null`,
  ])
  // Slideshows aren't a content category: they're TikTok photo posts, found by their URL.
  return [{ category: 'slideshow', formats: slides.formats }, ...cats]
}

const appCols = sql`
  id, name, slug, icon_url, niche, revenue_month, store_url, store_id::float8 as store_id,
  downloads_month, rating::float8 as rating, reviews, developer, checked_at::text as checked_at,
  format_count, top_views::float8 as top_views
`

function toApp(r: Record<string, unknown>): App {
  return {
    id: r.id as number,
    name: r.name as string,
    slug: r.slug as string,
    iconUrl: (r.icon_url as string) ?? null,
    niche: (r.niche as string) ?? null,
    revenueMonth: (r.revenue_month as number) ?? null,
    storeUrl: (r.store_url as string) ?? null,
    storeId: r.store_id == null ? null : Number(r.store_id),
    downloadsMonth: (r.downloads_month as number) ?? null,
    rating: r.rating == null ? null : Number(r.rating),
    reviews: (r.reviews as number) ?? null,
    developer: (r.developer as string) ?? null,
    checkedAt: (r.checked_at as string) ?? null,
    formatCount: Number(r.format_count ?? 0),
    topViews: Number(r.top_views ?? 0),
  }
}

export async function getApps(o: { niche?: string; sort?: 'revenue' | 'formats' | 'views'; q?: string }): Promise<App[]> {
  'use cache'
  cacheLife('hours')
  const like = o.q ? `%${o.q.toLowerCase().replace(/[\\%_]/g, (c) => '\\' + c)}%` : null
  const order =
    o.sort === 'formats'
      ? sql`order by format_count desc`
      : o.sort === 'views'
        ? sql`order by top_views desc`
        : sql`order by revenue_month desc nulls last, format_count desc`
  const rows = await sql`
    select ${appCols} from apps
    where format_count > 0
    ${o.niche ? sql`and niche = ${o.niche}` : sql``}
    ${like ? sql`and lower(name) like ${like}` : sql``}
    ${order} limit 300
  `
  return rows.map(toApp)
}

export async function getApp(slug: string): Promise<App | null> {
  'use cache'
  cacheLife('hours')
  const [row] = await sql`select ${appCols} from apps where slug = ${slug}`
  return row ? toApp(row) : null
}

export async function getStats(): Promise<{ formats: number; apps: number; withRevenue: number }> {
  'use cache'
  cacheLife('days')
  const [r] = await sql<{ formats: number; apps: number; with_revenue: number }[]>`
    select (select count(*)::int from formats where app_id is not null and cover_url is not null) as formats,
           (select count(*)::int from apps where format_count > 0) as apps,
           (select count(*)::int from apps where revenue_month is not null) as with_revenue
  `
  return { formats: r.formats, apps: r.apps, withRevenue: r.with_revenue }
}

/** Everything the landing page shows, real rows only, cached for a day. */
export async function getLanding(): Promise<{
  marquee: Format[]
  niches: { niche: string; formats: Format[] }[]
  spotlight: Format | null
  outliers: Format[]
}> {
  'use cache'
  cacheLife('days')
  const marqueeRows = await sql`
    select ${formatCols} from formats f join apps a on a.id = f.app_id
    where f.cover_url like 'https://storage.googleapis.com/%' and a.icon_url is not null
    order by f.views desc limit 24
  `
  // The front slider: the biggest breakouts per format type, one per app so each tab shows six different apps.
  const types: [string, string][] = [
    ['slideshow', 'Slideshows'],
    ['reaction', 'Reactions'],
    ['POV', 'POV'],
    ['before-after', 'Before & after'],
    ['comedy-skit', 'Skits'],
    ['storytime', 'Storytime'],
    ['trend', 'Trends'],
  ]
  const niches = await Promise.all(
    types.map(async ([type, label]) => {
      const rows = await sql`
        select * from (
          select distinct on (f.app_id) ${formatCols} from formats f join apps a on a.id = f.app_id
          where f.cover_url like 'https://storage.googleapis.com/%' and f.outlier between 2 and 999 and f.views > 200000
          ${type === 'slideshow' ? sql`and f.video_url ilike '%/photo/%'` : sql`and f.category = ${type}`}
          order by f.app_id, f.outlier desc
        ) t order by t.outlier desc limit 6
      `
      return { niche: label, formats: rows.map(toFormat) }
    }),
  )
  const [spot] = await sql`
    select ${formatCols} from formats f join apps a on a.id = f.app_id
    where a.revenue_month >= 500000 and f.download_url is not null and f.cover_url like 'https://storage.googleapis.com/%'
    order by f.views desc limit 1
  `
  const outlierRows = await sql`
    select ${formatCols} from formats f join apps a on a.id = f.app_id
    where f.outlier between 50 and 999 and f.views > 500000 and f.cover_url like 'https://storage.googleapis.com/%'
    order by f.outlier desc limit 4
  `
  return { marquee: marqueeRows.map(toFormat), niches, spotlight: spot ? toFormat(spot) : null, outliers: outlierRows.map(toFormat) }
}

/** Library apps matching App Store ids, so App Store results can show revenue and viral videos. */
export async function getAppsByStoreIds(ids: number[]): Promise<App[]> {
  'use cache'
  cacheLife('hours')
  const clean = [...new Set(ids.filter((n) => Number.isSafeInteger(n) && n > 0))].slice(0, 100)
  if (clean.length === 0) return []
  const rows = await sql`select ${appCols} from apps where store_id = any(${clean}::bigint[])`
  return rows.map(toApp)
}
