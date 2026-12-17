'use client'

import { useState } from 'react'

/** A read-only value with a copy button (connection links, commands). */
export function CopyField({ value, mono = true }: { value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-card p-1.5 pl-4 ring-1 ring-line-2">
      <span className={`min-w-0 flex-1 truncate text-[13.5px] ${mono ? 'font-mono' : ''}`}>{value}</span>
      <button
        onClick={() => {
          void navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
        className="h-9 shrink-0 rounded-xl bg-ink px-4 text-[13px] font-medium text-bg hover:bg-ink/85"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}
