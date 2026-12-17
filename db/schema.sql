-- OpReels schema. Formats are short videos that went viral promoting an app;
-- every format points at its app, and apps carry their niche and revenue.
create extension if not exists pg_trgm;

create table if not exists apps (
  id             serial primary key,
  name           text not null unique,
  slug           text not null unique,
  icon_url       text,
  store_url      text,
  store_id       bigint,
  niche          text,
  revenue_month  integer,          -- USD per month, from AppKittie
  downloads_month integer,
  rating         numeric(3,2),
  reviews        integer,
  developer      text,
  checked_at     timestamptz,
  format_count   integer not null default 0,
  top_views      bigint not null default 0
);
create index if not exists apps_niche on apps (niche);
create index if not exists apps_revenue on apps (revenue_month desc nulls last);

create table if not exists formats (
  id            uuid primary key,
  hook          text not null default '',
  video_url     text,
  download_url  text,
  cover_url     text,
  views         bigint not null default 0,
  likes         bigint not null default 0,
  shares        bigint not null default 0,
  outlier       numeric,
  duration_sec  integer,
  platform      text,
  creator       text,
  app_id        integer references apps(id) on delete set null,
  category      text,
  posted_at     date,
  created_at    timestamptz not null default now()
);
create index if not exists formats_views on formats (views desc);
create index if not exists formats_app on formats (app_id, views desc);
create index if not exists formats_category on formats (category, views desc);
create index if not exists formats_posted on formats (posted_at desc nulls last);
create index if not exists formats_hook_trgm on formats using gin (hook gin_trgm_ops);
