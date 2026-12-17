import raw from './discover.json'
import rawApps from './discover-apps.json'
import { REACTIONS } from './reactions'
import { isHiddenApp } from './hidden-apps'


export interface DiscoverApp {
  /** Short name, also the filter value. */
  name: string
  /** The App Store name. */
  full: string
  niche: string | null
  /** Estimated dollars a month, or null when we have no number. Never made up. */
  revenue: number | null
  /** When that number was checked, YYYY-MM. */
  checked: string | null
  icon: string | null
  store: string | null
  posts: number
  views: number
}

export interface DiscoverPost {
  id: string
  views: number
  likes: number
  shares: number
  /** YYYY-MM-DD, or '' when unknown. */
  posted: string
  creator: string
  url: string
  platform: string
  /** Short app name, matches DiscoverApp.name. */
  app: string
  emotion: string
  /** What the real post's hook is, in our own words. */
  idea: string
  /** A short hook to write on your own video. */
  caption: string
  preview: string
  poster: string
  /** The live VolumeReel reaction the prompt uses. */
  reaction: string
}

type RawPost = Omit<DiscoverPost, 'reaction' | 'preview' | 'poster'> & { copies: string[][] }

export const FREE_DISCOVER = 10

/** When the library has no clip of a type, the next closest types, in order. Shock is the last resort. */
const CLOSE: Record<string, string[]> = {
  Crying: ['Sad'],
  Sad: ['Tired'],
  Surprise: ['Surprised', 'Gasp'],
  Scared: ['Gasp'],
  Embarrassed: ['Hand over mouth'],
  Laugh: ['Laughing', 'Giggling', 'Happy'],
  Happy: ['Excited', 'Laugh'],
  Excited: ['Happy'],
  Bored: ['Tired', 'Annoyed'],
  Annoyed: ['Eye roll', 'Bored'],
  Tired: ['Bored'],
  Disgust: ['Disgusted', 'Annoyed'],
  Confused: ['Side eye'],
}

if (REACTIONS.length === 0) throw new Error('discover: src/lib/reactions.json is empty, no reaction to name in the prompts')

const byEmotion = REACTIONS.reduce<Record<string, string[]>>((a, r) => ((a[r.emotion.toLowerCase()] ??= []).push(r.id), a), {})

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

/** scripts/import-car-girls.py naming: <persona>-<emotion>-<nnn>, and 2 digits for the first clips. */
function liveCopy(persona: string, num: string): string | undefined {
  const n = Number(num)
  const three = new RegExp(`^${persona}-.+-${String(n).padStart(3, '0')}$`)
  const two = new RegExp(`^${persona}-.+-${String(n).padStart(2, '0')}$`)
  return REACTIONS.find((r) => three.test(r.id))?.id ?? (n < 100 ? REACTIONS.find((r) => two.test(r.id))?.id : undefined)
}

/** A clip copied from this exact post if one is live, else a live clip of the closest reaction type. */
function reactionFor(p: RawPost): string {
  for (const [persona, num] of p.copies) {
    const id = liveCopy(persona, num)
    if (id) return id
  }
  for (const name of [p.emotion, ...(CLOSE[p.emotion] ?? []), 'Shock']) {
    const ids = byEmotion[name.toLowerCase()]
    if (ids?.length) return ids[hash(p.id) % ids.length]
  }
  return REACTIONS[hash(p.id) % REACTIONS.length].id
}

export const DISCOVER: DiscoverPost[] = (raw as RawPost[])
  .filter((p) => /^https:\/\/(www\.)?(tiktok|instagram)\.com\//.test(p.url))
  .filter((p) => !isHiddenApp(p.app))
  .sort((a, b) => b.views - a.views)
  .map((p) => {
    const post: DiscoverPost = {
      id: p.id,
      views: p.views,
      likes: p.likes,
      shares: p.shares,
      posted: p.posted,
      creator: p.creator,
      url: p.url,
      platform: p.platform,
      app: p.app,
      emotion: p.emotion,
      idea: p.idea,
      caption: p.caption,
      preview: `/discover/${p.id}.mp4`,
      poster: `/discover/${p.id}.jpg`,
      reaction: reactionFor(p),
    }
    return post
  })

/** Apps with a post on the page, highest revenue first, then most posts. */
export const DISCOVER_APPS: DiscoverApp[] = (rawApps as Omit<DiscoverApp, 'posts' | 'views'>[])
  .filter((a) => !isHiddenApp(a.name))
  .map((a) => {
    const posts = DISCOVER.filter((p) => p.app === a.name)
    return { ...a, posts: posts.length, views: posts.reduce((n, p) => n + p.views, 0) }
  })
  .filter((a) => a.posts > 0)
  .sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0) || b.posts - a.posts || a.name.localeCompare(b.name))

const missing = DISCOVER.filter((p) => !DISCOVER_APPS.some((a) => a.name === p.app))
if (missing.length) throw new Error(`discover: no app row for ${[...new Set(missing.map((p) => p.app))].join(', ')}. Run scripts/build-discover.py`)
