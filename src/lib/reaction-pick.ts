// The library order and the choice of free clips, as plain functions with no imports.
// Two readers: src/lib/reactions.ts (the site) and scripts/build-free.mjs (which runs this
// file with Node to write src/lib/free-ids.json and to put the free previews in public/free).
// Keep it free of imports and of TypeScript-only syntax that Node cannot strip.

export interface Reaction {
  /** Also the file name: <persona>-<emotion>. */
  id: string
  persona: string
  emotion: string
  seconds: number
  /** Size of the clean original. */
  bytes: number
}

/** Clip id -> a number naming the original reaction it copies (scripts/build-groups.py). */
export type Groups = Record<string, number>

/** Small stable hash -> 0..1, so the order is the same on every build and for every visitor. */
function unit(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return ((h >>> 0) % 100000) / 100000
}

/**
 * The library order. Several personas copied the same original reaction (scripts/build-groups.py says which clips
 * share one), so the copies are spread as far apart as the list allows: a reaction with k copies gets k evenly spaced
 * slots across the whole list, each reaction starting at its own random offset. Then neighbours with the same persona
 * are nudged apart.
 */
export function spreadOut(clips: Reaction[], g: Groups): Reaction[] {
  const byGroup = new Map<string, Reaction[]>()
  for (const c of clips) {
    const key = c.id in g ? `g${g[c.id]}` : `solo:${c.id}`
    byGroup.set(key, [...(byGroup.get(key) ?? []), c])
  }
  const keyed: { c: Reaction; at: number }[] = []
  for (const [key, members] of byGroup) {
    const phase = unit(key)
    members
      .sort((a, b) => unit(a.id) - unit(b.id))
      .forEach((c, i) => keyed.push({ c, at: (i + phase) / members.length }))
  }
  const out = keyed.sort((a, b) => a.at - b.at || a.c.id.localeCompare(b.c.id)).map((k) => k.c)
  for (let i = 1; i < out.length - 1; i++) {
    if (out[i].persona === out[i - 1].persona) {
      const j = out.findIndex((c, n) => n > i && c.persona !== out[i].persona && c.persona !== out[i + 1]?.persona)
      if (j !== -1 && j - i < 6) [out[i], out[j]] = [out[j], out[i]]
    }
  }
  return out
}

/**
 * The 100 clips anyone can watch before buying. Every other clip is locked: its preview is not a public file at all.
 * Order: first the reactions copied from the reaction pack (ids 600 to 899, strongest first, one persona per reaction),
 * then the rest of the library, one clip per original reaction. Sadie is left out of the free set
 * (his call, Nov 30: those clips are the least convincing). The Dec 2 personas (Soren, Jae, Yuna, Freya) are
 * locked only: none of their clips may become a free, public file.
 * `ordered` is the library in spreadOut() order.
 */
const FREE_COUNT = 100
const NOT_IN_FREE = new Set(['Sadie', 'Soren', 'Jae', 'Yuna', 'Freya', 'Aaliyah', 'Alex', 'Ben', 'Caleb', 'Divya', 'Esme', 'Lani', 'Luis', 'Marco', 'Minh', 'Nikhil', 'Olena', 'Riley', 'Tala', 'Terrence', 'Thao', 'Zain', 'Zoe', 'Amina', 'Andres', 'Brooke', 'Dalia', 'Dana', 'Darnell', 'Emeka', 'Farid', 'Greg', 'Heather', 'Ingrid', 'Javier', 'Jess', 'Joanne', 'Keisha', 'Kenny', 'Lupe', 'Meera', 'Monique', 'Owen', 'Rachel', 'Rosalie', 'Sanjay', 'Shannon', 'Tamara', 'Tevita', 'Wen', 'Yesenia'])
export function pickFree(ordered: Reaction[], g: Groups): string[] {
  const num = (id: string) => Number(id.match(/-(\d+)$/)?.[1] ?? 0)
  const isPack = (id: string) => num(id) >= 600 && num(id) < 900
  // Only clips whose original reaction is known can be free: Bruna's clips and the hand-restored ones have no entry,
  // and they copy reactions that other personas also have, so they would show up as repeats.
  const ok = ordered.filter((c) => !NOT_IN_FREE.has(c.persona) && g[c.id] !== undefined)
  const out: Reaction[] = []
  const usedGroup = new Set<number>()
  const perPersona: Record<string, number> = {}
  const take = (pool: Reaction[]) => {
    for (const c of pool) {
      if (out.length >= FREE_COUNT) return
      const grp = g[c.id]
      if (grp !== undefined && usedGroup.has(grp)) continue
      if ((perPersona[c.persona] ?? 0) >= Math.ceil(FREE_COUNT / 7)) continue
      if (grp !== undefined) usedGroup.add(grp)
      perPersona[c.persona] = (perPersona[c.persona] ?? 0) + 1
      out.push(c)
    }
  }
  // pack reactions: strongest first, and for each one the persona who has the fewest free clips so far
  const pack = ok.filter((c) => isPack(c.id)).sort((a, b) => num(a.id) - num(b.id))
  const packNums = [...new Set(pack.map((c) => num(c.id)))]
  for (const n of packNums) {
    const options = pack.filter((c) => num(c.id) === n).sort((a, b) => (perPersona[a.persona] ?? 0) - (perPersona[b.persona] ?? 0))
    take(options.slice(0, 1))
  }
  take(ok.filter((c) => !isPack(c.id)))
  return out.map((c) => c.id)
}
