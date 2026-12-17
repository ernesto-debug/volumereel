#!/usr/bin/env node
// Decides which clips are free and puts exactly those previews in public/.
//
//   node scripts/build-free.mjs
//
// Run after build-reactions.py and build-groups.py. It
//   1. runs pickFree() from src/lib/reaction-pick.ts (the same code the site uses for the library order)
//      and writes src/lib/free-ids.json, the one list the pages, the routes and this script read;
//   2. makes public/free hold <id>.mp4 + <id>.jpg for those ids and nothing else (copies come from
//      private/previews; a clip that is no longer free is deleted from public/free, its master stays in private/previews);
//   3. runs the guard (scripts/check-public.mjs) and fails if anything of a locked clip is left in public/.
// Needs Node 22.18 or newer (it imports a .ts file).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pickFree, spreadOut } from '../src/lib/reaction-pick.ts'
import { checkPublic } from './check-public.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const json = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'))
const PREV = path.join(ROOT, 'private/previews')
const FREE = path.join(ROOT, 'public/free')

const clips = json('src/lib/reactions.json')
const groups = json('src/lib/reaction-groups.json')
// The owner's hand-picked free set (src/lib/free-picks.json, made with private/curate on Dec 1 2026) wins over the algorithm.
// A picked clip that has left the library is dropped, and the list is topped up from pickFree() so it stays at 100.
const auto = pickFree(spreadOut(clips, groups), groups)
const picksFile = path.join(ROOT, 'src/lib/free-picks.json')
const have = new Set(clips.map((c) => c.id))
const picked = existsSync(picksFile) ? [...new Set(JSON.parse(readFileSync(picksFile, 'utf8')))].filter((id) => have.has(id)).slice(0, 100) : []
const free = picked.length ? [...picked, ...auto.filter((id) => !picked.includes(id))].slice(0, Math.max(picked.length, Math.min(100, auto.length))) : auto
const outFile = path.join(ROOT, 'src/lib/free-ids.json')
const before = existsSync(outFile) ? new Set(JSON.parse(readFileSync(outFile, 'utf8'))) : new Set()
writeFileSync(outFile, JSON.stringify(free, null, 2) + '\n')

mkdirSync(FREE, { recursive: true })
const want = new Set(free.flatMap((id) => [`${id}.mp4`, `${id}.jpg`]))
let removed = 0
let copied = 0
for (const name of readdirSync(FREE)) {
  if (!want.has(name)) {
    unlinkSync(path.join(FREE, name))
    removed++
  }
}
for (const name of want) {
  const from = path.join(PREV, name)
  const to = path.join(FREE, name)
  if (!existsSync(from)) throw new Error(`private/previews/${name} is missing: run scripts/build-reactions.py first`)
  if (!existsSync(to) || statSync(to).size !== statSync(from).size || statSync(to).mtimeMs < statSync(from).mtimeMs) {
    copyFileSync(from, to)
    copied++
  }
}

const now = new Set(free)
const added = free.filter((id) => !before.has(id))
const dropped = [...before].filter((id) => !now.has(id))
console.log(`${free.length} free clips of ${clips.length}; public/free: ${copied} copied, ${removed} removed`)
if (before.size && (added.length || dropped.length)) console.log(`free set changed: +${added.length} (${added.slice(0, 5).join(', ')}) -${dropped.length} (${dropped.slice(0, 5).join(', ')})`)

const { problems } = checkPublic()
if (problems.length) {
  console.error(`${problems.length} problem(s) in public/:`)
  for (const p of problems.slice(0, 20)) console.error('  - ' + p)
  process.exit(1)
}
console.log('public/ holds nothing of a locked clip')
