import Link from 'next/link'
import type { Metadata } from 'next'
import { BuyCta } from '@/components/landing/BuyCta'
import { ApiCard, ClaudeSteps, ExampleGrid } from '@/components/landing/Examples'
import { EXAMPLES } from '@/lib/examples'
import { REACTIONS } from '@/lib/reactions'

export const metadata: Metadata = {
  title: 'Examples',
  description: 'Reaction posts you can copy: a VolumeReel reaction, a hook to write on it, and a prompt that makes the post with Claude.',
}

export default function ExamplesPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <div className="pt-10 text-center sm:pt-16">
        <h1 className="text-[38px] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-[60px]">
          Reactions you can copy.
          <br />
          <span className="text-ink-3">The prompt is included.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">
          {EXAMPLES.length} posts to start from. Each one is a reaction from the library, a hook to write on it, and a prompt that makes the post with Claude.
        </p>
      </div>

      <ExampleGrid examples={EXAMPLES} />
      <p className="mt-5 text-center text-[13.5px] text-ink-3">
        These are {EXAMPLES.length} of the {REACTIONS.length} reactions.{' '}
        <Link href="/reactions" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
          Watch them all
        </Link>
      </p>

      <h2 className="pt-28 text-center text-[32px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[44px]">
        Make it with Claude.
        <br />
        <span className="text-ink-3">API key and docs included.</span>
      </h2>
      <ClaudeSteps />
      <ApiCard />

      <div className="flex justify-center pt-16">
        <BuyCta />
      </div>
    </div>
  )
}
