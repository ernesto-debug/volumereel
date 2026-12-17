import { FREE_IDS, isFree, PERSONAS, REACTIONS, type Reaction } from '../reactions'

// What the MCP tools search. Two views of the same library:
//   free tier      only the 100 free clips (FREE_IDS), whose previews are public files anyway
//   licensed tier  every clip in REACTIONS
// A locked clip id never reaches a free-tier answer: the free view is built from FREE_IDS only.

export type Tier = 'free' | 'licensed'

const FREE_CLIPS: Reaction[] = REACTIONS.filter((r) => isFree(r.id))
const BY_ID = new Map(REACTIONS.map((r) => [r.id, r]))

/** Same rule as REACTION_ID_RE in src/lib/api/v1.ts: lowercase words and numbers joined by dashes. */
export const CLIP_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+){1,6}$/

/** Exact lookup inside the caller's view. A locked id asked for on the free tier is simply not found. */
export function findClip(id: string, tier: Tier): Reaction | null {
  if (!CLIP_ID_RE.test(id)) return null
  const clip = BY_ID.get(id) ?? null
  if (!clip) return null
  return tier === 'licensed' || isFree(clip.id) ? clip : null
}

export const clipsFor = (tier: Tier): Reaction[] => (tier === 'licensed' ? REACTIONS : FREE_CLIPS)
export const FREE_COUNT = FREE_IDS.length
export const TOTAL_COUNT = REACTIONS.length

// ---- looks -----------------------------------------------------------------------------------
// Persona level only, tagged by hand from the public face circles in public/personas (Dec 6 2026).
// A persona missing here still works; it just has no look to search by.

type Look = { gender: 'woman' | 'man'; hair: 'blonde' | 'brown' | 'dark' | 'red' | 'braids' | 'grey' }
const LOOKS: Record<string, Look> = {
  Aaliyah: { gender: 'woman', hair: 'dark' },
  Alex: { gender: 'man', hair: 'dark' },
  Amina: { gender: 'woman', hair: 'dark' },
  Anaya: { gender: 'woman', hair: 'dark' },
  Andres: { gender: 'man', hair: 'dark' },
  Bea: { gender: 'woman', hair: 'dark' },
  Ben: { gender: 'man', hair: 'brown' },
  Brooke: { gender: 'woman', hair: 'brown' },
  Bruna: { gender: 'woman', hair: 'blonde' },
  Caleb: { gender: 'man', hair: 'brown' },
  Dalia: { gender: 'woman', hair: 'dark' },
  Dana: { gender: 'woman', hair: 'grey' },
  Daniela: { gender: 'woman', hair: 'brown' },
  Darnell: { gender: 'man', hair: 'braids' },
  Divya: { gender: 'woman', hair: 'dark' },
  Emeka: { gender: 'man', hair: 'dark' },
  Esme: { gender: 'woman', hair: 'dark' },
  Farid: { gender: 'man', hair: 'dark' },
  Freya: { gender: 'woman', hair: 'blonde' },
  Greg: { gender: 'man', hair: 'grey' },
  Heather: { gender: 'woman', hair: 'blonde' },
  Ingrid: { gender: 'woman', hair: 'blonde' },
  Ivy: { gender: 'woman', hair: 'red' },
  Jae: { gender: 'man', hair: 'dark' },
  Javier: { gender: 'man', hair: 'grey' },
  Jess: { gender: 'woman', hair: 'blonde' },
  Joanne: { gender: 'woman', hair: 'dark' },
  Keisha: { gender: 'woman', hair: 'dark' },
  Kenny: { gender: 'man', hair: 'dark' },
  Lani: { gender: 'woman', hair: 'dark' },
  Layla: { gender: 'woman', hair: 'brown' },
  Luis: { gender: 'man', hair: 'dark' },
  Lupe: { gender: 'woman', hair: 'dark' },
  Marco: { gender: 'man', hair: 'dark' },
  Meera: { gender: 'woman', hair: 'dark' },
  Mina: { gender: 'woman', hair: 'dark' },
  Minh: { gender: 'man', hair: 'dark' },
  Monique: { gender: 'woman', hair: 'braids' },
  Nia: { gender: 'woman', hair: 'braids' },
  Nikhil: { gender: 'man', hair: 'dark' },
  Olena: { gender: 'woman', hair: 'blonde' },
  Owen: { gender: 'man', hair: 'red' },
  Rachel: { gender: 'woman', hair: 'dark' },
  Riley: { gender: 'woman', hair: 'blonde' },
  Rosalie: { gender: 'woman', hair: 'dark' },
  Sadie: { gender: 'woman', hair: 'red' },
  Sanjay: { gender: 'man', hair: 'dark' },
  Shannon: { gender: 'woman', hair: 'red' },
  Skylar: { gender: 'woman', hair: 'blonde' },
  Soren: { gender: 'man', hair: 'blonde' },
  Tala: { gender: 'woman', hair: 'dark' },
  Tamara: { gender: 'woman', hair: 'dark' },
  Terrence: { gender: 'man', hair: 'dark' },
  Tevita: { gender: 'man', hair: 'dark' },
  Thao: { gender: 'woman', hair: 'brown' },
  Wen: { gender: 'woman', hair: 'dark' },
  Yesenia: { gender: 'woman', hair: 'brown' },
  Yuna: { gender: 'woman', hair: 'dark' },
  Zain: { gender: 'man', hair: 'dark' },
  Zoe: { gender: 'woman', hair: 'dark' },
}

