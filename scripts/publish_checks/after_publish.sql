-- Fails the publish run if what the migrations should have created is not
-- in the Spock project: the collection tables, the 26 Indicators, the 26
-- FRED, 73 Eurostat (plus the 2 Series of real pay per hour Spock computes
-- from Eurostat's figures), 5 ECB and 8 SEC Series collected every night (the
-- seven hyperscalers and their total), the two industries, the hyperscaler
-- quarters' status and the four Cron jobs of the nightly collection and checks.
do $$
declare
  missing text[] := '{}';
  table_name text;
  job_name text;
begin
  foreach table_name in array array[
    'regions', 'publishers', 'indicators', 'series',
    'series_values', 'series_checks', 'update_log', 'industries', 'industry_nace_codes'
  ] loop
    if to_regclass('public.' || table_name) is null then
      missing := missing || ('table ' || table_name);
    end if;
  end loop;
  if to_regclass('public.hyperscaler_quarters') is null then
    missing := missing || 'view hyperscaler_quarters'::text;
  end if;

  -- Nested: Postgres reads the whole condition at once, so the table must
  -- be known to exist before the second test mentions it.
  if to_regclass('public.series') is not null then
    if not exists (select 1 from public.series where publisher_series_code = 'UNRATE') then
      missing := missing || 'Series UNRATE'::text;
    end if;
    if (select count(*) from public.indicators) <> 26 then
      missing := missing || 'some of the 26 Indicators'::text;
    end if;
    if (select count(*) from public.series where publisher_code = 'FRED' and status = 'active') <> 26 then
      missing := missing || 'some of the 26 FRED Series'::text;
    end if;
    if (select count(*) from public.series
        where publisher_code = 'EUROSTAT' and status = 'active' and computed_from is null) <> 73 then
      missing := missing || 'some of the 73 Eurostat Series'::text;
    end if;
    if (select count(*) from public.series
        where publisher_code = 'EUROSTAT' and status = 'active' and computed_from is not null) <> 2 then
      missing := missing || 'some of the 2 Series of real pay per hour'::text;
    end if;
    if (select count(*) from public.series where publisher_code = 'ECB' and status = 'active') <> 5 then
      missing := missing || 'some of the 5 ECB Series'::text;
    end if;
    if (select count(*) from public.series where publisher_code = 'SEC' and indicator_number = 20 and status = 'active')
      <> 8 then
      missing := missing || 'some of the 8 SEC Series of hyperscaler capital spending'::text;
    end if;
  end if;

  if to_regclass('cron.job') is null then
    missing := missing || 'Supabase Cron'::text;
  else
    foreach job_name in array array[
      'nightly-collection', 'nightly-collection-retry', 'nightly-checks', 'nightly-checks-retry'
    ] loop
      if not exists (select 1 from cron.job where jobname = job_name and active) then
        missing := missing || ('Cron job ' || job_name);
      end if;
    end loop;
  end if;

  if cardinality(missing) > 0 then
    raise exception 'Publish incomplete, missing in the Spock project: %', array_to_string(missing, ', ');
  end if;
end
$$;
