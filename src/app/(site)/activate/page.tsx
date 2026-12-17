import type { Metadata } from 'next'
import Link from 'next/link'
import { ActivateForm } from './ActivateForm'

export const metadata: Metadata = {
  title: 'Activate your license',
  description: 'Paste the license key from your VolumeReel receipt to unlock it on this device.',
  robots: { index: false },
}

export default function ActivatePage() {
  return (
    <div className="mx-auto max-w-xl pt-10 sm:pt-16">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Activate VolumeReel</h1>
      <p className="mt-2 text-[14.5px] text-ink-2">
        Paste the license key from your receipt email to unlock VolumeReel on this device.
      </p>
      <ActivateForm />
      <p className="mt-6 text-[13px] text-ink-3">
        No key yet?{' '}
        <Link href="/#pricing" className="text-ink-2 underline underline-offset-2 hover:text-ink">
          Get lifetime access
        </Link>
        . Lost it?{' '}
        <Link href="/signin" className="text-ink-2 underline underline-offset-2 hover:text-ink">
          Sign in with your email
        </Link>{' '}
        instead.
      </p>
    </div>
  )
}
