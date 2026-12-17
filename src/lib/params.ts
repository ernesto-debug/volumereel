import type { FormatQuery, Sort } from './queries'

type Raw = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined

/** URL params → a normalized query, plus the string the grid reuses to load more pages. */
export function parseFormatQuery(raw: Raw): { query: FormatQuery; qs: string } {
  const sort = one(raw.sort) as Sort | undefined
  const query: FormatQuery = {
    niche: one(raw.niche)?.slice(0, 60),
    category: one(raw.category)?.slice(0, 60),
    q: one(raw.q)?.slice(0, 80),
    app: one(raw.app) ? Number(one(raw.app)) || undefined : undefined,
    sort: sort && ['top', 'outliers', 'new', 'shuffle'].includes(sort) ? sort : 'top',
    seed: one(raw.seed)?.replace(/[^a-z0-9]/gi, '').slice(0, 8),
    page: Math.min(250, Math.max(0, Number(one(raw.page)) || 0)),
  }
  const qs = new URLSearchParams()
  for (const k of ['niche', 'category', 'q', 'app', 'sort', 'seed'] as const) {
    const v = query[k]
    if (v !== undefined && !(k === 'sort' && v === 'top')) qs.set(k, String(v))
  }
  return { query, qs: qs.toString() }
}
