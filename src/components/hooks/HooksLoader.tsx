import Link from 'next/link'
import { getCurrentLicense } from '@/lib/billing/license'
import { hookBank } from '@/lib/hooks'
import { HookBank } from './HookBank'

type Search = Promise<Record<string, string | string[] | undefined>>

/**
 * The bank for this visitor. The license comes from a cookie, so this renders at request time (wrap in Suspense).
 * A license holder gets every hook. Everyone else gets the free sample and the tags of the rest, never their text.
 *
 * Local preview: on `next dev` only, `?as=buyer` or `?as=free` picks the view without a license cookie, so the owner
 * can look at both. NODE_ENV is 'production' in every `next build`, so this branch does not exist on the site.
 */
export async function HooksLoader({ searchParams }: { searchParams: Search }) {
  const lic = await getCurrentLicense().catch(() => null)
  let licensed = Boolean(lic)
  let preview: 'buyer' | 'free' | null = null
  if (process.env.NODE_ENV === 'development') {
    const as = (await searchParams).as
    if (as === 'buyer' || as === 'free') {
      preview = as
      licensed = as === 'buyer'
    }
  }
  return (
    <>
      {process.env.NODE_ENV === 'development' && <DevPreview licensed={licensed} preview={preview} />}
      <HookBank data={hookBank(licensed)} licensed={licensed} />
    </>
  )
}

/** What shows without a license, and while the license is being read. */
export function HooksLocked() {
  return <HookBank data={hookBank(false)} licensed={false} />
}

/** Local only: which view this is, and a link to the other one. */
function DevPreview({ licensed, preview }: { licensed: boolean; preview: 'buyer' | 'free' | null }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-dashed border-line-2 px-3.5 py-2.5 text-[12.5px] text-ink-3">
      <span>
        Local preview{preview ? '' : ' (no switch set)'}: you are seeing the <span className="text-ink">{licensed ? 'buyer' : 'free'}</span> view.
      </span>
      <span className="flex gap-3">
        <Link href="/hooks?as=free" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
          Free view
        </Link>
        <Link href="/hooks?as=buyer" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
          Buyer view
        </Link>
      </span>
      <span className="ml-auto">Only on localhost. Not in a production build.</span>
    </div>
  )
}
