#!/usr/bin/env node
// The guard on what ships in public/. Runs before every `next build` (package.json), so also on Vercel,
// and at the end of scripts/build-free.mjs. It stops the build when a locked clip could be fetched as a file:
//   - public/reactions must not hold a single video or picture (that was the old, open folder)
//   - public/free must hold exactly <id>.mp4 + <id>.jpg for the ids in src/lib/free-ids.json, nothing else
//   - every free id must be a clip in src/lib/reactions.json
//   - no file anywhere in public/ (outside public/blur) may be named after a locked clip
//   - a file in public/blur must be tiny (a real poster dropped there by mistake is caught)
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUB = path.join(ROOT, 'public')
const json = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'))

export function checkPublic() {
  const problems = []
  const ids = new Set(json('src/lib/reactions.json').map((c) => c.id))
  const free = json('src/lib/free-ids.json')
  const freeSet = new Set(free)
  const locked = new Set([...ids].filter((id) => !freeSet.has(id)))
  if (freeSet.size !== free.length) problems.push('src/lib/free-ids.json lists an id twice')
  if (free.length > 100) problems.push(`src/lib/free-ids.json has ${free.length} ids, the free set is 100 at most`)
  for (const id of free) if (!ids.has(id)) problems.push(`free id ${id} is not in src/lib/reactions.json`)

  const walk = (dir) =>
    existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])) : []
  const media = /\.(mp4|mov|webm|m4v|jpe?g|png|webp|gif|avif)$/i

  const old = walk(path.join(PUB, 'reactions')).filter((f) => media.test(f))
  if (old.length) problems.push(`public/reactions holds ${old.length} media files (first: ${path.basename(old[0])}). Locked previews must not be public.`)

  const want = new Set(free.flatMap((id) => [`${id}.mp4`, `${id}.jpg`]))
  const have = new Set(walk(path.join(PUB, 'free')).map((f) => path.relative(path.join(PUB, 'free'), f)).filter((f) => f !== '.DS_Store'))
  for (const f of have) if (!want.has(f)) problems.push(`public/free/${f} is not a free clip`)
  for (const f of want) if (!have.has(f)) problems.push(`public/free/${f} is missing`)

  for (const f of walk(PUB)) {
    const rel = path.relative(PUB, f)
    if (rel.startsWith(`blur${path.sep}`)) {
      if (statSync(f).size > 4096) problems.push(`public/${rel} is ${statSync(f).size} bytes: too big to be a blur`)
      continue
    }
    const stem = path.basename(f).replace(/\.[^.]+$/, '').replace(/-(clean|wm|poster|preview)$/, '')
    if (locked.has(stem)) problems.push(`public/${rel} is named after the locked clip ${stem}`)
  }
  return { problems, free: free.length, locked: locked.size }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { problems, free, locked } = checkPublic()
  if (problems.length) {
    console.error(`check-public: ${problems.length} problem(s), not building:`)
    for (const p of problems.slice(0, 20)) console.error('  - ' + p)
    process.exit(1)
  }
  console.log(`check-public: ok (${free} free clips in public/free, ${locked} locked clips have no public file)`)
}
