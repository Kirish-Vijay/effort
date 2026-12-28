-- Last Light: camps, the nightly horde, raids on copies of friends' camps, and closed weeks. Only the effort function
-- touches these (row security on, no policies). Nothing changes for a squad until groups.camp_from is set.
alter table public.groups add column if not exists camp_from date; -- the Monday this squad's camps open; null is the old game
create table if not exists public.camps (
  player_id uuid primary key references public.players(id) on delete cascade,
  hq int not null default 1 check (hq between 1 and 8), n int not null default 1, b jsonb not null,
  v int not null default 1, -- goes up with every change, so two phones can't overwrite each other
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.camp_nights (
  player_id uuid not null references public.players(id) on delete cascade,
  day date not null, o jsonb not null, -- everything the battle needs, camp included, so the replay can't drift
  kept int not null check (kept between 0 and 100), hq bool not null, res jsonb not null, pay int not null default 0,
  seen_at timestamptz, at timestamptz not null default now(), primary key (player_id, day)
);
create table if not exists public.camp_raids (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  target text not null, target_name text not null, -- a player's id, or "camp-1" for a made-up one
  week date not null, slot int not null check (slot between 1 and 3),
  o jsonb not null, stars int not null check (stars between 0 and 3), res jsonb not null, at timestamptz not null default now(),
  unique (player_id, week, target), unique (player_id, week, slot)
);
create index if not exists camp_raids_target on public.camp_raids (target, at desc);
create table if not exists public.camp_weeks (
  group_id uuid not null references public.groups(id) on delete cascade,
  week date not null, rows jsonb not null, closed_at timestamptz not null default now(), primary key (group_id, week)
);
alter table public.camps enable row level security; alter table public.camp_nights enable row level security;
alter table public.camp_raids enable row level security; alter table public.camp_weeks enable row level security;
revoke all on public.camps, public.camp_nights, public.camp_raids, public.camp_weeks from anon, authenticated;
grant select, insert, update, delete on public.camps, public.camp_nights, public.camp_raids, public.camp_weeks to service_role; -- newer Supabase projects don't do this by themselves

-- One change to a camp and its price, together or not at all. Same lock as spend(), so the shop and the camp can't both
-- spend the same Efforts. Returns the new balance, or -1 not enough, -3 the camp changed on another phone.
create or replace function public.camp_save(p_player uuid, p_v int, p_hq int, p_n int, p_b jsonb, p_cost int, p_note text)
returns bigint language plpgsql set search_path = public as $$
declare bal bigint; cur int;
begin
  perform pg_advisory_xact_lock(hashtext(p_player::text));
  select v into cur from camps where player_id = p_player for update;
  if cur is distinct from p_v then return -3; end if;
  select coalesce(sum(amount), 0) into bal from ledger where player_id = p_player;
  if p_cost > 0 and bal < p_cost then return -1; end if;
  if p_cost <> 0 then insert into ledger (player_id, kind, ref, amount, note) values (p_player, 'camp', 'v' || (p_v + 1), -p_cost, p_note); end if;
  update camps set hq = p_hq, n = p_n, b = p_b, v = p_v + 1, updated_at = now() where player_id = p_player;
  return bal - p_cost;
end $$;
-- Opens a camp once. What they had carries over up to p_keep, plus p_start. Returns true if it opened now.
create or replace function public.camp_open(p_player uuid, p_b jsonb, p_keep int, p_start int)
returns boolean language plpgsql set search_path = public as $$
declare bal bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_player::text));
  if exists (select 1 from camps where player_id = p_player) then return false; end if;
  select coalesce(sum(amount), 0) into bal from ledger where player_id = p_player;
  insert into ledger (player_id, kind, ref, amount, note) values (p_player, 'camp-start', 'start', greatest(0, least(bal, p_keep)) + p_start - bal, 'Your camp opens')
    on conflict (player_id, kind, ref) do nothing;
  insert into camps (player_id, b) values (p_player, p_b);
  return true;
end $$;
revoke execute on function public.camp_save(uuid, int, int, int, jsonb, int, text), public.camp_open(uuid, jsonb, int, int) from public, anon, authenticated;
grant execute on function public.camp_save(uuid, int, int, int, jsonb, int, text), public.camp_open(uuid, jsonb, int, int) to service_role;
