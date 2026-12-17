import { Suspense } from 'react'
import { PrivacyChoices } from '@/components/PrivacyChoices'
import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })

export const metadata: Metadata = {
  title: { default: 'VolumeReel: reactions you can steal', template: '%s · VolumeReel' },
  description:
    'AI UGC reaction clips for the first second of your app video. Watch them free, pay once to download the clean files.',
}

// The chrome lives in the route groups: (site) has the floating header, (dash) has the sidebar.
export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full">
        {children}
        <Suspense fallback={null}>
          <PrivacyChoices />
        </Suspense>
      </body>
    </html>
  )
}
