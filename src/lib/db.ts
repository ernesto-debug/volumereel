import postgres from 'postgres'

// One small pool per server instance. Numbers are cast in SQL (::int / ::float8)
// so rows are plain JSON and can live in the 'use cache' layer.
const g = globalThis as unknown as { __sql?: ReturnType<typeof postgres> }

// The database is reached over the public internet (Vercel -> Railway), and postgres.js
// does NOT encrypt unless told to. So TLS is forced for every host except a local one,
// unless the URL sets sslmode itself. 'require' encrypts; Railway's certificate is
// self-signed, so it cannot be verified against a public CA (see SECURITY-NOTES.md).
function tlsFor(url: string | undefined): { ssl: 'require' } | Record<string, never> {
  try {
    const u = new URL(url ?? '')
    if (u.searchParams.has('sslmode') || u.searchParams.has('ssl')) return {}
    if (['localhost', '127.0.0.1', '[::1]', '::1'].includes(u.hostname)) return {}
    return { ssl: 'require' }
  } catch {
    return {}
  }
}

export const sql =
  g.__sql ??
  postgres(process.env.DATABASE_URL!, {
    ...tlsFor(process.env.DATABASE_URL),
    // Small and short-lived: many server instances run at once, and the database allows 100 connections in total.
    // The client closes an idle connection after 8 s, before the server's own 15 s idle limit does.
    // One connection per instance: queries take milliseconds and simply queue. This is what keeps a traffic spike
    // (many instances at once) under the database's limit.
    max: 1,
    idle_timeout: 5,
    max_lifetime: 120,
    connect_timeout: 15,
    prepare: false,
  })

if (process.env.NODE_ENV !== 'production') g.__sql = sql
