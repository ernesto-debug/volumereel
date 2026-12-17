import { getCurrentLicense } from '@/lib/billing/license'
import { DISCOVER, DISCOVER_APPS, FREE_DISCOVER } from '@/lib/discover'
import { recreatePrompt } from '@/lib/prompts'
import { DiscoverGrid, type CardPost, type Unlocked } from '@/components/discover/DiscoverGrid'

const CARDS: CardPost[] = DISCOVER.map((p) => ({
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
  preview: p.preview,
  poster: p.poster,
}))

/** Without a license only the top posts by views are sent to the browser. The rest is a count, nothing else. */
const TOP = CARDS.slice(0, FREE_DISCOVER)
const TOP_APPS = DISCOVER_APPS.filter((a) => TOP.some((p) => p.app === a.name))

/** The grid with the prompts unlocked for a license holder. The license comes from a cookie, so this renders at request time (wrap in Suspense). */
export async function DiscoverLoader() {
  const lic = await getCurrentLicense().catch(() => null)
  // Localhost only: LOCAL_OPEN_DISCOVER=1 shows the unlocked page without a license. Never on in production.
  const preview = process.env.NODE_ENV === 'development' && process.env.LOCAL_OPEN_DISCOVER === '1'
  if (!lic && !preview) return <DiscoverLocked />
  const unlocked: Unlocked = Object.fromEntries(DISCOVER.map((p) => [p.id, { prompt: recreatePrompt(p.reaction, p.caption), caption: p.caption }]))
  return <DiscoverGrid posts={CARDS} apps={DISCOVER_APPS} unlocked={unlocked} />
}

/** What shows without a license, and while the license is being read: the top 10 and blurred tiles for the rest. */
export function DiscoverLocked() {
  return <DiscoverGrid posts={TOP} apps={TOP_APPS} lockedCount={Math.max(0, CARDS.length - TOP.length)} />
}
