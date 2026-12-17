'use client'

import { useState } from 'react'
import type { ApiKeyRow } from '@/lib/apikeys'

interface ApiError {
  error?: { message?: string }
}

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'Never')

/** The license holder's API keys: make one (shown once), see them, revoke them. Talks to /api/keys. */
export function KeyManager({ initial, max }: { initial: ApiKeyRow[]; max: number }) {
  const [keys, setKeys] = useState(initial)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fresh, setFresh] = useState<{ id: string; secret: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)
  const full = keys.length >= max

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (busy || full) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
      const data = (await res.json().catch(() => ({}))) as ApiError & { key?: ApiKeyRow; secret?: string }
      if (!res.ok || !data.key || !data.secret) throw new Error(data.error?.message ?? 'Could not make a key. Try again.')
      setKeys((k) => [data.key!, ...k])
      setFresh({ id: data.key.id, secret: data.secret })
      setCopied(false)
      setName('')
    } catch (err) {
      setError(err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'Could not reach the server.')
    } finally {
      setBusy(false)
    }
  }

  async function revoke(id: string) {
    setError(null)
    try {
      const res = await fetch(`/api/keys/${id}`, { method: 'DELETE' })
      const data = (await res.json().catch(() => ({}))) as ApiError
      if (!res.ok && res.status !== 404) throw new Error(data.error?.message ?? 'Could not revoke the key. Try again.')
      setKeys((k) => k.filter((x) => x.id !== id))
      if (fresh?.id === id) setFresh(null)
    } catch (err) {
      setError(err instanceof Error && err.message !== 'Failed to fetch' ? err.message : 'Could not reach the server.')
    } finally {
      setConfirm(null)
    }
  }

  return (
    <div className="mt-8">
      <form onSubmit={create} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="Name, for example Claude Code"
          aria-label="Key name"
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-full bg-card px-5 text-[14.5px] ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40"
        />
        <button type="submit" disabled={busy || full} className="btn-shine h-11 shrink-0 rounded-full px-5 text-[14px] font-medium disabled:opacity-50">
          {busy ? 'Making it…' : 'Create API key'}
        </button>
      </form>
      <p className="mt-2 text-[12.5px] text-ink-3">
        {keys.length} of {max} keys used.{full ? ' Revoke one to make another.' : ''}
      </p>
      <p role="alert" aria-live="polite" className="mt-1 min-h-[18px] text-[13px] text-red-500">
        {error}
      </p>

      {fresh && (
        <div className="mt-2 rounded-2xl bg-brand-soft p-4 ring-1 ring-brand/40 sm:p-5">
          <div className="text-[14.5px] font-semibold">Copy your key now</div>
          <p className="mt-0.5 text-[13px] text-ink-2">This is the only time it is shown. We only keep a hash of it.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 rounded-xl bg-bg px-3.5 py-2.5 font-mono text-[12.5px] break-all select-all">{fresh.secret}</code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(fresh.secret)
                setCopied(true)
              }}
              className="h-10 shrink-0 rounded-full bg-ink px-5 text-[13.5px] font-medium text-bg hover:bg-ink/85"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <button type="button" onClick={() => setFresh(null)} className="mt-3 text-[12.5px] text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
            I saved it
          </button>
        </div>
      )}

      <div className="mt-6 overflow-hidden rounded-2xl ring-1 ring-line">
        {keys.length === 0 ? (
          <p className="px-4 py-6 text-center text-[13.5px] text-ink-3">No keys yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-medium">{k.name}</div>
                  <div className="mt-0.5 font-mono text-[12px] text-ink-3">{k.prefix}…</div>
                </div>
                <div className="text-[12.5px] leading-relaxed text-ink-3">
                  <div>Created {day(k.createdAt)}</div>
                  <div>Last used {k.lastUsedAt ? day(k.lastUsedAt) : 'never'}</div>
                </div>
                {confirm === k.id ? (
                  <span className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => revoke(k.id)} className="h-8 rounded-full bg-red-500/15 px-3.5 text-[12.5px] font-medium text-red-400 ring-1 ring-red-500/30 hover:bg-red-500/25">
                      Revoke now
                    </button>
                    <button type="button" onClick={() => setConfirm(null)} className="h-8 rounded-full px-3 text-[12.5px] text-ink-2 hover:text-ink">
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirm(k.id)} className="h-8 shrink-0 rounded-full bg-hover px-3.5 text-[12.5px] font-medium text-ink-2 ring-1 ring-line-2 hover:text-ink">
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
