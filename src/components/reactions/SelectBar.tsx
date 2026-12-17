'use client'

import { useEffect, useRef, useState } from 'react'
import { ZIP_MAX_CLIPS, ZIP_ROUTE, zipBytes, zipName } from '@/lib/bulk'
import type { Reaction } from '@/lib/reactions'

/**
 * The bar at the bottom of the library in select mode: how many are picked, Download, Clear.
 * Download asks the zip route for the picked clips (the server checks the license again and builds the zip
 * from the private originals). More than one zip holds, and the bar asks for several, one after another,
 * and says which part it is on. A part that saved is taken out of the selection, so after an error
 * "Download" carries on with what is left.
 */

type Job = { state: 'busy'; line: string; pct: number } | { state: 'done'; line: string } | { state: 'error'; line: string }

class Stop extends Error {}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(t), reject(signal.reason)), { once: true })
  })

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function SelectBar({
  clips,
  onSaved,
  onClear,
  onClose,
}: {
  /** The picked clips, in library order. */
  clips: Reaction[]
  /** These ids are on the buyer's disk now. */
  onSaved: (ids: string[]) => void
  onClear: () => void
  onClose: () => void
}) {
  const [job, setJob] = useState<Job | null>(null)
  const abort = useRef<AbortController | null>(null)
  const busy = job?.state === 'busy'
  const n = clips.length

  // Esc leaves select mode. While a download runs it does nothing: Cancel is the way to stop one.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  // Leaving the page (or the persona) stops the download.
  useEffect(() => () => abort.current?.abort(), [])

  async function run() {
    if (busy || !n) return
    const ctl = new AbortController()
    abort.current = ctl
    let left = clips.slice()
    const total = left.length
    let size = ZIP_MAX_CLIPS
    let part = 0
    let fails = 0
    let waits = 0
    try {
      while (left.length) {
        const batch = left.slice(0, size)
        const of = part + Math.ceil(left.length / size)
        const label = of > 1 ? `Part ${part + 1} of ${of}` : `Zipping ${batch.length} ${batch.length === 1 ? 'clip' : 'clips'}`
        setJob({ state: 'busy', line: label, pct: 0 })

        const res = await fetch(ZIP_ROUTE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: batch.map((c) => c.id) }),
          signal: ctl.signal,
        })
        if (res.status === 429) {
          const wait = Number(res.headers.get('retry-after')) || 60
          const said = await res.json().then((d) => String(d?.error ?? ''), () => '')
          // The per-minute limit: wait it out. Anything longer (the daily limit) is for the buyer to read.
          if (wait > 90 || ++waits > 8) throw new Stop(said || 'Too many downloads at once. Wait a minute, then carry on.')
          for (let s = wait + 1; s > 0; s--) {
            setJob({ state: 'busy', line: `${label} starts in ${s} s`, pct: 0 })
            await sleep(1000, ctl.signal)
          }
          continue
        }
        if (res.status === 402) throw new Stop('Your license is not active in this browser. Sign in again at /signin.')
        if (!res.ok || !res.body) {
          const said = await res.json().then((d) => String(d?.error ?? ''), () => '')
          throw new Stop(said || 'The download did not start. Try again.')
        }

        // Read the zip as it arrives, to show how far it is. It is only saved once it is whole.
        const expected = zipBytes(batch)
        const chunks: BlobPart[] = []
        let got = 0
        let shown = 0
        try {
          const reader = res.body.getReader()
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            chunks.push(value)
            got += value.byteLength
            const pct = Math.min(99, Math.floor((got / expected) * 100))
            if (pct !== shown) {
              shown = pct
              setJob({ state: 'busy', line: `${label} · ${pct}%`, pct })
            }
          }
        } catch (err) {
          if (ctl.signal.aborted) throw err
          // The line dropped or the zip took too long: ask again for half as many.
          if (++fails > 3) throw new Stop('The download keeps stopping. Check your connection and try again.')
          size = Math.max(10, Math.ceil(batch.length / 2))
          continue
        }
        save(new Blob(chunks, { type: 'application/zip' }), of > 1 ? zipName(batch.length).replace('.zip', `-part-${part + 1}.zip`) : zipName(batch.length))
        onSaved(batch.map((c) => c.id))
        left = left.slice(batch.length)
        part++
        fails = 0
        if (left.length) await sleep(600, ctl.signal) // lets the browser start one download before the next
      }
      setJob({ state: 'done', line: part > 1 ? `Saved ${total} clips in ${part} zips.` : `Saved ${total} ${total === 1 ? 'clip' : 'clips'}.` })
    } catch (err) {
      if (ctl.signal.aborted) setJob(null)
      else setJob({ state: 'error', line: err instanceof Stop ? err.message : 'The download stopped. Try again.' })
    }
  }

  const quiet = 'flex h-9 shrink-0 items-center rounded-full bg-hover px-3.5 text-[13px] font-medium text-ink-2 ring-1 ring-line-2 hover:text-ink disabled:opacity-40 disabled:hover:text-ink-2'
  // A finished job's line stays only until something is picked again. An error stays until the next try.
  const said = job && (job.state !== 'done' || !n) ? job.line : null
  const line = said ?? (n ? (n > ZIP_MAX_CLIPS ? `${Math.ceil(n / ZIP_MAX_CLIPS)} zips, up to ${ZIP_MAX_CLIPS} clips each` : 'One zip, full size') : 'Pick clips. Shift-click for a range.')

  return (
    <div className="sticky bottom-3 z-40 mt-5 sm:bottom-5">
      <div role="region" aria-label="Selected reactions" className="relative mx-auto flex max-w-[640px] items-center gap-2.5 overflow-hidden rounded-2xl bg-card py-2.5 pr-2.5 pl-4 ring-1 ring-line-2">
        {busy && <span aria-hidden className="absolute top-0 left-0 h-px bg-brand-ink transition-[width] duration-300" style={{ width: `${job.pct}%` }} />}
        <div className="min-w-0 flex-1">
          <div className="num truncate text-[14px] font-semibold">{n.toLocaleString('en-US')} selected</div>
          <div aria-live="polite" className={`num truncate text-[12.5px] ${job?.state === 'error' ? 'text-ink' : 'text-ink-3'}`} title={line}>
            {line}
          </div>
        </div>
        {busy ? (
          <button type="button" onClick={() => abort.current?.abort()} className={quiet}>
            Cancel
          </button>
        ) : (
          <button type="button" onClick={() => (setJob(null), onClear())} disabled={!n} className={quiet}>
            Clear
          </button>
        )}
        <button type="button" onClick={run} disabled={busy || !n} className="btn-shine flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium disabled:pointer-events-none disabled:opacity-50">
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M8 2.5v7.5M4.75 7L8 10.25 11.25 7M3 13h10" />
          </svg>
          <span className="num">{busy ? 'Downloading' : n ? `Download ${n.toLocaleString('en-US')}` : 'Download'}</span>
        </button>
      </div>
    </div>
  )
}
