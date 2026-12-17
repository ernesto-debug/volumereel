import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCurrentLicense } from '@/lib/billing/license'
import { emailConfigured } from '@/lib/email'
import { safeReturnPath } from '@/lib/return-path'
import { SignInForm } from './SignInForm'

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to VolumeReel with the email you paid with. We send a 6-digit code, there is no password.',
  robots: { index: false },
}

// What /welcome sends people here with. Anything else in ?paid= is ignored.
const NOTICES: Record<string, string> = {
  yes: 'Your payment went through. Sign in with the email you paid with to open your library.',
  pending: 'Your payment is still processing. When it clears, sign in with the email you paid with.',
  error: 'We could not confirm your payment just now. If you were charged, sign in with the email you paid with.',
  none: 'That link does not match a finished payment.',
  // A live call payment finished in a browser that did not start it (the emailed link opened on one device, paid on another).
  call: 'Your payment went through and your seat on the live call is confirmed. The date, the time and the join link are on their way to the email you paid with. To see them here too, sign in with that email.',
}

export default function SignInPage({ searchParams }: PageProps<'/signin'>) {
  return (
    <div className="mx-auto max-w-xl pt-10 sm:pt-16">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Sign in</h1>
      {/* The license cookie and the query string only exist at request time. */}
      <Suspense fallback={<div aria-busy className="mt-8 h-32 animate-pulse rounded-3xl bg-hover" />}>
        <SignIn searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function SignIn({ searchParams }: { searchParams: PageProps<'/signin'>['searchParams'] }) {
  const params = await searchParams
  const paid = params.paid
  // Where to go after signing in: only one of this site's own allowed pages (src/lib/return-path.ts), else the library.
  const next = safeReturnPath(params.next)
  const lic = await getCurrentLicense().catch(() => null)
  if (lic) redirect(next ?? '/reactions')
  const notice = typeof paid === 'string' && Object.hasOwn(NOTICES, paid) ? NOTICES[paid] : null
  const ready = emailConfigured()

  return (
    <>
      {notice && <p className="mt-4 rounded-2xl bg-card px-4 py-3 text-[14px] text-ink ring-1 ring-line-2">{notice}</p>}
      {/* Arriving from the live call email. Sign-in never says whether an email has bought, so the page says up front who the offer is for. */}
      {next === '/call' && !notice && (
        <p className="mt-4 rounded-2xl bg-card px-4 py-3 text-[14px] leading-relaxed text-ink ring-1 ring-line-2">
          The live call is for people who already bought VolumeReel. Sign in with the email you paid with to add it.{' '}
          <Link href="/#pricing" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
            Not a buyer yet? See pricing
          </Link>
        </p>
      )}
      {ready ? (
        <>
          <p className="mt-2 text-[14.5px] text-ink-2">Type the email you used at checkout. We send it a 6-digit code. There is no password.</p>
          <SignInForm next={next} />
          <p className="mt-4 text-[13px] text-ink-3">
            <Link href="/activate" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
              Use a license key instead
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 text-[14.5px] text-ink-2">
            Email sign-in is being set up. For now, sign in with the license key on your receipt email. It starts with VR-.
          </p>
          <Link href="/activate" className="mt-6 inline-flex h-12 items-center rounded-full bg-ink px-6 text-[14.5px] font-medium text-bg hover:bg-ink/85">
            Use a license key
          </Link>
        </>
      )}
      <p className="mt-8 text-[13px] text-ink-3">
        Not a buyer yet?{' '}
        <Link href="/#pricing" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
          Get lifetime access
        </Link>
      </p>
    </>
  )
}
