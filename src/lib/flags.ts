import 'server-only'
import { createHash } from 'node:crypto'
import { sql } from './db'
import type { FlagReason, FlagStatus } from './flag-reasons'

// Flags on reaction clips (table reaction_flags, db/flags.sql). Buyers write their own through
// /api/reactions/[id]/flag; the owner reads and closes them on /owner/flags. Every function that takes a license
// key expects one the caller has already checked (an active license from the signed cookie). Reaction ids must
// come from findReaction(). The key itself is never stored: rows hold its SHA-256 (licenseRef).

/** Hex SHA-256 of a license key: who flagged, without the key. */
export function licenseRef(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

export interface MyFlag {
  id: string
  reason: FlagReason
  note: string | null
  updatedAt: string
}

/** The open flags of one license (what the buyer sees as "flagged" in the library). */
export async function myOpenFlags(licenseKey: string): Promise<MyFlag[]> {
  return sql<MyFlag[]>`
    select reaction_id as id, reason, note, to_char(updated_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "updatedAt"
    from reaction_flags
    where license_hash = ${licenseRef(licenseKey)} and status = 'open'
    order by updated_at desc
    limit 2000
  `
}

/** One flag per license per clip: a second one replaces the first and opens it again. */
export async function saveFlag(licenseKey: string, reactionId: string, reason: FlagReason, note: string | null): Promise<MyFlag> {
  const [row] = await sql<MyFlag[]>`
    insert into reaction_flags (reaction_id, license_hash, reason, note)
    values (${reactionId}, ${licenseRef(licenseKey)}, ${reason}, ${note})
    on conflict (reaction_id, license_hash) do update set
      reason = excluded.reason,
      note = excluded.note,
      status = 'open',
      updated_at = now(),
      resolved_at = null
    returning reaction_id as id, reason, note, to_char(updated_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "updatedAt"
  `
  return row
}

/** Takes back the license's own open flag on a clip. Flags the owner already closed stay as they are. */
export async function removeFlag(licenseKey: string, reactionId: string): Promise<boolean> {
  const rows = await sql`
    delete from reaction_flags
    where reaction_id = ${reactionId} and license_hash = ${licenseRef(licenseKey)} and status = 'open'
    returning id
  `
  return rows.length > 0
}

// ---- owner only: callers must have checked isOwnerKey() on an active license -------------------------

export interface FlagRow {
  reason: FlagReason
  note: string | null
  /** First 6 hex of the license hash: tells buyers apart without naming them. */
  buyer: string
  /**
   * The email typed at Stripe checkout for this license (customers.email), so the owner can reply. Owner only: it is
   * read here and nowhere on the buyer side, and only the owner page and the owner API (404 to everyone else) call this.
   */
  email: string | null
  createdAt: string
  updatedAt: string
  resolvedAt: string | null
}

export interface FlagGroup {
  reactionId: string
  count: number
  reasons: { key: FlagReason; count: number }[]
  firstAt: string
  lastAt: string
  flags: FlagRow[]
}

/** How many clips have flags in each status. */
export async function flagCounts(): Promise<Record<FlagStatus, number>> {
  const rows = await sql<{ status: FlagStatus; clips: number }[]>`
    select status, count(distinct reaction_id)::int as clips from reaction_flags group by status
  `
  const out: Record<FlagStatus, number> = { open: 0, fixed: 0, dismissed: 0 }
  for (const r of rows) out[r.status] = r.clips
  return out
}

/** Flags in one status, grouped by clip, most flagged first (then the most recent). */
export async function flagGroups(status: FlagStatus): Promise<FlagGroup[]> {
  // The buyer's email: the flag stores only the hash of the key, so the licenses are hashed the same way to match
  // (a few hundred short keys, cheap). The email is never sent back to the buyer side.
  const rows = await sql<(FlagRow & { reactionId: string })[]>`
    with f as (
      select * from reaction_flags where status = ${status} order by updated_at desc limit 5000
    ),
    buyers as (
      select encode(sha256(convert_to(l.key, 'UTF8')), 'hex') as license_hash, c.email
      from licenses l
      left join customers c on c.id = l.customer_id
    )
    select
      f.reaction_id as "reactionId",
      f.reason,
      f.note,
      left(f.license_hash, 6) as buyer,
      b.email,
      to_char(f.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
      to_char(f.updated_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "updatedAt",
      to_char(f.resolved_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "resolvedAt"
    from f
    left join buyers b on b.license_hash = f.license_hash
    order by f.updated_at desc
  `
  const groups = new Map<string, FlagGroup>()
  for (const { reactionId, ...f } of rows) {
    let g = groups.get(reactionId)
    if (!g) {
      g = { reactionId, count: 0, reasons: [], firstAt: f.createdAt, lastAt: f.updatedAt, flags: [] }
      groups.set(reactionId, g)
    }
    g.count++
    g.flags.push(f)
    if (f.createdAt < g.firstAt) g.firstAt = f.createdAt
    if (f.updatedAt > g.lastAt) g.lastAt = f.updatedAt
    const r = g.reasons.find((x) => x.key === f.reason)
    if (r) r.count++
    else g.reasons.push({ key: f.reason, count: 1 })
  }
  for (const g of groups.values()) g.reasons.sort((a, b) => b.count - a.count)
  return [...groups.values()].sort((a, b) => b.count - a.count || (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0))
}

/** Moves every flag of one clip from one status to another (Mark fixed, Dismiss, Reopen). Returns how many moved. */
export async function setFlagStatus(reactionId: string, from: FlagStatus, to: FlagStatus): Promise<number> {
  const rows = await sql`
    update reaction_flags
    set status = ${to}, resolved_at = case when ${to}::text = 'open' then null else now() end
    where reaction_id = ${reactionId} and status = ${from}
    returning id
  `
  return rows.length
}
