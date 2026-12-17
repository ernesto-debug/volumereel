'use client'

import { useEffect, useState } from 'react'
import type { Format } from '@/lib/queries'
import { remakePrompt as prompt, type MyApp } from '@/lib/remake'

/** "Remake it": the user's app in two fields, then a prompt for Claude. The agent replaces this next. */
export function RemakeBox({ f }: { f: Format }) {
  const [me, setMe] = useState<MyApp>({ name: '', what: '' })
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    try {
      const raw = localStorage.getItem('opreels:my-app')
      if (raw) setMe(JSON.parse(raw))
    } catch {}
  }, [])
  const edit = (p: Partial<MyApp>) => {
    const next = { ...me, ...p }
    setMe(next)
    try {
      localStorage.setItem('opreels:my-app', JSON.stringify(next))
    } catch {}
  }
  return (
    <div className="rounded-2xl bg-card p-4 ring-1 ring-line">
      <div className="text-[15px] font-semibold tracking-tight">Remake it for your app</div>
      <div className="mt-3 space-y-2">
        <input
          value={me.name}
          onChange={(e) => edit({ name: e.target.value })}
          placeholder="Your app's name"
          className="h-10 w-full rounded-xl bg-card px-3 text-[14px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40"
        />
        <input
          value={me.what}
          onChange={(e) => edit({ what: e.target.value })}
          placeholder="What it does, in one line"
          className="h-10 w-full rounded-xl bg-card px-3 text-[14px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40"
        />
      </div>
      <button
        onClick={() => {
          void navigator.clipboard.writeText(prompt(f, me))
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
        className="mt-3 h-10 w-full rounded-full bg-brand text-[14px] font-medium text-white hover:bg-brand/90"
      >
        {copied ? 'Copied. Paste it into Claude' : 'Copy the remake prompt'}
      </button>
      <p className="mt-2 text-center text-[12px] text-ink-3">The VolumeReel agent that makes the video for you is coming next.</p>
    </div>
  )
}
