-- ECB Series (ticket #22, spec #15): bank lending standards (17) for France
-- and the member states using the euro, and the ECB's financial stress
-- index (18, new CISS) for the three Regions (decision 21).

-- 1. Coverage. The ECB's European Union figures cover only the member
--    states using the euro, not all 27, so screens must say so. Null means
--    the Series covers its whole Region.
alter table public.series add column coverage text,
  add constraint series_coverage_needs_region check (coverage is null or region_code is not null);

-- Their name said the same; it only tells apart Series of one Indicator and
-- Region, and each is the only one of its Indicator in the European Union.
update public.series set coverage = 'member states using the euro', name = null
where publisher_code = 'ECB' and region_code = 'EU';

-- Same as 20261129200000_series_names_and_periods.sql, with the coverage
-- after the Region: "Financial stress index, European Union (member states
-- using the euro)".
create or replace function public.label(p_series public.series)
returns text
language sql
stable
set search_path = ''
as $$
  select concat_ws(', ', i.name || coalesce(' (' || p_series.name || ')', ''),
    r.name || coalesce(' (' || p_series.coverage || ')', ''))
  from public.indicators i
  left join public.regions r on r.code = p_series.region_code
  where i.number = p_series.indicator_number;
$$;

-- 2. Every ECB Series is collected from tonight.
-- Decimals: the ECB sends every value at full precision, and its own
-- display setting (the DECIMALS note, read on 2026-11-30) is 4 for the
-- financial stress index; for lending standards it is 2 for France and 0 for
-- the member states using the euro, so both take 1, as the US Series from
-- FRED, to read alike.
-- Usual gap: lending standards come once a quarter. The financial stress
-- index has no fixed release day: the ECB's own release dates in November
-- 2026 (read on 2026-11-30) were 3, 9, 11, 12, 13, 17, 24, 25 and 26
-- November, gaps of up to a week, each bringing the last days up to a day
-- or two before. A usual gap of 5 days makes it late after 12.5 days
-- without a new value: a week's gap, or Christmas, is not reported.
update public.series set status = 'active',
  decimals = case publisher_series_code when 'CISS' then 4 else 1 end,
  usual_gap = case publisher_series_code when 'CISS' then interval '5 days' else interval '3 months' end
where publisher_code = 'ECB';

