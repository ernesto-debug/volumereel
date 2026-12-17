import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getApp, getFormats } from '@/lib/queries'
import { AppBadge } from '@/components/AppBadge'
import { FormatGrid } from '@/components/FormatGrid'

export async function generateMetadata({ params }: PageProps<'/apps/[slug]'>): Promise<Metadata> {
  const app = await getApp((await params).slug)
  if (!app) return {}
  return {
    title: `${app.name}: viral video formats`,
    description: `${app.formatCount} viral short videos that promoted ${app.name}${app.niche ? `, a ${app.niche} app` : ''}.`,
  }
}

export default function AppPage({ params }: PageProps<'/apps/[slug]'>) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-3xl bg-hover" />}>
      <AppView params={params} />
    </Suspense>
  )
}

async function AppView({ params }: { params: PageProps<'/apps/[slug]'>['params'] }) {
  const app = await getApp((await params).slug)
  if (!app) notFound()
  const { formats, total } = await getFormats({ app: app.id, sort: 'top', page: 0 })
  return (
    <>
      <Link href="/apps" className="text-[13px] text-ink-3 hover:text-ink">
        ← All apps
      </Link>
      <div className="mt-4 mb-8 grid grid-cols-1 gap-6 md:grid-cols-[360px_1fr] md:items-start">
        <AppBadge app={app} />
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">{app.name}</h1>
          <p className="mt-1 text-[14.5px] text-ink-2">
            {total.toLocaleString()} viral {total === 1 ? 'video' : 'videos'} that promoted this app, biggest first.
          </p>
        </div>
      </div>
      <FormatGrid key={app.id} initial={formats} total={total} query={`app=${app.id}`} />
    </>
  )
}
