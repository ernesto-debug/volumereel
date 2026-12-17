'use client'

import { useState } from 'react'
import { revealLicenseKeyAction } from '@/app/(site)/signin/actions'

/** The license key stays out of the page until the buyer asks for it. */
export function LicenseKeyReveal() {
  const [key, setKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)

  async function show() {
    setBusy(true)
    setFailed(false)
    try {
      const r = await revealLicenseKeyAction()
      if (r.key) setKey(r.key)
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!key) return
    try {
      await navigator.clipboard.writeText(key)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* the key is on screen and can be selected by hand */
    }
  }

  const BTN = 'rounded-full bg-hover px-3.5 py-1.5 text-[13px] font-medium text-ink ring-1 ring-line-2 hover:bg-white/8 disabled:opacity-60'

  if (!key) {
    return (
      <span className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-[14.5px] tracking-wider text-ink-3">VR-••••-••••-••••</span>
        <button type="button" onClick={show} disabled={busy} className={BTN}>
          {busy ? 'Loading…' : 'Show'}
        </button>
        {failed && <span className="text-[13px] text-red-500">Could not load it. Try again in a minute.</span>}
      </span>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-3">
      <code className="font-mono text-[14.5px] tracking-wider break-all select-all">{key}</code>
      <button type="button" onClick={copy} className={BTN}>
        {copied ? 'Copied' : 'Copy'}
      </button>
      <button type="button" onClick={() => setKey(null)} className={BTN}>
        Hide
      </button>
    </span>
  )
}
