import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { PERSONAS, findPersona } from '@/lib/reactions'
import { Grid, Library } from '@/components/reactions/Library'

type Props = { params: Promise<{ persona: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export function generateStaticParams() {
  return PERSONAS.map((p) => ({ persona: p.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = findPersona((await params).persona)
  return p
    ? { title: `${p.name}: ${p.clips.length} reactions`, description: `Every reaction clip with ${p.name}. Watch free, download the clean files with a license.` }
    : { title: 'Reactions' }
}

/** One persona: every reaction made with that face. */
export default async function PersonaPage({ params, searchParams }: Props) {
  const p = findPersona((await params).persona)
  if (!p) notFound()
  const emotions = [...new Set(p.clips.map((c) => c.emotion))]
  return (
    <div>
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">{p.name}</h1>
      <p className="mt-1 max-w-2xl text-[14.5px] text-ink-2">
        {p.clips.length} {p.clips.length === 1 ? 'reaction' : 'reactions'}: {emotions.join(', ')}. Same face in every clip, so one account can post them all.
      </p>
      <Suspense fallback={<Grid clips={p.clips} active={p.slug} />}>
        <Library clips={p.clips} active={p.slug} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
