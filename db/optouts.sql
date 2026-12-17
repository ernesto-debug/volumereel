-- People who asked for no more emails like the live call offer (the "stop" link in that email, POST /api/call/stop).
-- One row per address, lowercased. private/call-offer-email.mjs skips every address in here.
-- This is only about announcement emails: sign-in codes and purchase confirmations are still sent.
-- New table only: nothing in the existing tables is changed. Safe to run more than once.

create table if not exists email_optouts (
  id         serial primary key,
  email      text not null unique,          -- lowercased
  source     text not null default 'call-offer',
  created_at timestamptz not null default now()
);
