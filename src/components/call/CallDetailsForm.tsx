'use client'

import { useId, useState } from 'react'

export interface Details {
  name: string | null
  appName: string | null
  appUrl: string | null
  question: string | null
}

const INPUT = 'mt-1.5 block w-full min-w-0 rounded-2xl bg-bg px-4 text-[16px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40'
const LABEL = 'block text-[13px] font-medium text-ink-2'
const QUIET = 'rounded-full bg-hover px-3.5 py-1.5 text-[13px] font-medium text-ink ring-1 ring-line-2 hover:bg-white/8'

const empty = (d: Details) => !d.name && !d.appName && !d.appUrl && !d.question

/**
 * "Help Ernesto prepare": the buyer's name, their app and one question. All optional.
 * It posts to /api/call/details, which reads who they are from the signed license cookie.
 * `startOpen` shows the form at once (the page after paying); otherwise saved details are shown with an Edit button.
 * Everything typed here is rendered as text by React, never as HTML.
 */
export function CallDetailsForm({ initial, startOpen = false }: { initial: Details; startOpen?: boolean }) {
  const id = useId()
  const [saved, setSaved] = useState<Details>(initial)
  const [editing, setEditing] = useState(startOpen)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (k: string) => String(f.get(k) ?? '')
    setBusy(true)
    setErr(null)
    setDone(false)
    try {
      const r = await fetch('/api/call/details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name: text('name'), appName: text('appName'), appUrl: text('appUrl'), question: text('question') }),
      })
      const d = (await r.json().catch(() => ({}))) as { ok?: unknown; details?: Details; error?: unknown }
      if (r.ok && d.ok === true && d.details) {
        setSaved(d.details)
        setDone(true)
        setEditing(false)
      } else setErr(typeof d.error === 'string' && d.error ? d.error : 'Could not save. Try again.')
    } catch {
      setErr('Could not reach the server. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <div>
        {empty(saved) ? (
          <p className="text-[14.5px] text-ink-2">Nothing added yet. Tell Ernesto about your app and your question, so he can prepare.</p>
        ) : (
          <dl className="space-y-3 text-[14.5px]">
            {saved.name && (
              <div>
                <dt className="text-[13px] text-ink-3">Name</dt>
                <dd className="break-words">{saved.name}</dd>
              </div>
            )}
            {(saved.appName || saved.appUrl) && (
              <div>
                <dt className="text-[13px] text-ink-3">App</dt>
                <dd className="break-words">
                  {saved.appName}
                  {saved.appUrl && <span className={`break-all text-ink-2 ${saved.appName ? 'block' : ''}`}>{saved.appUrl}</span>}
                </dd>
              </div>
            )}
            {saved.question && (
              <div>
                <dt className="text-[13px] text-ink-3">Your question</dt>
                <dd className="break-words whitespace-pre-line">{saved.question}</dd>
              </div>
            )}
          </dl>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setEditing(true)} className={`cursor-pointer ${QUIET}`}>
            {empty(saved) ? 'Add your details' : 'Edit'}
          </button>
          {done && (
            <span role="status" className="text-[13px] text-brand-ink">
              Saved. Ernesto will see it before the call.
            </span>
          )}
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-name`} className={LABEL}>
            Your name
          </label>
          <input id={`${id}-name`} name="name" autoComplete="name" maxLength={80} defaultValue={saved.name ?? ''} className={`${INPUT} h-12`} />
        </div>
        <div>
          <label htmlFor={`${id}-app`} className={LABEL}>
            Your app
          </label>
          <input id={`${id}-app`} name="appName" maxLength={80} placeholder="App name" defaultValue={saved.appName ?? ''} className={`${INPUT} h-12`} />
        </div>
        <div>
          <label htmlFor={`${id}-url`} className={LABEL}>
            Link to it
          </label>
          <input id={`${id}-url`} name="appUrl" inputMode="url" autoCapitalize="none" spellCheck={false} maxLength={200} placeholder="https://" defaultValue={saved.appUrl ?? ''} className={`${INPUT} h-12`} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${id}-q`} className={LABEL}>
            The one question you most want answered
          </label>
          <textarea id={`${id}-q`} name="question" rows={4} maxLength={600} defaultValue={saved.question ?? ''} className={`${INPUT} resize-y py-3 leading-relaxed`} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="h-10 cursor-pointer rounded-full bg-ink px-5 text-[14px] font-medium text-bg hover:bg-ink/85 disabled:cursor-wait disabled:opacity-60">
          {busy ? 'Saving…' : 'Save'}
        </button>
        {!startOpen || !empty(saved) ? (
          <button type="button" onClick={() => { setEditing(false); setErr(null) }} className={`cursor-pointer ${QUIET}`}>
            Cancel
          </button>
        ) : null}
        <span className="text-[13px] text-ink-3">All optional. Only Ernesto reads it.</span>
      </div>
      <p role="alert" aria-live="polite" className="mt-2 min-h-[20px] text-[13px] text-red-500">
        {err}
      </p>
    </form>
  )
}
