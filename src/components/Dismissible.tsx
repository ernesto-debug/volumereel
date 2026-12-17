'use client'

import { useState, useSyncExternalStore } from 'react'

// A box the visitor can close. The choice is remembered in this browser only (localStorage), which is a
// convenience: if storage is blocked the box simply shows again next time.
const read = (key: string) => {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}

export function Dismissible({ storageKey, label = 'Close', className = '', children }: { storageKey: string; label?: string; className?: string; children: React.ReactNode }) {
  const stored = useSyncExternalStore(subscribe, () => read(storageKey), () => false)
  const [closed, setClosed] = useState(false)
  if (stored || closed) return null
  return (
    <div className={`relative ${className}`}>
      {children}
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          setClosed(true)
          try {
            localStorage.setItem(storageKey, '1')
          } catch {}
        }}
        className="absolute top-2.5 right-2.5 flex size-6 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-white/8 hover:text-ink"
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  )
}
