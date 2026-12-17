import data from '@/lib/examples.json'
import { isHiddenApp } from '@/lib/hidden-apps'
import { VsViralPlayer } from './VsViralPlayer'

/**
 * A real viral reaction post next to the VolumeReel clip remade from it (the player is VsViralPlayer).
 * This side runs on the server, so only the pairs that are shown reach the browser: a hidden app
 * (src/lib/hidden-apps.ts) is not in the page or in its JavaScript.
 */
export function VsViral() {
  const pairs = data.pairs.filter((p) => !isHiddenApp(p.app))
  if (pairs.length === 0) return null
  return <VsViralPlayer pairs={pairs} />
}
