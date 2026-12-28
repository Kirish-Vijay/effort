-- Private fitness data. Only the effort function reads these tables (row security on, no policies), only for the player
-- they belong to. Nothing is saved without consent, and one tap deletes it.
create table if not exists public.body_stats (
  player_id uuid primary key references public.players(id) on delete cascade,
  height_cm int not null check (height_cm between 100 and 230),
  weight_kg numeric(4,1) not null check (weight_kg between 30 and 250),
  consent_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.health_days (
  player_id uuid not null references public.players(id) on delete cascade,
  day date not null,
  m jsonb not null default '{}',   -- see HEALTH in functions/effort/fitness.ts
  hours jsonb,                     -- 24 step counts, midnight first
  updated_at timestamptz not null default now(),
  primary key (player_id, day)
);
alter table public.players add column if not exists health_ok timestamptz; -- when they said yes to health data; null is no
alter table public.players add column if not exists lean_at timestamptz;   -- when height and weight last changed their class
alter table public.body_stats enable row level security;
alter table public.health_days enable row level security;
revoke all on public.body_stats, public.health_days from anon, authenticated;
grant select, insert, update, delete on public.body_stats, public.health_days to service_role; -- newer Supabase projects don't do this by themselves
comment on table public.body_stats is 'Height and weight, private to the player. UK GDPR special category: explicit consent, deletable.';
comment on table public.health_days is 'Daily health readings from Health Connect, private to the player. Explicit consent (players.health_ok), deletable.';
