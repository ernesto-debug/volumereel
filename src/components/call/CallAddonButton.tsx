'use client'

import { useState } from 'react'

/**
 * "Add the live call": asks the server for a Stripe checkout page for the call add-on.
 * The server decides the price, who the buyer is (the signed license cookie) and whether a seat is left.
 */
export function CallAddonButton({ label, compact = false }: { label: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function go() {
    setBusy(true)
    setErr(null)
    try {
      const r = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ kind: 'call_addon' }) })
      const d = (await r.json().catch(() => ({}))) as { url?: unknown; error?: unknown }
      if (r.ok && typeof d.url === 'string' && d.url) {
        window.location.href = d.url
        return
      }
      setErr(typeof d.error === 'string' && d.error ? d.error : 'Could not start checkout. Try again.')
    } catch {
      setErr('Could not reach checkout. Check your connection.')
    }
    setBusy(false)
  }

  return (
    <div>
      <button type="button" onClick={go} disabled={busy} aria-busy={busy} className={`btn-shine inline-flex cursor-pointer items-center justify-center rounded-full font-medium disabled:cursor-wait disabled:opacity-60 ${compact ? 'h-9 w-full px-3 text-[13px]' : 'h-11 px-5 text-[14.5px]'}`}>
        {busy ? 'Opening checkout…' : label}
      </button>
      {err && (
        <p role="alert" className="mt-2.5 text-[13px] text-red-500">
          {err}
        </p>
      )}
    </div>
  )
}
