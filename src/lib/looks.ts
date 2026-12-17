import tags from './persona-tags.json'

// The look filters on /reactions: gender, age, hair colour, skin tone and hairstyle.
// They run on metadata only. The tags are per persona (src/lib/persona-tags.json), with an optional override per
// clip, and the browser only ever gets the id, persona and emotion of a clip, as before. No file is involved, so
// the lock on previews, posters and downloads is exactly what it was.

export type FacetKey = 'gender' | 'age' | 'hair' | 'skin' | 'style'
export type Looks = Partial<Record<FacetKey, string | null>>
/** Values picked per filter. Inside one filter any value matches, across filters all must match. */
export type Picked = Partial<Record<FacetKey, string[]>>

export interface Facet {
  key: FacetKey
  label: string
  values: { value: string; label: string; chip?: string }[]
}

/** The filters in the order they show, each with its values in order. The key is also the URL parameter. */
export const FACETS: Facet[] = [
  { key: 'gender', label: 'Gender', values: [{ value: 'woman', label: 'Women' }, { value: 'man', label: 'Men' }] },
  // Every persona is an adult: the bands start at 18 and nothing under it exists.
  {
    key: 'age',
    label: 'Age',
    values: [
      { value: '18-24', label: '18-24' },
      { value: '25-34', label: '25-34' },
      { value: '35-44', label: '35-44' },
      { value: '45-plus', label: '45+' },
    ],
  },
  {
    key: 'hair',
    label: 'Hair color',
    values: [
      { value: 'black', label: 'Black' },
      { value: 'brown', label: 'Brown' },
      { value: 'blonde', label: 'Blonde' },
      { value: 'red', label: 'Red' },
      { value: 'grey', label: 'Grey' },
    ],
  },
  {
    key: 'skin',
    label: 'Skin tone',
    values: [
      { value: 'light', label: 'Light' },
      { value: 'medium', label: 'Medium' },
      { value: 'tan', label: 'Tan' },
      { value: 'deep', label: 'Deep' },
    ],
  },
  {
    key: 'style',
    label: 'Hairstyle',
    values: [
      { value: 'short', label: 'Short', chip: 'Short hair' },
      { value: 'shoulder', label: 'Shoulder length', chip: 'Shoulder-length hair' },
      { value: 'long', label: 'Long', chip: 'Long hair' },
      { value: 'tied-up', label: 'Tied up', chip: 'Hair tied up' },
      { value: 'braids-locs', label: 'Braids or locs' },
      { value: 'covered', label: 'Head covered' },
    ],
  },
]

/** How an active filter reads on its own, in the row of active filters: "Women", "Age 25-34", "Blonde hair". */
export function chipLabel(key: FacetKey, value: { label: string; chip?: string }): string {
  if (value.chip) return value.chip
  if (key === 'age') return `Age ${value.label}`
  if (key === 'hair') return `${value.label} hair`
  if (key === 'skin') return `${value.label} skin`
  return value.label
}

const KNOWN = new Map(FACETS.map((f) => [f.key, new Set(f.values.map((v) => v.value))]))
const PERSONAS = tags.personas as Record<string, Looks>
const CLIPS = tags.clips as Record<string, Looks>

/** A clip's looks: its persona's tags with the clip's own override on top. null = the persona is not tagged. */
export function looksOf(clip: { id: string; persona: string }): Looks | null {
  const p = PERSONAS[clip.persona]
  if (!p) return null
  const own = CLIPS[clip.id]
  return own ? { ...p, ...own } : p
}

export const anyPicked = (p: Picked) => FACETS.some((f) => (p[f.key]?.length ?? 0) > 0)

/** True when the looks fit every picked filter. `skip` leaves one filter out (for the counts next to its own values). */
export function fits(looks: Looks | null, picked: Picked, skip?: FacetKey): boolean {
  for (const f of FACETS) {
    if (f.key === skip) continue
    const want = picked[f.key]
    if (!want?.length) continue
    const v = looks?.[f.key]
    if (!v || !want.includes(v)) return false
  }
  return true
}

/** The reaction type and the looks from a URL query. Unknown values are dropped, never trusted. */
export function parseFilters(get: (key: string) => string | null | undefined): { type?: string; looks: Picked } {
  const looks: Picked = {}
  for (const f of FACETS) {
    const raw = get(f.key)
    if (!raw) continue
    const ok = [...new Set(raw.split(',').map((s) => s.trim()))].filter((v) => KNOWN.get(f.key)!.has(v))
    if (ok.length) looks[f.key] = ok
  }
  const type = get('type')?.trim().slice(0, 40) || undefined
  return { type, looks }
}

/** Writes the filters into a query string. Other parameters (utm tags and so on) are kept. */
export function filtersQuery(current: string, type: string | undefined, looks: Picked): string {
  const q = new URLSearchParams(current)
  q.delete('type')
  for (const f of FACETS) q.delete(f.key)
  if (type) q.set('type', type)
  // In the order the filters show, so one view always gives the same link.
  for (const f of FACETS) {
    const v = looks[f.key]
    if (v?.length) q.set(f.key, f.values.map((x) => x.value).filter((x) => v.includes(x)).join(','))
  }
  // Keep the commas readable in a shared link.
  return q.toString().replace(/%2C/g, ',')
}
