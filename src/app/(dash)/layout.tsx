import Link from 'next/link'
import { Sidebar } from '@/components/dash/Sidebar'
import { PaywallProvider } from '@/components/Paywall'
import { MobileBuyBar } from '@/components/MobileBuyBar'
import { SaleBar } from '@/components/SaleBar'
import { pagePricing } from '@/lib/billing/price-test'
import { planLines } from '@/lib/plan'
import { REACTIONS } from '@/lib/reactions'

/** The dashboard: a glass sidebar on the left, the page on the right. The paywall overlay is mounted once here; every unlock button opens it. */
export default function DashLayout({ children }: { children: React.ReactNode }) {
  // In the price test the paywall accepts any of the test's prices and shows no ladder copy (src/lib/billing/price-test.ts).
  const pricing = pagePricing()
  return (
    <PaywallProvider lines={planLines(REACTIONS.length)} tiersCents={pricing.tiersCents} every={pricing.every} flat={pricing.flat}>
      <SaleBar reactionCount={REACTIONS.length} />
      <Sidebar />
      <main className="px-4 pt-[calc(88px+var(--sale-h))] pb-24 sm:px-6 md:pt-[calc(28px+var(--sale-h))] md:pr-7 md:pl-[280px]">
        <div className="mx-auto max-w-[1440px]">{children}
          <footer className="mt-12 border-t border-line pt-5 text-sm text-ink-2"><Link href="/privacy" className="hover:text-ink">Privacy policy</Link></footer>
        </div>
      </main>
      <MobileBuyBar />
    </PaywallProvider>
  )
}
