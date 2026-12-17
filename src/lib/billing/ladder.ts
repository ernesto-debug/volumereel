// The lifetime price ladder as pure math, so it can be checked without a
// database (scripts/billing-check.mjs imports this file directly).
// No imports here, and only type syntax Node can strip.

export interface LadderConfig {
  startCents: number
  stepCents: number
  every: number
  maxCents: number
  /** The price of each tier in order. The last one is the peak and never changes. */
  tiersCents: number[]
  /** How many buyers each tier below the peak holds, in order (one entry fewer than tiersCents). Bonus spots included. */
  sizes: number[]
  /** Extra spots added to a tier after launch, per tier. They are already counted in sizes. */
  bonus: number[]
}

export interface LifetimePrice {
  /** What the next buyer pays. */
  priceCents: number
  /** The price after this tier sells out, or null once the cap is reached. */
  nextPriceCents: number | null
  /** Seats left at priceCents before it climbs, or null once the cap is reached. */
  leftAtThisPrice: number | null
  /** Paid lifetime sales so far. */
  sold: number
  /** Every tier's price in order, and how many buyers each tier holds, so the page can draw the ladder. */
  tiersCents: number[]
  every: number
  /** Spots in each tier below the peak, in order. */
  sizes: number[]
  /** Extra spots that were added to the tier that is open now (0 if none). Already counted in leftAtThisPrice. */
  bonusAtThisPrice: number
}

function int(v: string | undefined, fallback: number): number {
  const n = Number.parseInt(v ?? '', 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/**
 * PRICE_TIERS_CENTS and PRICE_TIER_SIZES (comma lists) override it.
 * A tier with no size given holds PRICE_EVERY buyers (10).
 */
const DEFAULT_TIERS = [4900, 7000, 9900, 14900, 19700, 24000, 30000, 39700, 49700]
const DEFAULT_SIZES = [10, 10, 20, 30, 30, 30, 30, 30]
const STANDARD_99_END = 512
export function ladderConfig(env: Record<string, string | undefined> = process.env): LadderConfig {
  const parsed = (env.PRICE_TIERS_CENTS ?? '')
    .split(',')
    .map((v) => Number.parseInt(v, 10))
    .filter((n) => Number.isFinite(n) && n > 0)
  const tiersCents = (parsed.length ? parsed : DEFAULT_TIERS).sort((a, b) => a - b)
  const every = int(env.PRICE_EVERY, 10)
  const givenSizes = (env.PRICE_TIER_SIZES ?? '')
    .split(',')
    .map((v) => Number.parseInt(v, 10))
    .filter((n) => Number.isFinite(n) && n > 0)
  // The built-in sizes belong to the built-in prices only; custom prices use PRICE_TIER_SIZES or `every`.
  const base = givenSizes.length ? givenSizes : parsed.length ? [] : DEFAULT_SIZES
  const givenBonus = (env.PRICE_TIER_BONUS ?? '').split(',').map((v) => Number.parseInt(v, 10))
  const bonus = tiersCents.slice(0, -1).map((_, i) => (Number.isFinite(givenBonus[i]) && givenBonus[i] > 0 ? givenBonus[i] : 0))
  const standard = !parsed.length && !givenSizes.length
  if (standard) bonus[2] = Math.max(0, STANDARD_99_END - base[0] - bonus[0] - base[1] - bonus[1] - base[2])
  const sizes = tiersCents.slice(0, -1).map((_, i) => (base[i] ?? every) + bonus[i])
  return {
    startCents: tiersCents[0],
    stepCents: tiersCents.length > 1 ? tiersCents[1] - tiersCents[0] : 0,
    every,
    sizes,
    bonus,
    maxCents: tiersCents[tiersCents.length - 1],
    tiersCents,
  }
}

/** Which tier the next buyer is in, and how many spots that tier still has (null at the peak). */
export function tierAt(sold: number, cfg: LadderConfig): { index: number; left: number | null } {
  let rest = Math.max(0, Math.floor(sold))
  for (let i = 0; i < cfg.sizes.length; i++) {
    if (rest < cfg.sizes[i]) return { index: i, left: cfg.sizes[i] - rest }
    rest -= cfg.sizes[i]
  }
  return { index: cfg.tiersCents.length - 1, left: null }
}

export function priceAt(sold: number, cfg: LadderConfig): number {
  return cfg.tiersCents[tierAt(sold, cfg).index]
}

export function lifetimePriceFor(sold: number, cfg: LadderConfig): LifetimePrice {
  const s = Math.max(0, Math.floor(sold))
  const tier = tierAt(s, cfg)
  const priceCents = cfg.tiersCents[tier.index]
  const shared = { sold: s, tiersCents: cfg.tiersCents, every: cfg.every, sizes: cfg.sizes }
  if (tier.left == null) return { priceCents, nextPriceCents: null, leftAtThisPrice: null, bonusAtThisPrice: 0, ...shared }
  return { priceCents, nextPriceCents: cfg.tiersCents[tier.index + 1], leftAtThisPrice: tier.left, bonusAtThisPrice: cfg.bonus[tier.index] ?? 0, ...shared }
}
