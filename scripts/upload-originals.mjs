#!/usr/bin/env node
// Uploads to the PRIVATE Vercel Blob store, for every id in src/lib/reactions.json:
//   originals/<id>.mp4   the clean 1080 x 1920 file (from private/reactions), read by the download routes
//   previews/<id>.mp4    the small silent preview   (from private/previews), read by the preview routes
//   previews/<id>.jpg    its poster frame
// Only what is new or changed since the last run goes up.
//
//   node scripts/upload-originals.mjs
//
// private/reaction-blobs.json (originals) and private/preview-blobs.json (previews) are the
// manifests (what is in the store, with its size). They stay on this machine: never imported by the app,
// never deployed.
import { put } from '@vercel/blob'
import { readFileSync, writeFileSync, existsSync, statSync, renameSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const token =
  process.env.BLOB_READ_WRITE_TOKEN ??
  readFileSync(path.join(ROOT, '.env.local'), 'utf8').match(/^BLOB_READ_WRITE_TOKEN=["']?([^"'\n]+)/m)?.[1]
if (!token) throw new Error('BLOB_READ_WRITE_TOKEN is not set (.env.local)')

const clips = JSON.parse(readFileSync(path.join(ROOT, 'src/lib/reactions.json'), 'utf8'))

function manifestAt(file) {
  const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const save = () => {
    writeFileSync(file + '.tmp', JSON.stringify(data, null, 2) + '\n')
    renameSync(file + '.tmp', file)
  }
  return { data, save }
}
const originals = manifestAt(path.join(ROOT, 'private/reaction-blobs.json'))
const previews = manifestAt(path.join(ROOT, 'private/preview-blobs.json'))

// One entry per file that has to be in the store.
const wanted = clips.flatMap((c) => [
  { key: c.id, manifest: originals, file: `private/reactions/${c.id}.mp4`, pathname: `originals/${c.id}.mp4`, type: 'video/mp4' },
  { key: `${c.id}.mp4`, manifest: previews, file: `private/previews/${c.id}.mp4`, pathname: `previews/${c.id}.mp4`, type: 'video/mp4' },
  { key: `${c.id}.jpg`, manifest: previews, file: `private/previews/${c.id}.jpg`, pathname: `previews/${c.id}.jpg`, type: 'image/jpeg' },
])
const todo = wanted.filter((w) => {
  const file = path.join(ROOT, w.file)
  if (!existsSync(file)) throw new Error(`missing ${w.file}`)
  const s = statSync(file)
  const had = w.manifest.data[w.key]
  // Same size and not touched since the upload = already there. (Old entries have no time: size decides.)
  return !(had && had.size === s.size && (had.mtime === undefined || had.mtime >= Math.floor(s.mtimeMs)))
})

let done = 0
let failed = 0
async function worker() {
  for (let w; (w = todo.shift()); ) {
    const file = path.join(ROOT, w.file)
    try {
      let lastErr
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          // access: 'private' = the store answers nobody without the server token. Never change this.
          await put(w.pathname, readFileSync(file), { access: 'private', token, contentType: w.type, addRandomSuffix: false, allowOverwrite: true })
          lastErr = null
          break
        } catch (err) {
          lastErr = err
          await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
        }
      }
      if (lastErr) throw lastErr
      const s = statSync(file)
      w.manifest.data[w.key] = { pathname: w.pathname, size: s.size, mtime: Math.floor(s.mtimeMs) }
      done++
      if (done % 20 === 0) {
        originals.save()
        previews.save()
      }
    } catch (err) {
      failed++
      console.error('FAILED', w.pathname, String(err?.message ?? err).slice(0, 200))
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker))
originals.save()
previews.save()
const have = (m, keys) => keys.filter((k) => m.data[k]).length
console.log(
  `uploaded ${done}, failed ${failed}; in store: ${have(originals, clips.map((c) => c.id))} of ${clips.length} originals, ` +
    `${have(previews, clips.flatMap((c) => [`${c.id}.mp4`, `${c.id}.jpg`]))} of ${clips.length * 2} preview files`,
)
if (failed) process.exit(1)
