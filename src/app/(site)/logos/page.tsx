import type { Metadata } from 'next'
import { LOGO_OPTIONS, PREMIUM_STACKS } from '@/components/LogoOptions'

export const metadata: Metadata = { title: 'Logo options', robots: { index: false, follow: false } }

/** Private review page: every logo candidate as an app icon, on dark, in the nav pill and at favicon size. */
export default function LogosPage() {
  return (
    <div className="mx-auto max-w-5xl pt-8">
      <h1 className="text-[34px] font-semibold tracking-tight">Reel stack, made premium</h1>
      <p className="mt-1 text-[15px] text-ink-2">Four takes on C. Tell me C1, C2, C3 or C4.</p>
      <Grid items={PREMIUM_STACKS} />
      <h2 className="mt-20 text-[22px] font-semibold tracking-tight">First round</h2>
      <Grid items={LOGO_OPTIONS} />
    </div>
  )
}

function Grid({ items }: { items: typeof LOGO_OPTIONS }) {
  return (
    <div>
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {items.map(({ id, name, idea, Mark }) => (
          <div key={id} className="rounded-[28px] bg-card p-5 ring-1 ring-line">
            <div className="flex items-baseline gap-2">
              <span className="num grid size-7 place-items-center rounded-full bg-ink text-[13px] font-semibold text-bg">{id}</span>
              <span className="text-[17px] font-semibold">{name}</span>
            </div>
            <p className="mt-1 text-[13.5px] text-ink-2">{idea}</p>
            <div className="mt-5 flex items-center gap-4">
              <div className="grid size-28 place-items-center rounded-[28px] bg-[#f4f4f1] ring-1 ring-line">
                <Mark className="size-16" />
              </div>
              <div className="grid size-28 place-items-center rounded-[28px] bg-black">
                <Mark className="size-16" ink="#ffffff" />
              </div>
              <div className="grid size-28 place-items-center rounded-[28px] bg-brand">
                <Mark className="size-16" ink="#ffffff" accent="#0E0F0C" />
              </div>
            </div>
            <div className="mt-5 flex items-center gap-4">
              <div className="glass flex h-12 flex-1 items-center gap-2 rounded-full px-4">
                <Mark className="size-[22px]" />
                <span className="text-[16px] font-semibold tracking-tight">VolumeReel</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-[#e8e8e4] px-2.5 py-1.5">
                <Mark className="size-4" />
                <span className="text-[12px] text-ink-2">tab</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
