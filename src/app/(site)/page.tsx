import Link from 'next/link'
import { BuyCta } from '@/components/landing/BuyCta'
import { LadderOnly, PriceLadder, PriceLine, PriceNote, PriceTag, SpotsBadge, WhenSale } from '@/components/landing/LivePrice'
import { Faq } from '@/components/landing/Faq'
import { ladderConfig } from '@/lib/billing/ladder'
import { pagePricing } from '@/lib/billing/price-test'
import { ReactionSlider } from '@/components/landing/ReactionSlider'
import homeSlider from '@/lib/home-slider.json'
import { CountUp } from '@/components/landing/CountUp'
import { PrayerLock } from '@/components/landing/PrayerLock'
import { MyApp } from '@/components/landing/MyApp'
import { CaseStudies } from '@/components/landing/CaseStudies'
import { AppStack, RealResults, PingoIcon } from '@/components/landing/Proof'
import { VsViral } from '@/components/landing/VsViral'
import { ApiCard, ClaudeSteps, ExampleGrid } from '@/components/landing/Examples'
import { Step } from '@/components/landing/Step'
import { EXAMPLES } from '@/lib/examples'
import { EMOTIONS, isFree, PERSONAS, REACTIONS } from '@/lib/reactions'
import { planLines } from '@/lib/plan'
import { PricingPlans } from '@/components/landing/PricingPlans'

const COUNT = REACTIONS.length
// The five reactions with the most clips, e.g. "Shock, laugh, confused".
const TOP_EMOTIONS = EMOTIONS.map((e) => [e, REACTIONS.filter((r) => r.emotion === e).length] as const)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5)
  .map(([e], i) => (i ? e.toLowerCase() : e))
// The slider shows two clips per persona (it draws every clip twice, so the whole library would be too heavy).
// The slider shows the best clips, with no reaction repeated. Clips copied from the reaction pack are numbered 600 to 899,
// the number names the original reaction (the same number on two personas = the same reaction) and lower = stronger.
// Only FREE clips can be here: the homepage is public, and a locked clip has no public preview file.
// So: go round the personas twice, each time giving her the strongest pack reaction nobody in the slider has yet,
// of a reaction type she does not already show. A persona with no pack clips left falls back to her own first clips.
const packNo = (id: string) => Number(id.match(/-(\d+)$/)?.[1] ?? 0)
const isPack = (id: string) => packNo(id) >= 600 && packNo(id) < 900
// Reactions he took off the homepage on Nov 30 (still in the library): 600 shock, 606 laugh, 607 laugh, 611 surprise, 621 confused.
const OFF_HOME = [600, 606, 607, 611, 621]
// Single clips he took off the homepage and the examples (Dec 1): Mina tired.
const OFF_HOME_IDS = ['mina-tired-625']
function pickSlider() {
  const used = new Set<number>(OFF_HOME)
  const personas = PERSONAS.map((p) => p.clips.filter((c) => isFree(c.id) && !OFF_HOME_IDS.includes(c.id))).filter((clips) => clips.length > 0)
  const rows: (typeof REACTIONS)[] = personas.map(() => [])
  for (let round = 0; round < 2; round++) {
    personas.forEach((clips, i) => {
      const pack = clips.filter((c) => isPack(c.id)).sort((x, y) => packNo(x.id) - packNo(y.id))
      const free = (c: (typeof REACTIONS)[number]) => !used.has(packNo(c.id)) && !rows[i].includes(c)
      const pick =
        pack.find((c) => free(c) && !rows[i].some((o) => o.emotion === c.emotion)) ??
        pack.find(free) ??
        clips.find((c) => !isPack(c.id) && !rows[i].includes(c))
      if (!pick) return
      if (isPack(pick.id)) used.add(packNo(pick.id))
      rows[i].push(pick)
    })
  }
  return [0, 1].flatMap((r) => rows.map((row) => row[r]).filter(Boolean))
}
// The owner's ordered picks (src/lib/home-slider.json) win when there are any. Only free clips can be drawn here.
const HAND = (homeSlider as string[]).map((id) => REACTIONS.find((c) => c.id === id)).filter((c): c is (typeof REACTIONS)[number] => !!c && isFree(c.id))
const SLIDER = HAND.length ? HAND : pickSlider()
/** One flat price: no ladder, no spot counts, no "the price goes up" copy anywhere on the page. The price test is always flat. */
const FLAT = pagePricing().flat

