-- VolumeReel API keys and rate limits. Additive only, safe to run more than once.
--   psql "$DATABASE_URL" -f db/api.sql

-- A key belongs to a license. Only the SHA-256 of the key is stored: the full key
-- is shown once, when it is made. A key works only while revoked_at is null AND its
-- license is active (the lookup joins on licenses.status), so a refund kills every key.
create table if not exists api_keys (
  id           uuid primary key default gen_random_uuid(),
  license_key  text not null references licenses(key) on delete cascade,
  name         text not null,
  prefix       text not null,                 -- "vrk_live_" + first 6 characters, for display only
  key_hash     text not null unique,          -- hex SHA-256 of the full key
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
create index if not exists api_keys_license on api_keys (license_key) where revoked_at is null;

-- Fixed-window counters (src/lib/security/ratelimit.ts). One row per bucket per window;
-- old rows are deleted by the app now and then.
create table if not exists rate_limits (
  bucket       text not null,
  window_start timestamptz not null,
  count        integer not null default 0,
  primary key (bucket, window_start)
);
create index if not exists rate_limits_window on rate_limits (window_start);
