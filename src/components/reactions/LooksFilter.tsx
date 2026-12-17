'use client'

import { chipLabel, FACETS, type FacetKey, type Picked } from '@/lib/looks'

// The look filters (gender, age, hair colour, skin tone, hairstyle): a Filters pill in the toolbar, a panel that
// opens under it, and a row of the active filters while the panel is closed. Chips are buttons with aria-pressed;
// the number on each is how many clips that value would show with everything else as it is.

const chip = 'flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] ring-1 outline-none focus-visible:ring-brand'

/** The toolbar pill that opens and closes the panel. */
export function FiltersButton({ open, count, onClick }: { open: boolean; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="look-filters"
      onClick={onClick}
      className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium ring-1 outline-none focus-visible:ring-brand ${
        count ? 'bg-brand-soft text-brand-ink ring-brand' : `bg-card text-ink hover:ring-line-2 ${open ? 'ring-line-2' : 'ring-line'}`
      }`}
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
        <path d="M2.5 4.5h11M4.5 8h7M6.5 11.5h3" />
      </svg>
      Filters
      {count > 0 && <span className="num">· {count}</span>}
    </button>
  )
}

/** Every filter with its values. Values no clip in this view has are left out. */
export function FiltersPanel({
  picked,
  counts,
  present,
  total,
  canReset,
  onToggle,
  onReset,
  onDone,
}: {
  picked: Picked
  counts: Record<FacetKey, Record<string, number>>
  present: Record<FacetKey, Set<string>>
  total: number
  canReset: boolean
  onToggle: (key: FacetKey, value: string) => void
  onReset: () => void
  onDone: () => void
}) {
  return (
    <div id="look-filters" className="mt-3 rounded-2xl bg-card p-4 ring-1 ring-line sm:p-5">
      <div className="grid gap-4 sm:gap-3">
        {FACETS.map((f) => {
          const values = f.values.filter((v) => present[f.key].has(v.value))
          if (!values.length) return null
          return (
            <div key={f.key} role="group" aria-labelledby={`look-${f.key}`} className="grid gap-2 sm:grid-cols-[112px_1fr] sm:items-center sm:gap-3">
              <div id={`look-${f.key}`} className="text-[12.5px] font-medium text-ink-3">
                {f.label}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {values.map((v) => {
                  const on = !!picked[f.key]?.includes(v.value)
                  const n = counts[f.key][v.value] ?? 0
                  return (
                    <button
                      key={v.value}
                      type="button"
                      aria-pressed={on}
                      disabled={!on && n === 0}
                      onClick={() => onToggle(f.key, v.value)}
                      className={`${chip} ${
                        on
                          ? 'bg-brand-soft text-brand-ink ring-brand'
                          : 'bg-bg text-ink-2 ring-line-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-ink-2'
                      }`}
                    >
                      {v.label}
                      <span className={`num text-[12px] ${on ? 'text-brand-ink/80' : 'text-ink-3'}`}>{n.toLocaleString('en-US')}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3.5">
        <button
          type="button"
          onClick={onReset}
          disabled={!canReset}
          className="h-9 rounded-full px-1 text-[13px] text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink disabled:cursor-default disabled:no-underline disabled:opacity-40 disabled:hover:text-ink-2"
        >
          Clear all
        </button>
        <button type="button" onClick={onDone} className="num h-9 rounded-full bg-hover px-4 text-[13px] font-medium text-ink ring-1 ring-line-2 hover:ring-ink-3">
          Show {total.toLocaleString('en-US')} {total === 1 ? 'clip' : 'clips'}
        </button>
      </div>
    </div>
  )
}

/** While the panel is closed: each active filter as a chip that removes it, and Clear all. */
export function ActiveFilters({
  type,
  picked,
  onClearType,
  onToggle,
  onReset,
}: {
  type?: string
  picked: Picked
  onClearType: () => void
  onToggle: (key: FacetKey, value: string) => void
  onReset: () => void
}) {
  const items: { id: string; label: string; remove: () => void }[] = []
  if (type) items.push({ id: 'type', label: type, remove: onClearType })
  for (const f of FACETS) {
    for (const v of f.values) {
      if (picked[f.key]?.includes(v.value)) {
        items.push({ id: `${f.key}:${v.value}`, label: chipLabel(f.key, v), remove: () => onToggle(f.key, v.value) })
      }
    }
  }
  if (!items.length) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      {items.map((it) => (
        <button key={it.id} type="button" onClick={it.remove} aria-label={`Remove ${it.label}`} className={`${chip} bg-brand-soft pr-2 text-brand-ink ring-brand/60 hover:ring-brand`}>
          {it.label}
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
            <path d="M5 5l6 6M11 5l-6 6" />
          </svg>
        </button>
      ))}
      <button type="button" onClick={onReset} className="h-8 px-2 text-[13px] text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
        Clear all
      </button>
    </div>
  )
}
