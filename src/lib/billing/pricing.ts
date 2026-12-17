import { sql } from '../db'
import { ladderConfig, lifetimePriceFor, type LifetimePrice } from './ladder'

export type { LifetimePrice } from './ladder'

/**
 * The live lifetime price. Counts paid lifetime sales on every call, so it is
 * never cached: Server Components that call it must sit inside <Suspense>.
 * Refunds and $0 sales (100% promo codes) don't move the ladder.
 */
export async function getLifetimePrice(): Promise<LifetimePrice> {
  const count = () => sql<{ sold: number }[]>`
    select count(*)::int as sold
    from purchases
    where kind = 'lifetime' and status = 'paid' and amount_cents > 0
  `
  // A read, so it is safe to ask again: a connection the database closed while this instance slept fails once.
  const [row] = await count().catch(() => count())
  return lifetimePriceFor(row?.sold ?? 0, ladderConfig())
}

/**
 * Paid lifetime licenses bought between two moments (the flash sale's start and now), either plan.
 * The same rule as the ladder count: refunds and $0 sales are left out.
 */
export async function lifetimeSalesBetween(fromMs: number, toMs: number): Promise<number> {
  const count = () => sql<{ n: number }[]>`
    select count(*)::int as n
    from purchases
    where kind = 'lifetime' and status = 'paid' and amount_cents > 0
      and created_at >= ${new Date(fromMs)} and created_at < ${new Date(toMs)}
  `
  const [row] = await count().catch(() => count())
  return row?.n ?? 0
}
