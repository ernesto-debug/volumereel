import Link from 'next/link'
import { ClaudeLogo } from '@/components/AiLogos'
import { CopyField } from '@/components/CopyField'
import { type Example } from '@/lib/examples'
import { KEY_ENV } from '@/lib/prompts'
import { SITE } from '@/lib/site'
import { posterUrl, previewUrl } from '@/lib/reactions'
import { AutoVideo } from './AutoVideo'
import { CopyPrompt } from './CopyPrompt'
import { Step } from './Step'

/** One example post: the reaction, the hook to write on it, and the prompt that makes it with Claude. */
function ExampleCard({ ex }: { ex: Example }) {
  return (
    <div className="flex gap-4 rounded-[24px] bg-card p-3 ring-1 ring-line sm:gap-5 sm:p-3.5">
      <div className="relative aspect-[9/16] w-[104px] shrink-0 self-start overflow-hidden rounded-2xl bg-hover sm:w-[132px]">
        <AutoVideo src={previewUrl(ex.clip)} poster={posterUrl(ex.clip)} className="absolute inset-0 size-full object-cover" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-1 pr-1">
        <div className="text-[12.5px] text-ink-3">
          {ex.clip.persona} · {ex.clip.emotion}
        </div>
        <div className="mt-1 text-[16px] leading-snug font-semibold tracking-tight sm:text-[17px]">&ldquo;{ex.caption}&rdquo;</div>
        <p className="mt-3 flex-1 rounded-xl bg-hover p-3 font-mono text-[11.5px] leading-relaxed break-words whitespace-pre-line text-ink-2">{ex.prompt}</p>
        <div className="mt-3">
          <CopyPrompt text={ex.prompt} />
        </div>
      </div>
    </div>
  )
}

export function ExampleGrid({ examples }: { examples: Example[] }) {
  return (
    <div className="mt-14 grid grid-cols-1 gap-4 lg:grid-cols-2">
      {examples.map((ex) => (
        <ExampleCard key={ex.clip.id} ex={ex} />
      ))}
    </div>
  )
}

/** Key, prompt, post. */
export function ClaudeSteps() {
  return (
    <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-3">
      <Step n="01" title="Make an API key." text="One click on the API page, after you buy. Save it as an env var on your computer." />
      <Step n="02" title="Paste a prompt." text="Copy one from the examples into Claude Code and swap in your own screen recording." />
      <Step n="03" title="Post it." text="Claude downloads the clip, adds the caption and cuts to your app. You post the file." />
    </div>
  )
}

/** The API in one card. Everything said here is what /api/v1 does. */
export function ApiCard() {
  return (
    <div className="mt-4 grid grid-cols-1 gap-8 rounded-[28px] bg-card p-6 ring-1 ring-line sm:p-8 md:grid-cols-2 md:gap-10">
      <div>
        <div className="flex items-center gap-2.5 text-[17px] font-semibold tracking-tight">
          <ClaudeLogo className="size-5" />
          API key and docs included
        </div>
        <ul className="mt-5 space-y-2.5 text-[15px]">
          {[
            'Search every reaction by face and emotion',
            'Download the clean 1080 x 1920 file',
            'Up to 5 keys, revoke one any time',
            'Works with Claude Code, or any script',
          ].map((l) => (
            <li key={l} className="flex gap-2.5">
              <span className="text-brand">✓</span>
              {l}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/docs" className="btn-shine-light inline-flex h-10 items-center rounded-full px-5 text-[14px] font-medium">
            Read the docs
          </Link>
          <Link href="/api-keys" className="inline-flex h-10 items-center rounded-full px-4 text-[14px] text-ink-2 hover:text-ink">
            API keys
          </Link>
        </div>
      </div>
      <div className="min-w-0">
        <div className="mb-2 text-[13px] font-medium text-ink-2">List reactions</div>
        <CopyField value={`curl -H "Authorization: Bearer $${KEY_ENV}" "${SITE}/api/v1/reactions?emotion=shock"`} />
        <div className="mt-5 mb-2 text-[13px] font-medium text-ink-2">Download one</div>
        <CopyField value={`curl -H "Authorization: Bearer $${KEY_ENV}" -o clip.mp4 ${SITE}/api/v1/reactions/ID/download`} />
        <p className="mt-4 text-[13px] leading-relaxed text-ink-3">Only license holders can make a key. The key goes in a header, never in a link.</p>
      </div>
    </div>
  )
}
