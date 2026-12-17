'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { usePaywall } from '@/components/Paywall'
import { downloadUrl, isFree, posterUrl, previewUrl, type Reaction } from '@/lib/reactions'
import { ReactionTile } from '@/components/reactions/ReactionTile'
import { emojiFor } from '@/lib/emoji'
import { Dropdown, type DropdownOption } from '@/components/reactions/Dropdown'
import { SelectBar } from '@/components/reactions/SelectBar'
import { FlagButton, FlagPanel } from '@/components/reactions/FlagControl'
import { ActiveFilters, FiltersButton, FiltersPanel } from '@/components/reactions/LooksFilter'
import { anyPicked, FACETS, filtersQuery, fits, looksOf, type FacetKey, type Picked } from '@/lib/looks'

export { emojiFor } from '@/lib/emoji'
const PAGE = 40
// Previews carry no watermark (his call, Nov 30). The lock is the protection now: a locked clip's preview is not a
// public file, it comes from /api/reactions/[id]/preview and only with a license. Without one the grid gets
// public/blur/<id>.jpg for it and nothing else.

const emptyCounts = () => Object.fromEntries(FACETS.map((f) => [f.key, {}])) as Record<FacetKey, Record<string, number>>

/**
 * The toolbar over the grid: who (All or one persona, which is its own page), the reaction type, and on the All
 * page the look filters (gender, age, hair colour, skin tone, hairstyle). The type and the looks live in the URL
 * query (?type=Shock&gender=woman&age=25-34,35-44), so a filtered view can be shared. Filters only read metadata
 * (src/lib/looks.ts); what a visitor may open or download is decided exactly as before.
 */
