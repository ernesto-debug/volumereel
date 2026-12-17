'use client'

import { useEffect, useRef, useState } from 'react'
import type { Reaction } from '@/lib/reactions'
import { FLAG_NOTE_MAX, FLAG_REASONS, type FlagReason } from '@/lib/flag-reasons'
import { removeFlag, saveFlag, useMyFlags } from '@/lib/use-flags'

// "Report a problem" on a clip, for license holders only: the caller draws these only when the browser has a license,
// and the route checks it again (POST/DELETE /api/reactions/[id]/flag). One flag per buyer per clip: sending again
// changes it, and it can be taken back.

export function FlagIcon({ filled, className = 'size-3.5' }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 14V2.5" />
      <path d="M4 3h7.5L9.9 5.75 11.5 8.5H4" fill={filled ? 'currentColor' : 'none'} />
    </svg>
  )
}

/**
 * The round flag in the viewer's bottom bar, filled once this buyer flagged the clip. Icon only: the bar must stay
 * narrower than the video, or the card grows and crops the clip.
 */
export function FlagButton({ clipId, open, onClick }: { clipId: string; open: boolean; onClick: () => void }) {
  const flagged = useMyFlags().has(clipId)
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={flagged ? 'You flagged this clip. Change or remove the flag' : 'Report a problem with this clip'}
      title={flagged ? 'You flagged this clip' : 'Report a problem'}
      className={`flex size-8 shrink-0 items-center justify-center rounded-full bg-hover ring-1 ${
        flagged || open ? 'text-brand-ink ring-brand/60' : 'text-ink-2 ring-line-2 hover:text-ink'
      }`}
    >
      <FlagIcon filled={flagged} />
    </button>
  )
}

/** The small flag next to Download on a tile. Opens the viewer with the picker already open. */
export function TileFlagButton({ clip, onFlag }: { clip: Reaction; onFlag: (clip: Reaction) => void }) {
  const flagged = useMyFlags().has(clip.id)
  return (
    <button
      type="button"
      onClick={() => onFlag(clip)}
      aria-label={flagged ? `You flagged ${clip.persona}, ${clip.emotion}. Change or remove the flag` : `Report a problem with ${clip.persona}, ${clip.emotion}`}
      title={flagged ? 'You flagged this clip' : 'Report a problem'}
      className={`flex size-8 shrink-0 items-center justify-center rounded-full bg-hover ring-1 ring-line-2 ${flagged ? 'text-brand-ink' : 'text-ink-3 hover:text-ink'}`}
    >
      <FlagIcon filled={flagged} />
    </button>
  )
}

/** The picker: a reason, an optional note, Send. Sits over the bottom of the viewer card. */
export function FlagPanel({ clip, onClose }: { clip: Reaction; onClose: () => void }) {
  const mine = useMyFlags().get(clip.id)
  // What the buyer picked or typed here. Until they touch anything, the panel shows their saved flag (if any).
  const [draft, setDraft] = useState<{ reason: FlagReason | null; note: string } | null>(null)
  const reason = draft ? draft.reason : (mine?.reason ?? null)
  const note = draft ? draft.note : (mine?.note ?? '')
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<'saved' | 'removed' | null>(null)

  // The confirmation shows for a moment, then the panel closes by itself.
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (!done) return
    const t = window.setTimeout(() => close.current(), 2200)
    return () => window.clearTimeout(t)
  }, [done])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (!reason || busy) return
    setBusy('save')
    setError(null)
    const r = await saveFlag(clip.id, reason, note)
    setBusy(null)
    if (r.ok) setDone('saved')
    else setError(r.message)
  }

  async function remove() {
    if (busy) return
    setBusy('remove')
    setError(null)
    const r = await removeFlag(clip.id)
    setBusy(null)
    if (r.ok) setDone('removed')
    else setError(r.message)
  }

  return (
    <div
      role="dialog"
      aria-label="Report a problem with this clip"
      className="absolute inset-x-0 bottom-0 z-20 rounded-t-2xl bg-card p-4 ring-1 ring-line"
      onClick={(e) => e.stopPropagation()}
    >
      {done ? (
        <div role="status" className="flex items-center gap-3 py-1">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
            <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 8.4l2.6 2.6L12 5.4" />
            </svg>
          </span>
          <div className="min-w-0">
            <div className="text-[14.5px] font-semibold">{done === 'saved' ? "Thanks, we'll look at it." : 'Flag removed.'}</div>
            <div className="text-[12.5px] text-ink-3">{done === 'saved' ? 'You can change or remove it any time.' : 'You can flag it again any time.'}</div>
          </div>
        </div>
      ) : (
        <form onSubmit={send}>
          <div className="flex items-center justify-between gap-3">
            <div className="text-[14.5px] font-semibold">What is wrong with this clip?</div>
            <button type="button" onClick={onClose} aria-label="Close" className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-hover hover:text-ink">
              <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
          <div role="radiogroup" aria-label="Reason" className="mt-3 flex flex-wrap gap-1.5">
            {FLAG_REASONS.map((r) => {
              const on = reason === r.key
              return (
                <button
                  key={r.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setDraft({ reason: r.key, note })}
                  className={`h-8 rounded-full px-3 text-[12.5px] font-medium ring-1 ${on ? 'bg-brand-soft text-brand-ink ring-brand' : 'bg-hover text-ink-2 ring-line-2 hover:text-ink'}`}
                >
                  {r.label}
                </button>
              )
            })}
          </div>
          <textarea
            value={note}
            onChange={(e) => setDraft({ reason, note: e.target.value })}
            maxLength={FLAG_NOTE_MAX}
            rows={2}
            placeholder="Add a note (optional)"
            aria-label="Note"
            className="mt-3 block w-full resize-none rounded-xl bg-bg px-3 py-2 text-[13.5px] leading-snug ring-1 ring-line-2 outline-none placeholder:text-ink-3 focus:ring-ink/40"
          />
          <div className="mt-1 flex items-start justify-between gap-3">
            <p role="alert" aria-live="polite" className="min-h-[16px] text-[12.5px] text-red-400">
              {error}
            </p>
            <span className="num shrink-0 text-[11.5px] text-ink-3">
              {note.length}/{FLAG_NOTE_MAX}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button type="submit" disabled={!reason || !!busy} className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-bg hover:bg-ink/85 disabled:opacity-40">
              {busy === 'save' ? 'Sending…' : mine ? 'Save' : 'Send'}
            </button>
            {mine && (
              <button type="button" onClick={remove} disabled={!!busy} className="h-9 rounded-full px-3 text-[13px] font-medium text-ink-2 hover:text-ink disabled:opacity-40">
                {busy === 'remove' ? 'Removing…' : 'Remove flag'}
              </button>
            )}
            <button type="button" onClick={onClose} className="ml-auto h-9 rounded-full px-3 text-[13px] font-medium text-ink-3 hover:text-ink">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