export function lookOf(persona: string): string {
  const l = LOOKS[persona]
  if (!l) return 'not tagged'
  return `${l.gender}, ${l.hair === 'braids' ? 'braids' : `${l.hair} hair`}`
}

// ---- emotions --------------------------------------------------------------------------------
// The library has about 23 emotion labels, several of them one-offs ("Jaw drop", "Laughing"). People and models
// ask in their own words ("shocked", "crying", "lol"), so each family maps many words to the labels.

export const EMOTION_FAMILIES: Record<string, { labels: string[]; words: string[] }> = {
  shock: { labels: ['Shock', 'Jaw drop', 'Gasp', 'Cant believe it', 'Hand over mouth'], words: ['shock', 'shocked', 'shocking', 'stunned', 'speechless', 'omg', 'gasp', 'gasping', 'jaw', 'jawdrop', 'disbelief', 'astonished', 'mindblown', 'wtf'] },
  surprise: { labels: ['Surprise', 'Surprised'], words: ['surprise', 'surprised', 'amazed', 'wow', 'whoa', 'impressed'] },
  laugh: { labels: ['Laugh', 'Laughing', 'Giggling'], words: ['laugh', 'laughing', 'laughs', 'lol', 'lmao', 'funny', 'giggle', 'giggling', 'hilarious'] },
  sad: { labels: ['Sad', 'Crying'], words: ['sad', 'crying', 'cry', 'cries', 'tears', 'teary', 'upset', 'heartbroken', 'emotional', 'devastated'] },
  confused: { labels: ['Confused'], words: ['confused', 'confusing', 'huh', 'puzzled', 'lost', 'unsure'] },
  bored: { labels: ['Bored'], words: ['bored', 'boring', 'meh', 'unimpressed', 'uninterested'] },
  tired: { labels: ['Tired'], words: ['tired', 'exhausted', 'sleepy', 'drained', 'burnt', 'burned'] },
  annoyed: { labels: ['Annoyed', 'Eye roll', 'Side eye'], words: ['annoyed', 'annoying', 'irritated', 'ugh', 'eyeroll', 'sideeye', 'side', 'frustrated', 'mad', 'angry'] },
  disgust: { labels: ['Disgust', 'Disgusted'], words: ['disgust', 'disgusted', 'gross', 'ew', 'eww', 'ewww', 'yuck', 'cringe'] },
  happy: { labels: ['Happy'], words: ['happy', 'smile', 'smiling', 'joy', 'glad', 'pleased'] },
  excited: { labels: ['Excited'], words: ['excited', 'hyped', 'hype', 'thrilled', 'pumped'] },
  embarrassed: { labels: ['Embarrassed'], words: ['embarrassed', 'awkward', 'ashamed', 'blush', 'blushing'] },
}
const LABEL_TO_FAMILY = new Map(Object.entries(EMOTION_FAMILIES).flatMap(([fam, f]) => f.labels.map((l) => [l.toLowerCase(), fam] as const)))
const WORD_TO_FAMILY = new Map(Object.entries(EMOTION_FAMILIES).flatMap(([fam, f]) => f.words.map((w) => [w, fam] as const)))
export const familyOf = (label: string) => LABEL_TO_FAMILY.get(label.toLowerCase()) ?? label.toLowerCase()