export function ReactionBrowser({
  clips,
  personas,
  active,
  access,
  initial,
}: {
  clips: Reaction[]
  personas: { slug: string; name: string; count: number; poster: string }[]
  active?: string
  access?: 'locked' | 'unlocked'
  /** The filters in the URL when the page was asked for (read on the server). */
  initial?: { type?: string; looks: Picked }
}) {
  const router = useRouter()
  const [emotion, setEmotion] = useState(() => (initial?.type && clips.some((c) => c.emotion === initial.type) ? initial.type : 'all'))
  // On a persona page the looks are not used (one face), but they stay in the URL for the way back to All.
  const [looks, setLooks] = useState<Picked>(() => initial?.looks ?? {})
  const [panel, setPanel] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<Reaction | null>(null)
  // The clip whose "Report a problem" picker should be open when the viewer opens (the flag on a tile).
  const [flagFor, setFlagFor] = useState<string | null>(null)
  const openClip = (c: Reaction) => {
    setFlagFor(null)
    setOpen(c)
  }
  const flagClip = (c: Reaction) => {
    setFlagFor(c.id)
    setOpen(c)
  }
  const more = useRef<HTMLDivElement>(null)
  // Select mode (license holders only): a click picks a tile instead of opening it, and the bar at the bottom
  // downloads the picked clips as a zip. The picks survive a change of filter, so a set can be built
  // across filters. The server checks the license again on every zip.
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set())
  const anchor = useRef<string | null>(null)

  const lookFilters = !active
  const looksOn = lookFilters && anyPicked(looks)
  const tagged = useMemo(() => clips.map((c) => ({ c, l: looksOf(c) })), [clips])
  // Which values exist at all in this view: a value no clip has is not offered (45+ until someone that age is added).
  const present = useMemo(() => {
    const out = Object.fromEntries(FACETS.map((f) => [f.key, new Set<string>()])) as Record<FacetKey, Set<string>>
    for (const { l } of tagged) for (const f of FACETS) if (l?.[f.key]) out[f.key].add(l[f.key]!)
    return out
  }, [tagged])
  const byLooks = useMemo(() => (looksOn ? tagged.filter((t) => fits(t.l, looks)).map((t) => t.c) : clips), [looksOn, tagged, looks, clips])
  // The number on each value: the clips it would show with the reaction type and the other filters as they are.
  const lookCounts = useMemo(() => {
    const out = emptyCounts()
    if (!lookFilters) return out
    for (const { c, l } of tagged) {
      if (!l || (emotion !== 'all' && c.emotion !== emotion)) continue
      for (const f of FACETS) {
        const v = l[f.key]
        if (v && fits(l, looks, f.key)) out[f.key][v] = (out[f.key][v] ?? 0) + 1
      }
    }
    return out
  }, [lookFilters, tagged, emotion, looks])

  const counts = byLooks.reduce<Record<string, number>>((a, c) => ((a[c.emotion] = (a[c.emotion] ?? 0) + 1), a), {})
  const emotions = [...new Set(clips.map((c) => c.emotion))].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || a.localeCompare(b))
  // Without a license only the free clips are clear and can be opened; they come first, the rest follow blurred.
  const locked = access !== 'unlocked'
  const filtered = emotion === 'all' ? byLooks : byLooks.filter((c) => c.emotion === emotion)
  const shown = locked ? [...filtered.filter((c) => isFree(c.id)), ...filtered.filter((c) => !isFree(c.id))] : filtered
  const openable = locked ? shown.filter((c) => isFree(c.id)) : shown
  const visible = shown.slice(0, limit)
  const hasMore = shown.length > limit
  const activeCount = FACETS.reduce((n, f) => n + (looks[f.key]?.length ?? 0), 0)

  // Every change of filter rewrites the query in place (no new history entry, no server round trip).
  const apply = (nextEmotion: string, nextLooks: Picked) => {
    setEmotion(nextEmotion)
    setLooks(nextLooks)
    setLimit(PAGE) // a new filter starts from the top
    const q = filtersQuery(window.location.search, nextEmotion === 'all' ? undefined : nextEmotion, nextLooks)
    window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`)
  }
  const toggleLook = (key: FacetKey, value: string) => {
    const cur = looks[key] ?? []
    const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]
    apply(emotion, { ...looks, [key]: next.length ? next : undefined })
  }
  const clearAll = () => apply('all', {})

  // Draw the next page a little before the reader reaches the end of the grid.
  useEffect(() => {
    const el = more.current
    if (!el || !hasMore) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE)
      },
      { rootMargin: '900px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, limit, emotion, looks])

  const canSelect = access === 'unlocked'
  const toggle = (clip: Reaction, shift: boolean) => {
    const next = new Set(picked)
    const to = shown.findIndex((c) => c.id === clip.id)
    const from = shift && anchor.current ? shown.findIndex((c) => c.id === anchor.current) : -1
    if (from >= 0 && to >= 0) {
      // Shift-click: everything between the last click and this one.
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) next.add(shown[i].id)
    } else if (!next.delete(clip.id)) {
      next.add(clip.id)
    }
    anchor.current = clip.id
    setPicked(next)
  }
  const allPicked = shown.length > 0 && shown.every((c) => picked.has(c.id))
  const selectAll = () => {
    const next = new Set(picked)
    for (const c of shown) if (allPicked) next.delete(c.id); else next.add(c.id)
    setPicked(next)
  }
  const clear = useCallback(() => {
    anchor.current = null
    setPicked(new Set())
  }, [])
  const stopSelecting = useCallback(() => {
    setSelecting(false)
    clear()
  }, [clear])
  const saved = useCallback((ids: string[]) => setPicked((prev) => new Set([...prev].filter((id) => !ids.includes(id)))), [])
  const pill = 'flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium ring-1'

  // On the All page the persona list follows the look filters: only the faces that fit, with the clips that fit.
  const perPersona = looksOn ? byLooks.reduce<Record<string, number>>((a, c) => ((a[c.persona.toLowerCase()] = (a[c.persona.toLowerCase()] ?? 0) + 1), a), {}) : null
  const personaList = perPersona ? personas.filter((p) => perPersona[p.slug]).map((p) => ({ ...p, count: perPersona[p.slug] })) : personas
  const total = perPersona ? byLooks.length : personas.reduce((n, p) => n + p.count, 0)
  const personaOptions: DropdownOption[] = [
    { value: 'all', label: 'All personas', count: total, images: personaList.slice(0, 3).map((p) => p.poster) },
    ...personaList.map((p) => ({ value: p.slug, label: p.name, count: p.count, image: p.poster })),
  ]
  const emotionOptions: DropdownOption[] = [
    { value: 'all', label: 'All reactions', count: byLooks.length, emoji: '🎬' },
    ...emotions.map((e) => ({ value: e, label: e, count: counts[e] ?? 0, emoji: emojiFor(e) })),
  ]
  // Moving between All and a persona keeps the query (the type, and the looks for the way back).
  const goPersona = (v: string) => {
    const q = filtersQuery(window.location.search, emotion === 'all' ? undefined : emotion, looks)
    router.push(`${v === 'all' ? '/reactions' : `/reactions/${v}`}${q ? `?${q}` : ''}`)
  }

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <Dropdown label="Persona" options={personaOptions} value={active ?? 'all'} onChange={goPersona} />
        <Dropdown label="Reaction type" options={emotionOptions} value={emotion} onChange={(v) => apply(v, looks)} />
        {lookFilters && <FiltersButton open={panel} count={activeCount} onClick={() => setPanel((o) => !o)} />}
        {canSelect && (
          <button
            type="button"
            aria-pressed={selecting}
            onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            className={`${pill} ${selecting ? 'bg-brand-soft text-brand-ink ring-brand' : 'bg-card text-ink ring-line hover:ring-line-2'}`}
          >
            <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="8" cy="8" r="6" />
              <path d="M5.5 8.2l1.7 1.7 3.3-3.6" />
            </svg>
            {selecting ? 'Done' : 'Select'}
          </button>
        )}
        {canSelect && selecting && (
          <button type="button" onClick={selectAll} className={`${pill} num bg-card text-ink ring-line hover:ring-line-2`}>
            {allPicked ? 'Deselect all' : `Select all ${shown.length.toLocaleString('en-US')}`}
          </button>
        )}
        <span className="num ml-auto text-[13px] text-ink-3" aria-live="polite">
          {locked ? `${openable.length} free to watch · ${(shown.length - openable.length).toLocaleString('en-US')} unlock with a license` : `${shown.length.toLocaleString('en-US')} ${shown.length === 1 ? 'clip' : 'clips'}`}
        </span>
      </div>
      {lookFilters && panel && (
        <FiltersPanel
          picked={looks}
          counts={lookCounts}
          present={present}
          total={shown.length}
          canReset={looksOn || emotion !== 'all'}
          onToggle={toggleLook}
          onReset={clearAll}
          onDone={() => setPanel(false)}
        />
      )}
      {lookFilters && !panel && looksOn && (
        <ActiveFilters type={emotion === 'all' ? undefined : emotion} picked={looks} onClearType={() => apply('all', looks)} onToggle={toggleLook} onReset={clearAll} />
      )}
      {shown.length === 0 ? (
        <div className="mt-5 rounded-2xl px-6 py-12 text-center ring-1 ring-line">
          <div className="text-[15px] font-medium">No clips match these filters.</div>
          <button type="button" onClick={clearAll} className="mt-2 text-[13.5px] text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
            Clear all filters
          </button>
        </div>
      ) : (
        <div className={`mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 ${selecting ? 'select-none' : ''}`}>
          {visible.map((c) => (
            <ReactionTile
              key={c.id}
              clip={c}
              access={access}
              onOpen={openClip}
              onFlag={canSelect && !selecting ? flagClip : undefined}
              blurred={locked && !isFree(c.id)}
              onToggle={canSelect && selecting ? toggle : undefined}
              selected={picked.has(c.id)}
            />
          ))}
        </div>
      )}
      {hasMore && <div ref={more} aria-hidden className="h-px" />}
      {/* Sticks to the bottom of the screen while the grid scrolls, and sits under the last row at the end, so it never covers one. */}
      {canSelect && selecting && <SelectBar clips={clips.filter((c) => picked.has(c.id))} onSaved={saved} onClear={clear} onClose={stopSelecting} />}
      {open && !selecting && <Viewer clip={open} list={openable} licensed={!locked} flagFirst={flagFor} onChange={setOpen} />}
    </>
  )
}

/**
 * Click a tile to watch it bigger. It plays the small preview, never the full-size original.
 * Top right is Download: with a license it is the clean 1080 x 1920 file from the download route (which checks
 * the license again on the server); without one it opens the paywall. Only the free clips can be opened without a license.
 * With a license the bottom bar also has Flag ("Report a problem"); `flagFirst` opens that picker right away.
 */
function Viewer({
  clip,
  list,
  licensed,
  flagFirst,
  onChange,
}: {
  clip: Reaction
  list: Reaction[]
  licensed: boolean
  flagFirst?: string | null
  onChange: (c: Reaction | null) => void
}) {
  const buy = usePaywall()
  // The picker belongs to one clip: moving to the next clip closes it.
  const [flagging, setFlagging] = useState<string | null>(flagFirst ?? null)
  const flagOpen = licensed && flagging === clip.id
  const download = 'btn-shine flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium'
  const i = list.findIndex((c) => c.id === clip.id)
  const go = (d: number) => {
    const n = list[(i + d + list.length) % list.length]
    if (n) onChange(n)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (flagOpen) setFlagging(null)
        else onChange(null)
        return
      }
      if (flagOpen) return // typing a note: the arrows move the cursor, not the clip
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  })
  const arrow = 'flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-ink-2 ring-1 ring-line hover:text-ink'
  return (
    <div role="dialog" aria-modal="true" aria-label={`${clip.persona}, ${clip.emotion}`} className="fixed inset-0 z-[80] flex items-center justify-center gap-3 bg-black/80 p-4" onClick={() => onChange(null)}>
      <button type="button" aria-label="Previous" className={`${arrow} max-sm:hidden`} onClick={(e) => (e.stopPropagation(), go(-1))}>
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 3L5 8l5 5" /></svg>
      </button>
      <div className="relative flex max-h-full flex-col overflow-hidden rounded-3xl bg-card ring-1 ring-line" onClick={(e) => e.stopPropagation()}>
        {/* .btn-shine sets its own position, so the corner placement sits on a wrapper. */}
        <div className="absolute top-3 right-3 z-10 rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
          {licensed ? (
            <a href={downloadUrl(clip)} download className={download}>
              <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 2.5v7.5M4.75 7L8 10.25 11.25 7M3 13h10" /></svg>
              Download
            </a>
          ) : (
            <button type="button" onClick={buy} title="Downloads need a license." className={download}>
              <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
                <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
              </svg>
              Download
            </button>
          )}
        </div>
        <video
          key={clip.id}
          src={previewUrl(clip)}
          poster={posterUrl(clip)}
          autoPlay
          muted
          loop
          playsInline
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          onContextMenu={(e) => e.preventDefault()}
          className="aspect-[9/16] h-[min(78vh,720px)] w-auto bg-black object-cover"
        />
        {/* w-0 min-w-full: the bar takes the video's width and never sets it, so the clip is never cropped wider. */}
        {/* On a phone the persona is left out here (the "All of" pill names her) and the count never truncates. */}
        <div className="flex w-0 min-w-full items-center justify-between gap-2 px-4 py-3 sm:gap-4">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold">{clip.emotion}</div>
            <div className="flex min-w-0 text-[12.5px] text-ink-3">
              <span className="truncate max-sm:hidden">{clip.persona}&nbsp;·&nbsp;</span>
              <span className="num shrink-0 whitespace-nowrap">
                {i + 1} of {list.length}
              </span>
            </div>
          </div>
          <a href={`/reactions/${clip.persona.toLowerCase()}`} className="flex h-8 shrink-0 items-center gap-2 rounded-full bg-hover pr-3.5 pl-1 text-[12.5px] font-medium text-ink ring-1 ring-line-2 hover:ring-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/personas/${clip.persona.toLowerCase()}.jpg`} alt="" className="size-6 rounded-full object-cover" />
            All of {clip.persona}
          </a>
          <div className="flex shrink-0 items-center gap-2">
            {licensed && <FlagButton clipId={clip.id} open={flagOpen} onClick={() => setFlagging(flagOpen ? null : clip.id)} />}
            <button type="button" onClick={() => onChange(null)} className="h-8 rounded-full bg-hover px-3.5 text-[12.5px] font-medium text-ink-2 ring-1 ring-line-2 hover:text-ink">
              Close
            </button>
          </div>
        </div>
        {flagOpen && <FlagPanel key={clip.id} clip={clip} onClose={() => setFlagging(null)} />}
      </div>
      <button type="button" aria-label="Next" className={`${arrow} max-sm:hidden`} onClick={(e) => (e.stopPropagation(), go(1))}>
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3l5 5-5 5" /></svg>
      </button>
    </div>
  )
}
