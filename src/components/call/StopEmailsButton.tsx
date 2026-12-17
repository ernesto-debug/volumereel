'use client'

import { useState } from 'react'

/** The one button on /call/stop. It sends the token from the link back to the server, which does the rest. */
export function StopEmailsButton({ token }: { token: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [err, setErr] = useState<string | null>(null)

  async function stop() {
    setState('busy')
    setErr(null)
    try {
      const r = await fetch('/api/call/stop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ t: token }) })
      const d = (await r.json().catch(() => ({}))) as { ok?: unknown; error?: unknown }
      if (r.ok && d.ok === true) return setState('done')
      setErr(typeof d.error === 'string' && d.error ? d.error : 'Could not save that. Try again.')
    } catch {
      setErr('Could not reach the server. Check your connection.')
    }
    setState('idle')
  }

  if (state === 'done') {
    return (
      <p role="status" className="mt-6 rounded-2xl bg-card px-4 py-3 text-[14.5px] text-ink ring-1 ring-line-2">
        Done. You will not get emails like this again.
      </p>
    )
  }
  return (
    <div className="mt-6">
      <button type="button" onClick={stop} disabled={state === 'busy'} className="h-11 cursor-pointer rounded-full bg-ink px-5 text-[14.5px] font-medium text-bg hover:bg-ink/85 disabled:cursor-wait disabled:opacity-60">
        {state === 'busy' ? 'Saving…' : 'Stop these emails'}
      </button>
      <p role="alert" aria-live="polite" className="mt-2.5 min-h-[20px] text-[13px] text-red-500">
        {err}
      </p>
    </div>
  )
}
