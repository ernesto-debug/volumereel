'use client'

import { useState } from 'react'

export interface CodeTab {
  label: string
  code: string
}

/** A code block with a copy button. With more than one tab it shows the same call in each language. */
export function Code({ tabs, wrap }: { tabs: CodeTab[]; wrap?: boolean }) {
  const [i, setI] = useState(0)
  const [copied, setCopied] = useState(false)
  const tab = tabs[i] ?? tabs[0]
  return (
    <div className="mt-3 overflow-hidden rounded-2xl bg-card ring-1 ring-line">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
        {tabs.map((t, n) => (
          <button
            key={t.label}
            type="button"
            onClick={() => setI(n)}
            aria-pressed={n === i}
            className={`h-7 rounded-lg px-2.5 text-[12.5px] ${n === i ? 'bg-hover font-medium text-ink' : 'text-ink-3 hover:text-ink-2'}`}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(tab.code)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
          className={`ml-auto h-7 rounded-lg px-2.5 text-[12.5px] font-medium ${copied ? 'text-brand-ink' : 'text-ink-2 hover:text-ink'}`}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className={`p-4 font-mono text-[12.5px] leading-relaxed text-ink-2 ${wrap ? 'break-words whitespace-pre-wrap' : 'overflow-x-auto'}`}>
        <code>{tab.code}</code>
      </pre>
    </div>
  )
}
