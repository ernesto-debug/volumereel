import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getApp, getFormat, getFormats } from '@/lib/queries'
import { AppBadge } from '@/components/AppBadge'
import { RemakeBox } from '@/components/RemakeBox'
import { FormatCard } from '@/components/FormatCard'
import { categoryLabel, compact, outlier, PLATFORM } from '@/lib/fmt'

export async function generateMetadata({ params }: PageProps<'/f/[id]'>): Promise<Metadata> {
  const f = await getFormat((await params).id)
  if (!f) return {}
  return {
    title: f.app ? `${f.app.name} viral format, ${compact(f.views)} views` : `Viral format, ${compact(f.views)} views`,
    description: f.hook.slice(0, 160),
    openGraph: f.coverUrl ? { images: [f.coverUrl] } : undefined,
  }
}

export default function FormatPage({ params }: PageProps<'/f/[id]'>) {
  return (
    <Suspense fallback={<div className="h-[70vh] animate-pulse rounded-3xl bg-hover" />}>
      <FormatView params={params} />
    </Suspense>
  )
}

async function FormatView({ params }: { params: PageProps<'/f/[id]'>['params'] }) {
  const f = await getFormat((await params).id)
  if (!f) notFound()
  const app = f.app ? await getApp(f.app.slug) : null
  const ox = outlier(f.outlier)
  const facts = [
    `${compact(f.views)} views`,
    `${compact(f.likes)} likes`,
    f.shares ? `${compact(f.shares)} shares` : null,
    ox ? `${ox} the creator's normal` : null,
  ].filter(Boolean)

  return (
    <>
      <Link href="/formats" className="text-[13px] text-ink-3 hover:text-ink">
        ← All formats
      </Link>
      <div className="mt-4 grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,380px)_1fr]">
        <div className="mx-auto w-full max-w-[380px] overflow-hidden rounded-3xl bg-black">
          {f.downloadUrl ? (
            <video src={f.downloadUrl} poster={f.coverUrl ?? undefined} controls playsInline loop className="aspect-[9/16] w-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            f.coverUrl && <img src={f.coverUrl} alt="" className="aspect-[9/16] w-full object-cover" />
          )}
        </div>
        <div className="min-w-0 space-y-5">
          <div>
            <div className="flex flex-wrap gap-1.5 text-[12px]">
              {f.category && <span className="rounded-full bg-hover px-2.5 py-1 text-ink-2">{categoryLabel(f.category)}</span>}
              {f.platform && <span className="rounded-full bg-hover px-2.5 py-1 text-ink-2">{PLATFORM[f.platform] ?? f.platform}</span>}
              {f.postedAt && <span className="rounded-full bg-hover px-2.5 py-1 text-ink-2">{f.postedAt}</span>}
            </div>
            <p className="mt-4 text-[17px] leading-relaxed">{f.hook || 'No caption'}</p>
            <p className="num mt-3 text-[13.5px] text-ink-2">{facts.join(' · ')}</p>
            <div className="mt-2 flex gap-4 text-[13px]">
              {f.creator && <span className="text-ink-3">@{f.creator.replace(/^@/, '')}</span>}
              {f.videoUrl && (
                <a href={f.videoUrl} target="_blank" rel="noreferrer" className="text-ink-3 hover:text-ink">
                  Open original ↗
                </a>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {app && <AppBadge app={app} />}
            <RemakeBox f={f} />
          </div>
        </div>
      </div>
      {app && (
        <Suspense fallback={null}>
          <MoreFromApp appId={app.id} appName={app.name} appSlug={app.slug} exclude={f.id} />
        </Suspense>
      )}
    </>
  )
}

async function MoreFromApp({ appId, appName, appSlug, exclude }: { appId: number; appName: string; appSlug: string; exclude: string }) {
  const { formats } = await getFormats({ app: appId, sort: 'top', page: 0 })
  const more = formats.filter((x) => x.id !== exclude).slice(0, 12)
  if (more.length === 0) return null
  return (
    <section className="mt-16">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-[19px] font-semibold tracking-tight">More formats for {appName}</h2>
        <Link href={`/apps/${appSlug}`} className="text-[13px] text-ink-3 hover:text-ink">
          See all →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {more.map((x) => (
          <FormatCard key={x.id} f={x} />
        ))}
      </div>
    </section>
  )
}
