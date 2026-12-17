// Prints the project's `apps` table as JSON, for scripts/build-discover.py (name, revenue, store id, icon).
// Read-only. The database URL comes from .env.local and is never printed.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
let url = process.env.DATABASE_URL
if (!url) {
  for (const line of readFileSync(join(root, '.env.local'), 'utf8').split('\n')) {
    const m = line.match(/^DATABASE_URL=(.*)$/)
    if (m) url = m[1].trim().replace(/^["']|["']$/g, '')
  }
}
if (!url) {
  console.error('discover-apps: no DATABASE_URL')
  process.exit(1)
}
const sql = postgres(url, { ssl: 'require', max: 1, connect_timeout: 15, prepare: false })
try {
  const rows = await sql`
    select name, niche, revenue_month::float8 as revenue_month, store_id::text as store_id, store_url, icon_url,
           to_char(checked_at, 'YYYY-MM') as checked
    from apps`
  process.stdout.write(JSON.stringify(rows))
} catch (e) {
  console.error('discover-apps: query failed:', e.code ?? e.name)
  process.exit(1)
} finally {
  await sql.end()
}