const GENDER_WORDS: Record<string, Look['gender']> = {
  woman: 'woman', women: 'woman', girl: 'woman', girls: 'woman', female: 'woman', lady: 'woman', she: 'woman', her: 'woman',
  man: 'man', men: 'man', guy: 'man', guys: 'man', male: 'man', dude: 'man', boy: 'man', he: 'man', him: 'man',
}
const HAIR_WORDS: Record<string, Look['hair']> = {
  blonde: 'blonde', blond: 'blonde', brunette: 'brown', brown: 'brown', redhead: 'red', ginger: 'red', red: 'red', braids: 'braids', dark: 'dark', black: 'dark', grey: 'grey', gray: 'grey', silver: 'grey',
}
const FILLER = new Set(['reaction', 'reactions', 'clip', 'clips', 'face', 'video', 'a', 'an', 'the', 'for', 'of', 'with', 'me', 'find', 'show', 'some', 'and', 'or', 'hair', 'eye', 'eyes', 'who', 'is', 'looks', 'looking', 'person'])
const PERSONA_NAMES = new Map(PERSONAS.map((p) => [p.slug, p.name]))

export interface Understood {
  emotions: string[]
  gender?: Look['gender']
  hair?: Look['hair']
  personas: string[]
  ignored: string[]
}

/** Turns "shocked woman reaction for a faith app hook" into filters, and says which words it did not use. */
export function understand(query: string | undefined, explicit: { persona?: string; emotion?: string; gender?: Look['gender'] }): Understood {
  const out: Understood = { emotions: [], personas: [], ignored: [] }
  const words = (query ?? '').toLowerCase().replace(/can'?t believe/g, 'disbelief').split(/[^a-z]+/).filter(Boolean).slice(0, 40)
  for (const w of words) {
    const fam = WORD_TO_FAMILY.get(w)
    if (fam) {
      if (!out.emotions.includes(fam)) out.emotions.push(fam)
      continue
    }
    if (GENDER_WORDS[w]) {
      out.gender = GENDER_WORDS[w]
      continue
    }
    if (HAIR_WORDS[w]) {
      out.hair = HAIR_WORDS[w]
      continue
    }
    const name = PERSONA_NAMES.get(w)
    if (name) {
      if (!out.personas.includes(name)) out.personas.push(name)
      continue
    }
    if (!FILLER.has(w) && !out.ignored.includes(w)) out.ignored.push(w)
  }
  if (explicit.emotion) {
    const e = explicit.emotion.toLowerCase().trim()
    const fam = WORD_TO_FAMILY.get(e) ?? LABEL_TO_FAMILY.get(e) ?? (EMOTION_FAMILIES[e] ? e : undefined)
    if (fam) out.emotions = [fam]
    else out.ignored.push(`emotion:${e.slice(0, 40)}`)
  }
  if (explicit.persona) {
    const p = PERSONA_NAMES.get(explicit.persona.toLowerCase().trim())
    if (p) out.personas = [p]
    else out.ignored.push(`persona:${explicit.persona.slice(0, 40)}`)
  }
  if (explicit.gender) out.gender = explicit.gender
  return out
}

function matches(c: Reaction, u: Understood): boolean {
  const look = LOOKS[c.persona]
  if (u.emotions.length && !u.emotions.includes(familyOf(c.emotion))) return false
  if (u.personas.length && !u.personas.includes(c.persona)) return false
  if (u.gender && look?.gender !== u.gender) return false
  if (u.hair && look?.hair !== u.hair) return false
  return true
}

/** Clips in the caller's view that fit, spread across personas so one face does not fill the page. */
export function search(u: Understood, tier: Tier): Reaction[] {
  const byPersona = new Map<string, Reaction[]>()
  for (const c of clipsFor(tier)) if (matches(c, u)) byPersona.set(c.persona, [...(byPersona.get(c.persona) ?? []), c])
  const queues = [...byPersona.values()]
  const out: Reaction[] = []
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift()!)
  return out
}

/** How many clips in the whole library fit. A number only: no ids. */
export const libraryMatches = (u: Understood): number => REACTIONS.reduce((n, c) => n + (matches(c, u) ? 1 : 0), 0)

export function personaList(tier: Tier) {
  return PERSONAS.map((p) => ({
    name: p.name,
    look: lookOf(p.name),
    clips_in_library: p.clips.length,
    free_clips: p.clips.filter((c) => isFree(c.id)).length,
    ...(tier === 'licensed' ? { emotions: [...new Set(p.clips.map((c) => c.emotion))].sort() } : {}),
  }))
}

export function emotionList() {
  return Object.entries(EMOTION_FAMILIES)
    .map(([emotion, f]) => ({
      emotion,
      clips_in_library: REACTIONS.filter((c) => familyOf(c.emotion) === emotion).length,
      free_clips: FREE_CLIPS.filter((c) => familyOf(c.emotion) === emotion).length,
      also_understands: f.words.slice(0, 6),
    }))
    .sort((x, y) => y.clips_in_library - x.clips_in_library)
}
