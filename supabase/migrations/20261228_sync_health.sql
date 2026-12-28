-- What each phone last said about its own syncing (app version, battery and background permissions, last error), so a
-- phone that goes quiet can be explained. Written by the effort function's /days route; read only by the server.
alter table public.players add column if not exists sync_info jsonb;
comment on column public.players.sync_info is 'Last sync report from the phone: app version, background/battery permissions, last error. No health data.';
