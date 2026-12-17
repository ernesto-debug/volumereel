#!/usr/bin/env node
// Prints the lifetime price ladder for 0..60 paid sales, from the same code the
// app uses (src/lib/billing/ladder.ts, loaded with Node's built-in TypeScript
// type stripping, Node 23.6+). Reads PRICE_* from the environment if set:
//   PRICE_START_CENTS=4900 PRICE_STEP_CENTS=2000 PRICE_EVERY=5 PRICE_MAX_CENTS=19900
// Run: node scripts/billing-check.mjs [maxSales]

// Hide Node's one-time "reparsing as ES module" notice for the .ts import.
process.removeAllListeners('warning')
const { ladderConfig, lifetimePriceFor, priceAt } = await import('../src/lib/billing/ladder.ts')

const max = Number(process.argv[2] ?? 60)
const cfg = ladderConfig(process.env)
const usd = (c) => (c == null ? '-' : `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`)

console.log(`tiers ${cfg.tiersCents.map(usd).join(' -> ')}, spots per tier ${cfg.sizes.join(', ')}, peak ${usd(cfg.maxCents)}\n`)
console.log('sold  next buyer pays  left at price  then')
let revenue = 0
for (let sold = 0; sold <= max; sold++) {
  const p = lifetimePriceFor(sold, cfg)
  console.log(
    `${String(sold).padStart(4)}  ${usd(p.priceCents).padStart(15)}  ${String(p.leftAtThisPrice ?? '-').padStart(13)}  ${usd(p.nextPriceCents)}`,
  )
  if (sold < max) revenue += p.priceCents
}

// Invariants, so a bad env value fails loudly instead of quietly mispricing.
const errors = []
for (let sold = 0; sold <= 10_000; sold++) {
  const p = lifetimePriceFor(sold, cfg)
  if (p.priceCents !== priceAt(sold, cfg)) errors.push(`price mismatch at ${sold}`)
  if (p.priceCents > cfg.maxCents) errors.push(`over cap at ${sold}`)
  if (sold > 0 && p.priceCents < priceAt(sold - 1, cfg)) errors.push(`price fell at ${sold}`)
  if (p.nextPriceCents != null) {
    if (p.leftAtThisPrice < 1 || p.leftAtThisPrice > Math.max(...cfg.sizes)) errors.push(`bad leftAtThisPrice at ${sold}`)
    if (priceAt(sold + p.leftAtThisPrice - 1, cfg) !== p.priceCents) errors.push(`tier ends early at ${sold}`)
    if (priceAt(sold + p.leftAtThisPrice, cfg) !== p.nextPriceCents) errors.push(`next price wrong at ${sold}`)
  }
  if (p.priceCents < 100) errors.push(`price under $1 at ${sold}`)
}
const capAt = [...Array(10_001).keys()].find((s) => priceAt(s, cfg) === cfg.maxCents)
console.log(`\nfirst ${max} sales gross ${usd(revenue)}; cap after ${capAt} sold`)
const legacy = ladderConfig({ PRICE_TIER_BONUS: '0,0,138,0,0,0,0,0', PRICE_REFILL_CENTS: '9900', PRICE_REFILL_BATCH: '4' })
for (const config of [ladderConfig({}), legacy]) {
  for (const [sold, cents, left] of [[498,9900,14],[502,9900,10],[511,9900,1],[512,14900,30],[541,14900,1],[542,19700,30],[662,49700,null]]) {
    const p = lifetimePriceFor(sold, config)
    if (p.priceCents !== cents || p.leftAtThisPrice !== left) errors.push(`incorrect price or count after ${sold} sales`)
  }
}
if (errors.length) {
  console.error(`\nFAIL: ${errors.slice(0, 10).join('; ')}`)
  process.exit(1)
}
console.log('OK: ladder invariants hold for 0..10000 sales')
