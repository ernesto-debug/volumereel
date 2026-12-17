import { Suspense } from 'react'
import { getCategories, getFormats, getNiches, getStats } from '@/lib/queries'
import { parseFormatQuery } from '@/lib/params'
import { FilterBar } from '@/components/FilterBar'
import { FormatGrid } from '@/components/FormatGrid'

export default function FormatsPage({ searchParams }: PageProps<'/formats'>) {
  return (
    <>
      <Suspense fallback={<div className="h-[68px]" />}>
        <Intro />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <Library searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function Intro() {
  const s = await getStats()
  return (
    <div className="mb-5">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">Viral formats</h1>
      <p className="mt-1 text-[14.5px] text-ink-2">
        {s.formats.toLocaleString()} videos that went viral promoting {s.apps.toLocaleString()} apps. Pick one, remake it for yours.
      </p>
    </div>
  )
}

async function Library({ searchParams }: { searchParams: PageProps<'/formats'>['searchParams'] }) {
  const { query, qs } = parseFormatQuery(await searchParams)
  const [{ formats, total }, niches, categories] = await Promise.all([getFormats({ ...query, page: 0 }), getNiches(), getCategories()])
  return (
    <>
      <FilterBar niches={niches} categories={categories} total={total} />
      <FormatGrid key={qs} initial={formats} total={total} query={qs} />
    </>
  )
}

function GridSkeleton() {
  return (
    <div className="mt-20 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i}>
          <div className="aspect-[9/16] animate-pulse rounded-2xl bg-hover" />
          <div className="mt-2.5 h-4 w-2/3 animate-pulse rounded bg-hover" />
        </div>
      ))}
    </div>
  )
}
