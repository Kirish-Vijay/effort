-- The 10pm horde, for every squad whose camps are open. 21:00 and 22:00 UTC, so one of the two is 10pm in the UK all year
-- (camp_api.ts nightJob: the other finds nothing to do). If a run is missed, opening the app catches up.
select cron.schedule('effort-camp-night', '1 21,22 * * *', $$
  select net.http_post(
    url := 'https://nfsogyreyownlchwdnff.supabase.co/functions/v1/effort/camp_night',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from public.app_config where key = 'cron_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
