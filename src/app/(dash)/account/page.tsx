import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getCurrentLicense } from '@/lib/billing/license'
import { BuyCta } from '@/components/landing/BuyCta'
import { CallCard } from '@/components/call/CallCard'
import { InvoicesCard } from '@/components/dash/InvoicesCard'
import { LicenseKeyReveal } from '@/components/dash/LicenseKeyReveal'
import { signOutAction } from '@/app/(site)/signin/actions'

export const metadata: Metadata = {
  title: 'Account',
  description: 'Your VolumeReel account: the email you paid with, your plan, your license key and your invoices.',
  robots: { index: false },
}

export default function AccountPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Account</h1>
      {/* The license comes from a cookie, so this part renders at request time. */}
      <Suspense fallback={<div className="mt-8 h-48 animate-pulse rounded-2xl bg-hover" />}>
        <Account />
      </Suspense>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="w-32 shrink-0 text-[13px] text-ink-3">{label}</div>
      <div className="min-w-0 flex-1 text-[14.5px]">{children}</div>
    </div>
  )
}

async function Account() {
  const lic = await getCurrentLicense().catch(() => null)
  if (!lic) {
    return (
      <div className="mt-8 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
        <div className="text-[15px] font-semibold">You are not signed in</div>
        <p className="mt-1 text-[14.5px] text-ink-2">Sign in with the email you paid with. We send a 6-digit code, there is no password.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link href="/signin?next=/account" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[14px] font-medium text-bg hover:bg-ink/85">
            Sign in
          </Link>
          <BuyCta size="md" />
        </div>
      </div>
    )
  }
  const plan = lic.lifetime ? 'Lifetime access' : lic.packs.length ? `Reaction packs: ${lic.packs.join(', ')}` : 'Active'
  return (
    <>
      <div className="mt-8 divide-y divide-line rounded-2xl bg-card ring-1 ring-line">
        <Row label="Email">
          <span className="break-all">{lic.email ?? 'No email on file'}</span>
          <div className="mt-0.5 text-[13px] text-ink-3">Sign in on any device with this email. We send a 6-digit code.</div>
        </Row>
        <Row label="Plan">
          <span className="inline-flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-brand-ink" />
            {plan}
          </span>
        </Row>
        <Row label="License key">
          <LicenseKeyReveal />
          <div className="mt-1 text-[13px] text-ink-3">
            A second way to sign in, at{' '}
            <Link href="/activate" className="underline decoration-line-2 underline-offset-4 hover:text-ink">
              /activate
            </Link>
            . Anyone who has it can use your license, so keep it private.
          </div>
        </Row>
      </div>
      {/* The live call: their seat, or the offer to add one. Renders nothing when the call is off or over. */}
      <CallCard lic={lic} />
      {/* Invoices: one per paid purchase, and "Get an invoice" with company details. Waits on Stripe, so it loads on its own. */}
      <Suspense fallback={<div className="mt-5 h-24 animate-pulse rounded-2xl bg-hover" />}>
        <InvoicesCard lic={lic} />
      </Suspense>
      <form action={signOutAction} className="mt-5">
        <button type="submit" className="inline-flex h-10 items-center rounded-full bg-card px-5 text-[14px] font-medium text-ink ring-1 ring-line-2 hover:bg-hover">
          Sign out
        </button>
      </form>
    </>
  )
}
