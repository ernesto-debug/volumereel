import ts from 'typescript'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const load = createRequire(import.meta.url)
load.extensions['.ts'] = (mod, path) => mod._compile(ts.transpileModule(fs.readFileSync(path, 'utf8').replace("from './reactions'", "from './reactions.ts'"), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop:true}}).outputText,path)
const {DISCOVER, FREE_DISCOVER}=load('../src/lib/discover.ts')
const {findReaction} = load('../src/lib/reactions.ts')
assert(DISCOVER.length > FREE_DISCOVER)
assert.equal(new Set(DISCOVER.map(p => p.id)).size, DISCOVER.length)
for (const p of DISCOVER) {
  assert.match(p.id, /^[a-f0-9]{8}$/)
  assert.equal(p.preview, `/discover/${p.id}.mp4`)
  assert.equal(p.poster, `/discover/${p.id}.jpg`)
  assert.match(p.url, /^https:\/\/(www\.)?(tiktok|instagram)\.com\//)
  assert(!('full' in p))
  assert(findReaction(p.reaction), 'Missing prompt reaction for ' + p.id)
  for (const url of [p.preview, p.poster]) assert(fs.statSync('public' + url).size > 0)
}
console.log('Verified creator excerpts, posters, links and prompt reactions for', DISCOVER.length, 'posts')