export default function Landing() {
  return (
    // Phone (local test, Dec 12): the reaction slider moves to the very top with CSS order; wider screens keep the normal order.
    <div className="relative -mx-4 -mt-6 flex flex-col sm:-mx-6 sm:block">
      <section className="px-4 pt-10 pb-14 text-center sm:px-6 sm:pt-28">
        <h1 className="mx-auto max-w-[1200px] text-[40px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-[52px] lg:text-[60px] xl:text-[72px]">
          <CountUp to={COUNT} /> UGC reactions you can steal
          <br />
          <span className="text-ink-3">to scale your app to $10K a month+</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-[18px] leading-relaxed text-ink-2">
          <PingoIcon />
          Pingo AI is a multimillion-dollar-a-year app, and it got there by spamming reaction UGC. You can do the same with our library of <CountUp to={COUNT} /> UGC reactions, for a one-time payment. Hundreds of new reactions are added every week.
        </p>
        <div className="mt-5 flex justify-center">
          <AppStack />
        </div>
        {/* Phone: three equal full-width buttons in one column. Wider screens: the two buttons side by side, the case studies one under both. */}
        <div className="mt-9 flex justify-center">
          <div className="flex w-full max-w-[360px] flex-col gap-3 sm:inline-flex sm:w-auto sm:max-w-none">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-center">
              <BuyCta className="w-full justify-center sm:w-auto" />
              <Link href="/reactions" className="btn-shine-light inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-[15px] font-medium sm:w-auto">
                Watch all {COUNT.toLocaleString('en-US')}
              </Link>
            </div>
            <a href="#case-studies" className="btn-shine-light inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full px-6 text-[15px] font-medium">
              View case studies
              <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </a>
          </div>
        </div>
        <SpotsBadge />
        <p className="mt-3 text-[13.5px] text-ink-3">One payment, every reaction.</p>
        {!FLAT && <PriceLine />}
      </section>

      <section className="order-first pt-4 sm:order-none sm:pt-0">
        <ReactionSlider clips={SLIDER} />
      </section>

      <section className="pt-36">
        <h2 id="case-studies" className="scroll-mt-28 px-4 text-center text-[38px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-[60px]">
          I did it myself first.
          <br />
          <span className="text-ink-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/examples/prayerlock/icon.jpg" alt="" className="mr-3 inline-block size-[0.95em] rounded-[0.22em] align-[-0.12em]" />
            Prayer Lock, a $150K a month app.
          </span>
        </h2>
        <PrayerLock />
      </section>

      <section className="pt-36">
        <MyApp />
      </section>

      <section className="pt-36">
        <CaseStudies />
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-36 sm:px-6">
        <Heading title="These reactions already went viral." gray="Now they are yours to use." />
        <p className="mx-auto mt-5 max-w-xl px-4 text-center text-[16px] leading-relaxed text-ink-2">
          Every clip in the library is an AI remake of a reaction from a real post that got views. Left is the viral post. Right is the clip you get.
        </p>
        <VsViral />
      </section>

      <section id="apps" className="scroll-mt-24 pt-36">
        <Heading title="Apps are printing views with reactions." gray="And making millions with these formats." />
        <RealResults />
      </section>

      <section id="pricing" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-36 sm:px-6">
        <Heading title="Pay once." gray="Unlock every reaction." />
        {!FLAT && (
          <>
            <PriceLadder />
            {/* Hidden for a visitor on the regional price (one flat price, no ladder). */}
            <LadderOnly>
              <p className="mx-auto mt-5 max-w-xl px-4 text-center text-[14.5px] leading-relaxed text-ink-2">
                <WhenSale
                  off={<>Each price has a set number of spots. The price moves up as paid spots fill. Refunds reopen spots. It tops out at ${Math.round(ladderConfig().maxCents / 100)}.</>}
                  on={<>Each price has a set number of spots. When they are gone the price moves up. It tops out at ${Math.round(ladderConfig().maxCents / 100)}. Right now the open price is discounted 50%, until the timer at the top runs out.</>}
                />
              </p>
            </LadderOnly>
          </>
        )}
        <Pricing />
      </section>

      <section className="px-4 pt-36 pb-10 text-center sm:px-6">
        <h2 className="mx-auto max-w-2xl text-[40px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[60px]">
          Your hook
          <br />
          <span className="text-ink-3">is already filmed.</span>
        </h2>
        <div className="mt-9 flex justify-center">
          <BuyCta />
        </div>
      </section>


    </div>
  )
}

function Heading({ title, gray }: { title: string; gray: string }) {
  return (
    <h2 className="px-4 text-center text-[38px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-[60px]">
      {title}
      <br />
      <span className="text-ink-3">{gray}</span>
    </h2>
  )
}

function Compare({ title, lines, paid }: { title: string; lines: string[]; paid?: boolean }) {
  return (
    <div className={`rounded-[28px] p-6 sm:p-7 ${paid ? 'bg-card ring-1 ring-line-2' : 'bg-hover'}`}>
      <div className="text-[17px] font-semibold">{title}</div>
      <ul className="mt-5 space-y-2.5 text-[15px]">
        {lines.map((l) => (
          <li key={l} className={`flex gap-2.5 ${paid ? '' : 'text-ink-2'}`}>
            <span className={paid ? 'text-brand' : 'text-ink-3'}>{paid ? '✓' : '·'}</span>
            {l}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Pricing() {
  return <PricingPlans lines={planLines(COUNT)} />
}
