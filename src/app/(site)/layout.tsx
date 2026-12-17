import Link from 'next/link'
import { Header } from '@/components/Header'
import { PaywallProvider } from '@/components/Paywall'
import { MobileBuyBar } from '@/components/MobileBuyBar'
import { SaleBar } from '@/components/SaleBar'
import { pagePricing } from '@/lib/billing/price-test'
import { planLines } from '@/lib/plan'
import { REACTIONS } from '@/lib/reactions'

/** Marketing and checkout pages: the floating header pill on top. The paywall overlay is mounted once here; every buy button opens it. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  // In the price test the paywall accepts any of the test's prices and shows no ladder copy (src/lib/billing/price-test.ts).
  const pricing = pagePricing()
  return (
    <PaywallProvider lines={planLines(REACTIONS.length)} tiersCents={pricing.tiersCents} every={pricing.every} flat={pricing.flat}>
      <SaleBar reactionCount={REACTIONS.length} />
      <Header />
      <main className="mx-auto max-w-[1400px] px-4 pt-[calc(92px+var(--sale-h))] pb-24 sm:px-6">
        {children}
        <footer className="mx-auto mt-24 flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-line px-4 py-8 text-[12.5px] text-ink-3 sm:px-6">
          <span>VolumeReel</span>
          <span className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/reactions" className="hover:text-ink">
              Reactions
            </Link>
            <Link href="/examples" className="hover:text-ink">
              Examples
            </Link>
            <Link href="/discover" className="hover:text-ink">
              Discover
            </Link>
            <Link href="/docs" className="hover:text-ink">
              API docs
            </Link>
            <Link href="/#pricing" className="hover:text-ink">
              Pricing
            </Link>
            <Link href="/signin" className="hover:text-ink">
              Sign in
            </Link>
            <Link href="/privacy" className="text-ink-2 hover:text-ink">Privacy policy</Link>
          </span>
        </footer>
      </main>
      <MobileBuyBar />
    </PaywallProvider>
  )
}