-- Same as 20261128140000_value_decimals.sql, except for values given at a
-- computer's full precision (more than 10 decimals, as the ECB gives every
-- value: 0.010021279089799977): sentences round them to the Series' usual
-- decimals ("0.0100"). Stored values stay exactly as given.
create or replace function public.format_value(p_value numeric, p_unit text, p_decimals integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when scale(p_value) < p_decimals or scale(p_value) > 10 then round(p_value, p_decimals)
    else p_value end::text
    || case p_unit when 'percent' then '%' else ' ' || p_unit end;
$$;

-- 3. One Update log line per day per Publisher for daily Series (spec #15,
--    story 39), so that financial stress does not fill the log: the night's
--    new values of all the ECB's daily Series share one line. That line
--    belongs to no single Series, so every line now lists the Series it is
--    about in `series_ids`, which Visitors filter by Region, Indicator or
--    Publisher. `series_id` stays filled for the lines of a single Series.
alter table public.update_log alter column series_id drop not null,
  add column series_ids bigint[];
update public.update_log set series_ids = array[series_id];
alter table public.update_log alter column series_ids set not null,
  add constraint update_log_series_ids_match check (
    (series_id is null and cardinality(series_ids) > 0) or series_ids = array[series_id]
  );
create index update_log_series_ids on public.update_log using gin (series_ids);

-- Lines of a single Series need not say it twice.
create function public.fill_update_log_series_ids()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.series_ids is null then
    new.series_ids := array[new.series_id];
  end if;
  return new;
end;
$$;

create trigger fill_series_ids before insert on public.update_log
for each row execute function public.fill_update_log_series_ids();

-- Adds a daily Series' new values (`[{series_id, period, value}]`) to its
-- Publisher's line of the day (Paris time), writing that line the first
-- time, and rewrites its sentence: "New values from ECB for 25 November
-- 2026: Financial stress index, United States: 0.0100 index (0 to 1); ...".
create function public.log_daily_new_values(p_publisher_code text, p_values jsonb, p_checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_line public.update_log;
  v_values jsonb;
  v_summary record;
begin
  select * into v_line
  from public.update_log
  where kind = 'new_value' and series_id is null and details ->> 'publisher' = p_publisher_code
    and (logged_at at time zone 'Europe/Paris')::date = (p_checked_at at time zone 'Europe/Paris')::date
  for update;

  v_values := coalesce(v_line.details -> 'values', '[]'::jsonb) || p_values;

  with given as (
    select (e ->> 'series_id')::bigint as series_id, (e ->> 'period')::date as period, (e ->> 'value')::numeric as value
    from jsonb_array_elements(v_values) e
  ),
  latest as (
    select distinct on (g.series_id) g.series_id, g.period, g.value,
      public.label(s) as label, s.frequency, s.unit, s.decimals
    from given g
    join public.series s on s.id = g.series_id
    order by g.series_id, g.period desc
  )
  select
    (select count(*) from given) as count,
    (select min(period) from given) as first,
    (select max(period) from given) as last,
    (select array_agg(series_id order by series_id) from latest) as series_ids,
    (select string_agg(format('%s: %s', label, public.format_value(value, unit, decimals)), '; '
      order by series_id) from latest) as values_only,
    (select string_agg(format('%s, %s: %s', label, public.format_period(period, frequency),
      public.format_value(value, unit, decimals)), '; ' order by series_id) from latest) as values_with_days,
    (select p.name from public.publishers p where p.code = p_publisher_code) as publisher
  into strict v_summary;

  v_line.sentence := case
    when v_summary.first = v_summary.last then
      format('New values from %s for %s: %s', v_summary.publisher,
        public.format_period(v_summary.first, 'daily'), v_summary.values_only)
    else
      format('%s new values from %s, %s to %s; latest: %s', v_summary.count, v_summary.publisher,
        public.format_period(v_summary.first, 'daily'), public.format_period(v_summary.last, 'daily'),
        v_summary.values_with_days)
  end;
  v_line.details := jsonb_build_object('publisher', p_publisher_code, 'count', v_summary.count,
    'first', v_summary.first, 'last', v_summary.last, 'values', v_values);

  if v_line.id is null then
    insert into public.update_log (logged_at, kind, series_id, series_ids, sentence, details)
    values (p_checked_at, 'new_value', null, v_summary.series_ids, v_line.sentence, v_line.details);
  else
    update public.update_log
    set series_ids = v_summary.series_ids, sentence = v_line.sentence, details = v_line.details
    where id = v_line.id;
  end if;
end;
$$;

revoke execute on function public.log_daily_new_values(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.log_daily_new_values(text, jsonb, timestamptz) to service_role;

-- Same as 20261129200000_series_names_and_periods.sql, except that a daily
-- Series' new values go to its Publisher's line of the day.
create or replace function public.record_successful_check(p_series_id bigint, p_values jsonb, p_checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_first_load boolean;
  v_series record;
  v_added jsonb;
begin
  v_first_load := not exists (select 1 from public.series_values where series_id = p_series_id);

  select s.frequency, s.unit, s.decimals, s.publisher_code, p.name as publisher, public.label(s) as label
  into strict v_series
  from public.series s
  join public.publishers p on p.code = s.publisher_code
  where s.id = p_series_id;

  update public.series_values set is_new = false where series_id = p_series_id and is_new;

  with added as (
    insert into public.series_values as v (series_id, period, value, is_new)
    select p_series_id, (o ->> 'period')::date, (o ->> 'value')::numeric, true
    from jsonb_array_elements(p_values) o
    on conflict (series_id, period) do nothing
    returning v.period, v.value
  ),
  history_line as (
    select format('History loaded: %s to %s',
        public.format_period(min(period), v_series.frequency),
        public.format_period(max(period), v_series.frequency)) as sentence,
      jsonb_build_object('first', min(period), 'last', max(period), 'count', count(*)) as details,
      min(period) as period
    from added
    where v_first_load
    having count(*) > 0
  ),
  new_value_lines as (
    select format('New value from %s: %s, %s: %s',
        v_series.publisher,
        v_series.label,
        public.format_period(period, v_series.frequency),
        public.format_value(value, v_series.unit, v_series.decimals)) as sentence,
      jsonb_build_object('period', period, 'value', value) as details,
      period
    from added
    where not v_first_load and v_series.frequency <> 'daily'
  ),
  logged as (
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    select p_checked_at, 'new_value', p_series_id, sentence, details
    from (select * from history_line union all select * from new_value_lines) lines
    order by period
  )
  select coalesce(jsonb_agg(jsonb_build_object('series_id', p_series_id, 'period', period, 'value', value)
      order by period), '[]'::jsonb)
  into v_added
  from added
  where v_series.frequency = 'daily' and not v_first_load;

  -- A daily Series' new values join its Publisher's one line of the day.
  if jsonb_array_length(v_added) > 0 then
    perform public.log_daily_new_values(v_series.publisher_code, v_added, p_checked_at);
  end if;

  -- Runs after the new values are stored, so they compare equal and only
  -- periods stored before tonight can count as Revisions.
  with incoming as (
    select (o ->> 'period')::date as period, (o ->> 'value')::numeric as value
    from jsonb_array_elements(p_values) o
  ),
  changes as (
    select i.period, v.value as old_value, i.value as new_value,
      jsonb_build_object('period', i.period, 'old_value', v.value, 'new_value', i.value) as change
    from incoming i
    join public.series_values v on v.series_id = p_series_id and v.period = i.period
    where v.value <> i.value
  ),
  replaced as (
    update public.series_values v
    set value = c.new_value, stored_at = p_checked_at
    from changes c
    where v.series_id = p_series_id and v.period = c.period
  ),
  -- Ties go to the earliest period, so the same answer always names the same month.
  largest as (
    select * from changes order by abs(new_value - old_value) desc, period limit 1
  ),
  summary as (
    select count(*) as count, min(period) as first, max(period) as last,
      jsonb_agg(change order by period) as changes
    from changes
  )
  -- One Revision gets its own line; several in one run share one grouped
  -- line, so a yearly re-estimate does not flood the Update log, and its
  -- details keep every change.
  insert into public.update_log (logged_at, kind, series_id, sentence, details)
  select p_checked_at, 'revision', p_series_id,
    case when s.count = 1 then
      format('Revision from %s: %s, %s: %s → %s',
        v_series.publisher,
        v_series.label,
        public.format_period(l.period, v_series.frequency),
        public.format_value(l.old_value, v_series.unit, v_series.decimals),
        public.format_value(l.new_value, v_series.unit, v_series.decimals))
    else
      format('%s Revisions from %s: %s, %s to %s; largest change: %s, %s → %s',
        s.count,
        v_series.publisher,
        v_series.label,
        public.format_period(s.first, v_series.frequency),
        public.format_period(s.last, v_series.frequency),
        public.format_period(l.period, v_series.frequency),
        public.format_value(l.old_value, v_series.unit, v_series.decimals),
        public.format_value(l.new_value, v_series.unit, v_series.decimals))
    end,
    case when s.count = 1 then
      l.change
    else
      jsonb_build_object('count', s.count, 'largest', l.change, 'changes', s.changes)
    end
  from summary s
  cross join largest l;

  -- A value given again is no longer withdrawn; if it changed, the Revision
  -- step above has already logged it.
  update public.series_values v
  set withdrawn_at = null
  where v.series_id = p_series_id and v.withdrawn_at is not null
    and exists (select 1 from jsonb_array_elements(p_values) o where (o ->> 'period')::date = v.period);

  with withdrawn as (
    update public.series_values v
    set withdrawn_at = p_checked_at
    where v.series_id = p_series_id and v.withdrawn_at is null
      and not exists (select 1 from jsonb_array_elements(p_values) o where (o ->> 'period')::date = v.period)
    returning v.period, v.value
  ),
  summary as (
    select count(*) as count, min(period) as first, max(period) as last, min(value) as value,
      jsonb_agg(jsonb_build_object('period', period, 'old_value', value, 'new_value', null)
        order by period) as changes
    from withdrawn
  )
  insert into public.update_log (logged_at, kind, series_id, sentence, details)
  select p_checked_at, 'revision', p_series_id,
    case when count = 1 then
      format('%s no longer gives a value for %s, %s; Spock keeps the last one it gave: %s',
        v_series.publisher, v_series.label,
        public.format_period(first, v_series.frequency),
        public.format_value(value, v_series.unit, v_series.decimals))
    else
      format('%s no longer gives %s values of %s, %s to %s; Spock keeps the last ones it gave',
        v_series.publisher, count, v_series.label,
        public.format_period(first, v_series.frequency),
        public.format_period(last, v_series.frequency))
    end,
    case when count = 1 then changes -> 0
    else jsonb_build_object('count', count, 'changes', changes)
    end
  from summary
  where count > 0;

  insert into public.series_checks as c
    (series_id, last_checked_at, last_success_at, last_new_value_at, consecutive_failed_nights, failing_since,
      last_error)
  values (p_series_id, p_checked_at, p_checked_at,
    -- Tonight's new values are the ones marked new.
    case when exists (select 1 from public.series_values where series_id = p_series_id and is_new)
      then p_checked_at end,
    0, null, null)
  on conflict (series_id) do update set
    last_checked_at = excluded.last_checked_at,
    last_new_value_at = coalesce(excluded.last_new_value_at, c.last_new_value_at),
    last_success_at = excluded.last_success_at,
    consecutive_failed_nights = 0,
    failing_since = null,
    last_error = null;

  perform public.update_series_problem(p_series_id, p_checked_at);
end;
$$;
