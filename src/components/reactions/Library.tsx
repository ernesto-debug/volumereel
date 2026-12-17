import { getCurrentLicense } from '@/lib/billing/license'
import { currentPriceArm } from '@/lib/billing/price-test'
import { PERSONAS, type Reaction } from '@/lib/reactions'
import { ReactionBrowser } from '@/components/reactions/ReactionBrowser'
import Link from 'next/link'
import { BuyCta } from '@/components/landing/BuyCta'
import { WelcomeBanner } from './WelcomeBanner'
import { parseFilters } from '@/lib/looks'

type Query = Promise<Record<string, string | string[] | undefined>>

const PERSONA_OPTIONS = PERSONAS.map((p) => ({ slug: p.slug, name: p.name, count: p.clips.length, poster: `/personas/${p.slug}.jpg` }))  // public/personas/<slug>.jpg = the face, cropped square

/**
 * License banner + the grid. The license comes from a cookie, so this renders at request time (wrap in Suspense).
 * `searchParams` is the page's query, read here (inside the Suspense) so the page shell stays prerendered: the
 * filters in a shared link (?type=Shock&gender=woman&age=25-34) are on from the first render.
 */
export async function Library({ clips, active, searchParams }: { clips: Reaction[]; active?: string; searchParams?: Query }) {
  const [lic, query, arm] = await Promise.all([getCurrentLicense().catch(() => null), searchParams ?? Promise.resolve({} as Awaited<Query>), currentPriceArm().catch(() => null)])
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const initial = parseFilters((k) => first(query[k]))
  const clipsTotal = PERSONAS.reduce((n, p) => n + p.clips.length, 0)
  return (
    <>
      {lic && <WelcomeBanner email={lic.email} lifetime={lic.lifetime} priceVariant={arm?.variant ?? null} />}
      {lic ? (
        <div className="mt-6 flex items-center gap-2 text-[13.5px] text-ink-2">
          <span className="size-1.5 rounded-full bg-brand-ink" />
          Unlocked. Downloads are the clean 1080 x 1920 files.
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-line sm:mt-6 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold">Watch 100 free. Unlock all {clipsTotal.toLocaleString('en-US')} with one payment.</div>
            <p className="mt-0.5 text-[14px] text-ink-2">
              <span className="max-sm:hidden">Pay once, download every reaction in full size, and get every new one we add. </span>
              <Link href="/signin" className="whitespace-nowrap text-ink underline decoration-line-2 underline-offset-4">
                Already bought? Sign in
              </Link>
            </p>
          </div>
          <BuyCta size="md" className="max-sm:hidden" />
        </div>
      )}
      <ReactionBrowser key={active ?? 'all'} clips={clips} personas={PERSONA_OPTIONS} active={active} access={lic ? 'unlocked' : 'locked'} initial={initial} />
    </>
  )
}

/** What shows while the license is being read: the same dropdowns and grid, without the lock or download buttons. */
export function Grid({ clips, active }: { clips: Reaction[]; active?: string }) {
  return <ReactionBrowser key={active ?? 'all'} clips={clips} personas={PERSONA_OPTIONS} active={active} />
}
