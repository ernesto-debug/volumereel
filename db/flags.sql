-- VolumeReel flags: a buyer reports a problem with a reaction clip (face glitch, wrong emotion, looks AI, bad cut,
-- other), and the owner reviews them at /owner/flags. Written only by POST /api/reactions/[id]/flag (a browser
-- with an active license) and read or closed only by the owner (src/lib/flags.ts, src/lib/security/owner.ts).
--
-- One row per license per clip: flagging the same clip again changes the row (and opens it again). The buyer can
-- remove their own open row. The license is stored as the hex SHA-256 of its key, never the key itself.
--
-- New table only, no foreign keys (like call_signups and business_invoices), so creating it takes no lock on the
-- tables in use. Safe to run more than once.
--   psql "$DATABASE_URL" -f db/flags.sql

create table if not exists reaction_flags (
  id           uuid primary key default gen_random_uuid(),
  reaction_id  text not null,                      -- an id from src/lib/reactions.json (the app checks it with findReaction)
  license_hash text not null,                      -- hex SHA-256 of the license key: who flagged, without the key
  reason       text not null check (reason in ('face', 'emotion', 'ai', 'quality', 'other')),
  note         text check (note is null or char_length(note) <= 300),  -- typed by the buyer, plain text, optional
  status       text not null default 'open' check (status in ('open', 'fixed', 'dismissed')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  resolved_at  timestamptz,                        -- when the owner marked it fixed or dismissed
  unique (reaction_id, license_hash)
);
create index if not exists reaction_flags_status on reaction_flags (status, reaction_id);
create index if not exists reaction_flags_license on reaction_flags (license_hash) where status = 'open';
