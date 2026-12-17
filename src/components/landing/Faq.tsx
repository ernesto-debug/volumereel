import Link from 'next/link'
import { REACTIONS } from '@/lib/reactions'

const QA: [string, React.ReactNode][] = [
  [
    'What do I get?',
    `${REACTIONS.length} reaction clips today: a face reacting to a phone, 3 to 5 seconds each, 1080 x 1920, no sound. Every reaction added later is included, and so is the API for Claude.`,
  ],
  ['Are these real people?', 'No. Every face is AI-made, so there is no creator to pay or credit.'],
  [
    'What can I watch before I buy?',
    '100 reactions play free in the library, as small silent previews. The rest are locked until you have a license, and the full size files only download with one.',
  ],
  ['How do I use one?', 'Download it, drop it at the start of your edit, then cut to your app. Put your hook as text over the face.'],
  [
    'Does it work with Claude?',
    'Yes. Every license comes with API keys. Make a key on the API page, give it to Claude Code as an env var, and it can search every reaction and download the clean files. The docs have a prompt you can paste.',
  ],
  ['Why does the price go up?', 'Each price has a set number of spots. When they sell out the price moves up a step, all the way to $497. Refunds reopen spots.'],
  ['Is it really one payment?', 'Yes. One payment, no subscription.'],
  [
    'How do I log in?',
    <>
      After you pay you land in your library, already signed in. On a new device, go to{' '}
      <Link href="/signin" className="text-ink underline decoration-line-2 underline-offset-4">
        Sign in
      </Link>
      , type the email you paid with, and enter the 6-digit code we send you. There is no password.
    </>,
  ],
]

export function Faq({ flat = false }: { flat?: boolean }) {
  const rows = flat ? QA.filter(([q]) => q !== 'Why does the price go up?') : QA
  return (
    <div className="divide-y divide-line">
      {rows.map(([q, a]) => (
        <details key={q} className="group py-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[16px] font-medium">
            {q}
            <span className="text-ink-3 transition-transform group-open:rotate-45">+</span>
          </summary>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2">{a}</p>
        </details>
      ))}
    </div>
  )
}
