export function compact(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  const a = Math.abs(v)
  if (a >= 1e9) return (v / 1e9).toFixed(1).replace(/\.0$/, '') + 'B'
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'
  if (a >= 1e4) return Math.round(v / 1e3) + 'K'
  if (a >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'
  return String(Math.round(v))
}

export function revenue(n: number | null | undefined): string | null {
  if (!n) return null
  return `$${compact(n)}/mo`
}

/** "12x" for a believable outlier score, nothing for tiny or runaway ones. */
export function outlier(x: number | null): string | null {
  if (!x || x < 2 || x > 999) return null
  return `${x < 10 ? x.toFixed(1).replace(/\.0$/, '') : Math.round(x)}x`
}

export const PLATFORM: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' }

export function categoryLabel(c: string): string {
  return c === 'POV' ? 'POV' : c.replace(/-/g, ' ').replace(/^\w/, (m) => m.toUpperCase())
}
