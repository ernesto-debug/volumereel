'use client'

import { useState } from 'react'

/** Copies a prompt to the clipboard. */
export function CopyPrompt({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => {
        void navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium ring-1 transition-colors ${
        copied ? 'bg-brand-soft text-brand-ink ring-brand/40' : 'bg-card text-ink ring-line-2 hover:bg-hover'
      }`}
    >
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {copied ? <path d="M3.5 8.5l3 3 6-7" /> : <path d="M5.5 5.5v-2a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1h-2M3.5 5.5h6a1 1 0 011 1v6a1 1 0 01-1 1h-6a1 1 0 01-1-1v-6a1 1 0 011-1z" />}
      </svg>
      {copied ? 'Copied' : 'Copy prompt'}
    </button>
  )
}
