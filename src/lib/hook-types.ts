// Types shared by the hook bank's server code (src/lib/hooks.ts, server only) and its page (components/hooks).
// Kept apart so a client component can use them without importing the hook list.

export type HookSource = 'reaction' | 'brand' | 'ours'

/** What the browser gets for one hook. */
export interface HookCard {
  id: string
  text: string
  emotion: string
  niche: string
  format: string
  views: number
  /** 'reaction' = a viral reaction post, 'brand' = an app's own post, 'ours' = Prayer Lock or Bible FYP. */
  source: HookSource
  platform: string | null
  creator: string | null
  app: string | null
  url: string | null
}

/** A locked hook as the browser sees it without a license: indexes into emotions, niches, formats. No text, no source. */
export type LockedTags = [number, number, number]

export interface HookBankData {
  hooks: HookCard[]
  total: number
  totalViews: number
  emotions: string[]
  niches: string[]
  formats: string[]
  /** Only without a license: the tags of every hook that is not in `hooks`. */
  locked?: LockedTags[]
}
