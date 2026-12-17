// Apps taken off the site on the owner's ask. A post, hook, example pair or app row whose app is listed here is
// never shown: not on the homepage (app list, hero icons, viral vs ours), not in Discover, not in the hook bank.
// The data files still hold them (scripts/build-discover.py and scripts/build-hooks.py rebuild those files),
// so the list is applied where the pages read the data. Delete a name here to bring that app back.

/** Lowercase, letters and digits only. "nomadtable: travel friends" and "Nomad Table" both start with "nomadtable". */
const HIDDEN = [
  'nomadtable', // Dec 8 2026
]

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** True when this app name (short or App Store name, any spacing or case) is hidden. */
export function isHiddenApp(name: string | null | undefined): boolean {
  if (!name) return false
  const n = norm(name)
  return HIDDEN.some((h) => n.startsWith(h))
}
