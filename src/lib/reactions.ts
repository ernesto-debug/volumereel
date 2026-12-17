import list from './reactions.json'
import groups from './reaction-groups.json'
import freeIds from './free-ids.json'
import { spreadOut, type Reaction } from './reaction-pick'

// The reaction library. scripts/build-reactions.py writes reactions.json and the files; scripts/build-free.mjs
// then decides which clips are free and writes free-ids.json. Where the files live:
//   public/free/<id>.mp4 + .jpg   small silent preview of a FREE clip. Anyone can load these.
//   public/blur/<id>.jpg          a 36 x 64 smear of colour. All a visitor without a license gets of a locked clip.
//   Blob store previews/<id>.*    the preview of every clip. Private: only /api/reactions/[id]/preview and /poster
//                                 (license cookie) and their /api/v1 twins (API key) read it.
//   Blob store originals/<id>.mp4 the clean 1080 x 1920 file. Private: only the download routes read it.
// Nothing about a locked clip is a public file except its blur.

export type { Reaction } from './reaction-pick'

export const REACTIONS: Reaction[] = spreadOut(list, groups as Record<string, number>)

export const EMOTIONS: string[] = [...new Set(REACTIONS.map((r) => r.emotion))]

export function findReaction(id: string): Reaction | null {
  return REACTIONS.find((r) => r.id === id) ?? null
}

/**
 * The 100 clips anyone can watch before buying (picked by pickFree() in reaction-pick.ts, written to free-ids.json
 * by scripts/build-free.mjs, which also puts exactly these previews in public/free). One list for the pages, the
 * routes and the build.
 */
export const FREE_IDS: string[] = freeIds
const FREE = new Set(FREE_IDS)
export const isFree = (id: string) => FREE.has(id)

/** Free clip: a public file. Locked clip: a route that answers 402 without a license. Both are small and silent. */
export const previewUrl = (r: Reaction) => (isFree(r.id) ? `/free/${r.id}.mp4` : `/api/reactions/${r.id}/preview`)
export const posterUrl = (r: Reaction) => (isFree(r.id) ? `/free/${r.id}.jpg` : `/api/reactions/${r.id}/poster`)
/** A few blobs of colour, safe to show anyone. */
export const blurUrl = (r: Reaction) => `/blur/${r.id}.jpg`
export const downloadUrl = (r: Reaction) => `/api/reactions/${r.id}/download`

/** One face in the library, with the clips made with it. Listed most clips first. */
export interface Persona {
  slug: string
  name: string
  clips: Reaction[]
}

export const PERSONAS: Persona[] = Object.values(
  REACTIONS.reduce<Record<string, Persona>>((acc, r) => {
    const slug = r.persona.toLowerCase()
    ;(acc[slug] ??= { slug, name: r.persona, clips: [] }).clips.push(r)
    return acc
  }, {}),
).sort((a, b) => b.clips.length - a.clips.length || a.name.localeCompare(b.name))

export function findPersona(slug: string): Persona | null {
  return PERSONAS.find((p) => p.slug === slug.toLowerCase()) ?? null
}
