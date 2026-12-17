import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { listApiKeys, MAX_ACTIVE_KEYS } from '@/lib/apikeys'
import { getCurrentLicense } from '@/lib/billing/license'
import { KeyManager } from '@/components/dash/KeyManager'
import { BuyCta } from '@/components/landing/BuyCta'
import { Code } from '@/components/docs/Code'
import { CLAUDE_CODE_SETUP } from '@/lib/mcp/setup'

export const metadata: Metadata = {
  title: 'API',
  description: 'Make an API key so Claude Code (over MCP) or your own script can search the reactions and download the full-size files.',
}

export default function ApiKeysPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[32px]">API</h1>
      <p className="mt-1 text-[14.5px] text-ink-2">
        An API key lets Claude Code, or any script, search the reactions and download the full-size files.{' '}
        <Link href="/docs" className="text-ink underline decoration-line-2 underline-offset-4">
          Read the docs
        </Link>
      </p>
      {/* The license comes from a cookie, so this part renders at request time. */}
      <Suspense fallback={<div className="mt-8 h-40 animate-pulse rounded-2xl bg-hover" />}>
        <Keys />
      </Suspense>
    </div>
  )
}

const DOES = [
  'List every reaction, by face and by emotion',
  'Download the clean 1080 x 1920 file',
  'Connect Claude Code over MCP to search and save clips',
  'One prompt and Claude Code makes the whole video',
]

async function Keys() {
  const lic = await getCurrentLicense().catch(() => null)
  if (!lic) {
    return (
      <>
        <div className="mt-8 rounded-2xl bg-card p-5 ring-1 ring-line sm:p-6">
          <div className="text-[15px] font-semibold">API keys come with a license</div>
          <ul className="mt-4 space-y-2.5 text-[14.5px] text-ink-2">
            {DOES.map((l) => (
              <li key={l} className="flex gap-2.5">
                <span className="text-brand">✓</span>
                {l}
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <BuyCta size="md" />
          </div>
        </div>
        <p className="mt-4 text-[13px] text-ink-3">
          Already bought?{' '}
          <Link href="/signin" className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
            Sign in
          </Link>
        </p>
      </>
    )
  }
  const keys = await listApiKeys(lic.key)
  return (
    <>
      <KeyManager initial={keys} max={MAX_ACTIVE_KEYS} />
      <p className="mt-5 text-[13px] leading-relaxed text-ink-3">
        Keep keys in an env var, never in a link or a chat. A key stops working the moment you revoke it.
      </p>
      <h2 className="mt-10 text-[17px] font-semibold tracking-tight">Connect Claude Code (MCP)</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-ink-2">
        Put your key in the env var, then run this once. Claude Code can then search the reactions and save clips into your project.{' '}
        <Link href="/docs#mcp" className="text-ink underline decoration-line-2 underline-offset-4">
          Tools and other clients
        </Link>
      </p>
      <Code tabs={[{ label: 'Terminal', code: CLAUDE_CODE_SETUP }]} />
    </>
  )
}
