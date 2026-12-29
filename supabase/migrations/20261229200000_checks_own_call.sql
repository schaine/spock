-- The checks (spec #115, ADR 0007) get their own Edge Function call, ten
-- minutes after each collection. Run at the end of the collection, both
-- shared the limits of one Edge Function run (2 s of computing, 150 s in all
-- on Supabase's free plan), and the evening run of 2026-12-14 stopped before
-- its last Patterns.

-- 1. Every value the checks judge, one row per Series, so that they read the
--    whole history in one request instead of a page of 1,000 values at a
--    time.
create view public.values_to_judge with (security_invoker = true) as
select v.series_id,
  array_agg(v.period order by v.period) as periods,
  array_agg(v.value order by v.period) as figures
from public.values_shown v
where v.series_id in (
  select s.id from public.series s where s.judged
  union
  select d.series_id from public.divergence_series d
)
group by v.series_id;

comment on view public.values_to_judge is
  'For the nightly checks only: each judged or compared Series'' values, oldest first.';

revoke all on public.values_to_judge from anon, authenticated;
grant select on public.values_to_judge to service_role;

-- 2. The call, as `call_nightly_collection` (20261123230200) makes its own.
create function public.call_nightly_checks()
returns void
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/check',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$$;

revoke execute on function public.call_nightly_checks() from public, anon, authenticated;

-- 3. Ten minutes after each collection, which is stopped after 2.5 minutes at
--    most. Both possible UTC times, as for the collection: the function
--    keeps only the call that falls at 23:40 or 05:40 in Paris.
select cron.schedule('nightly-checks', '40 21,22 * * *', 'select public.call_nightly_checks()');
select cron.schedule('nightly-checks-retry', '40 3,4 * * *', 'select public.call_nightly_checks()');
