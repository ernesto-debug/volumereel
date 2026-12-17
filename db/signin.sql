-- VolumeReel sign-in codes. The email a buyer typed at Stripe checkout is the account:
-- they come back by asking for a 6-digit code at /signin (src/lib/signin.ts).
-- Additive only, safe to run more than once.
--   psql "$DATABASE_URL" -f db/signin.sql

-- One row per code that was sent. Nothing in a row can be used to sign in:
--   email_tag  HMAC-SHA256 of the lowercased email with a server secret (no address is stored here)
--   code_hash  HMAC-SHA256 of row id + email + code with the same secret (the code itself is never stored)
-- A code works once (used_at), for 10 minutes (expires_at), and dies after 5 wrong tries (attempts).
-- Asking for a new code sets used_at on every older live code of that email.
-- The license is the one the code will sign in to; a refund is checked again when the code is used.
create table if not exists login_codes (
  id          uuid primary key default gen_random_uuid(),
  email_tag   text not null,
  license_key text not null references licenses(key) on delete cascade,
  code_hash   text not null,
  attempts    integer not null default 0,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index if not exists login_codes_email on login_codes (email_tag, created_at desc);
create index if not exists login_codes_expires on login_codes (expires_at);
