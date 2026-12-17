import 'server-only'
import data from './hooks.json'
import type { HookBankData, HookCard, HookSource, LockedTags } from './hook-types'
import { isHiddenApp } from './hidden-apps'

export type { HookBankData, HookCard, LockedTags } from './hook-types'

// The hook bank: real text hooks from real posts, to put on top of a reaction clip. General (open) hooks lead.
// scripts/build-hooks.py writes hooks.json from the sources it lists (OCR of viral reaction posts, app brand hooks,
// our own Prayer Lock and Bible FYP posts). This file is server only: the full list must never reach a browser
// without a license. Without one the page gets the free sample, the counts and the tags of the locked hooks (no text,
// no source), so the filters can say how many are locked. The guard on `import 'server-only'` fails the build if a
// client component ever imports this file.

export interface Hook {
  id: string
  text: string
  emotion: string
  niche: string
  format: string
  views: number
  source: HookSource
  platform: string | null
  creator: string | null
  app: string | null
  url: string | null
  posted: string
  /** Library clips remade from the very post this hook came from. */
  clips?: string[]
  /** For our own posts: the persona whose face was on it. */
  face?: string
  /** General hooks only: the library reaction type the line suits best ("Side eye", "Crying"...). Not shown today. */
  pair?: string
}

/** Open hooks that work for any app. They lead the page: first in the list, first in the niche filter, and the free 20. */
const GENERAL = 'General'
const generalFirst = (a: string, b: string) => Number(b === GENERAL) - Number(a === GENERAL)

// The order every visitor sees by default: General hooks first, then the niche ones, each by views.
// Hooks from a hidden app's posts (src/lib/hidden-apps.ts) are left out, and so are not in any count.
export const HOOKS: Hook[] = (data as { hooks: Hook[] }).hooks.filter((h) => !isHiddenApp(h.app)).sort((a, b) => generalFirst(a.niche, b.niche) || b.views - a.views)
export const HOOK_COUNT = HOOKS.length
export const HOOKS_BUILT: string = (data as { built: string }).built
const TOTAL_VIEWS = HOOKS.reduce((n, h) => n + h.views, 0)

const byCount = (key: 'emotion' | 'niche' | 'format') => {
  const c = HOOKS.reduce<Record<string, number>>((a, h) => ((a[h[key]] = (a[h[key]] ?? 0) + 1), a), {})
  return Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b))
}
const EMOTIONS = byCount('emotion')
const NICHES = byCount('niche').sort(generalFirst)
const FORMATS = byCount('format')

// Our own posts name only Prayer Lock. Every other one of ours is "Our TikTok page": the owner keeps those pages and
// their app unnamed in public (Dec 8 2026), so their app name and page handle never leave the server.
const stealth = (h: Hook) => h.source === 'ours' && !/prayer\s*lock/i.test(h.app ?? '')

function card(h: Hook): HookCard {
  const hide = stealth(h)
  return {
    id: h.id,
    text: h.text,
    emotion: h.emotion,
    niche: h.niche,
    format: h.format,
    views: h.views,
    source: h.source,
    platform: h.platform,
    creator: hide ? null : h.creator,
    app: hide ? 'Our TikTok page' : h.app,
    url: hide ? null : h.url,
  }
}

/**
 * The free sample: 20 General hooks, the open ones that work for any app. The picks are in hooks.json as `free_general`
 * (the 10 chosen by hand first, then the next strongest by quality and views); if fewer than 20 of them are General
 * hooks in the bank, the most viewed General hooks fill the rest. No niche hook is ever in the free 20.
 */
export const FREE_HOOKS = 20
const FREE_IDS: Set<string> = (() => {
  const general = HOOKS.filter((h) => h.niche === GENERAL)
  const byId = new Map(general.map((h) => [h.id, h]))
  const picked = new Set<string>()
  for (const id of (data as { free_general?: string[] }).free_general ?? []) {
    if (picked.size < FREE_HOOKS && byId.has(id)) picked.add(id)
  }
  for (const h of general) {
    if (picked.size >= FREE_HOOKS) break
    picked.add(h.id)
  }
  return picked
})()

const index = (list: string[]) => Object.fromEntries(list.map((v, i) => [v, i])) as Record<string, number>
const EI = index(EMOTIONS)
const NI = index(NICHES)
const FI = index(FORMATS)

/** Everything for a license holder; the free sample and the locked tags for everyone else. Sorted by views. */
export function hookBank(licensed: boolean): HookBankData {
  return licensed ? (FULL ??= build(true)) : (SAMPLE ??= build(false))
}
let FULL: HookBankData | undefined
let SAMPLE: HookBankData | undefined

function build(licensed: boolean): HookBankData {
  const base = { total: HOOK_COUNT, totalViews: TOTAL_VIEWS, emotions: EMOTIONS, niches: NICHES, formats: FORMATS }
  if (licensed) return { ...base, hooks: HOOKS.map(card) }
  return {
    ...base,
    hooks: HOOKS.filter((h) => FREE_IDS.has(h.id)).map(card),
    locked: HOOKS.filter((h) => !FREE_IDS.has(h.id)).map((h): LockedTags => [EI[h.emotion], NI[h.niche], FI[h.format]]),
  }
}
