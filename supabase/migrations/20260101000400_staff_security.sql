-- Staff security: till PINs (hashed, with lockout) and server-side idle tracking.
-- Both tables are written only by the API with the service role. RLS is on with no policies, so
-- anon / authenticated clients can never read or write them.

create table if not exists staff_pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,
  pin_salt text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists staff_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen timestamptz not null default now()
);

alter table staff_pins enable row level security;
alter table staff_activity enable row level security;
revoke all on staff_pins, staff_activity from anon, authenticated;
