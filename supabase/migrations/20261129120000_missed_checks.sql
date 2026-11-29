-- Missed checks and late Series (ticket #18, spec #15 stories 26 to 33).
-- A Series has a problem when its check failed 3 nights in a row ("failing"),
-- or when its next value was due (one usual gap after the last new value)
-- and has not come for more than 1.5 times its usual gap after that
-- ("late"); a Series whose next value simply isn't due yet has none. The
-- Update log says so once, in plain words; the technical error stays in
-- `last_error`, for the Owner and the alert issue (#19) only.

-- The usual time between two releases of the Series, from its frequency and
-- its Publisher's release pattern; set with each Series.
alter table public.series add column usual_gap interval;
-- FRED releases UNRATE once a month, on the first Friday or so.
update public.series set usual_gap = interval '1 month'
where publisher_code = 'FRED' and publisher_series_code = 'UNRATE';
alter table public.series alter column usual_gap set not null;

alter table public.series_checks
  -- When the last new value arrived (a period not stored before).
  add column last_new_value_at timestamptz,
  -- First check of the current run of failed nights; null after a success.
  add column failing_since timestamptz,
  -- The Series' current problem, if any.
  add column problem text check (problem in ('failing', 'late')),
  -- When the current problem started.
  add column problem_since timestamptz,
  -- Set while Visitors should read a "not updated since…" note.
  add column not_updated_since timestamptz;

-- Series already collected: their last new value is the latest new value
-- line in the Update log, so a Publisher already gone quiet is caught too.
update public.series_checks c
set last_new_value_at = (
  select max(l.logged_at) from public.update_log l where l.series_id = c.series_id and l.kind = 'new_value'
);

grant select (last_new_value_at, failing_since, problem, problem_since, not_updated_since)
  on public.series_checks to anon, authenticated;

-- Works out the Series' problem from its check status, writes an Update log
-- line when the problem starts, changes or ends, and sets the "not updated
-- since…" note. Called at the end of every check, in the same transaction.
create function public.update_series_problem(p_series_id bigint, p_checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_check public.series_checks;
  v_series record;
  v_problem text;
begin
  select * into strict v_check from public.series_checks where series_id = p_series_id for update;

  select s.frequency, s.usual_gap, p.name as publisher, concat_ws(', ', i.name, r.name) as label,
    (select max(v.period) from public.series_values v where v.series_id = s.id) as latest_period
  into strict v_series
  from public.series s
  join public.indicators i on i.number = s.indicator_number
  left join public.regions r on r.code = s.region_code
  join public.publishers p on p.code = s.publisher_code
  where s.id = p_series_id;

  -- A failure is the more urgent problem: it is reported even while late.
  v_problem := case
    when v_check.consecutive_failed_nights >= 3 then 'failing'
    -- Due one usual gap after the last new value; late 1.5 gaps after that.
    when p_checked_at > v_check.last_new_value_at + v_series.usual_gap + v_series.usual_gap * 1.5 then 'late'
  end;

  if v_problem is not distinct from v_check.problem then
    null; -- Already reported: one line per problem, not one per night.
  elsif v_problem = 'failing' then
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    values (p_checked_at, 'missed_check', p_series_id,
      format('Missed check: %s could not be read for %s, %s nights in a row',
        v_series.publisher, v_series.label, v_check.consecutive_failed_nights),
      jsonb_build_object('problem', 'failing', 'since', v_check.failing_since,
        'failed_nights', v_check.consecutive_failed_nights));
  elsif v_problem = 'late' then
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    values (p_checked_at, 'missed_check', p_series_id,
      format('Missed check: no new value from %s for %s since %s; the latest is %s',
        v_series.publisher, v_series.label,
        to_char(v_check.last_new_value_at at time zone 'Europe/Paris', 'FMDD FMMonth YYYY'),
        public.format_period(v_series.latest_period, v_series.frequency)),
      jsonb_build_object('problem', 'late', 'since', p_checked_at,
        'last_new_value_at', v_check.last_new_value_at));
  elsif v_problem is null then
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    values (p_checked_at, 'missed_check', p_series_id,
      format('Back to normal: %s, from %s', v_series.label, v_series.publisher),
      jsonb_build_object('problem', 'back_to_normal', 'ended', v_check.problem));
  end if;

  update public.series_checks
  set problem = v_problem,
    problem_since = case
      when v_problem is not distinct from v_check.problem then v_check.problem_since
      when v_problem = 'failing' then v_check.failing_since
      when v_problem = 'late' then p_checked_at
    end,
    -- A late Series is noted at once; a failing one after more than a week,
    -- since a short outage leaves its figure current.
    not_updated_since = case
      when v_problem = 'late' or p_checked_at > v_check.failing_since + interval '7 days'
        then v_check.last_new_value_at
    end
  where series_id = p_series_id;
end;
$$;

revoke execute on function public.update_series_problem(bigint, timestamptz) from public, anon, authenticated;
grant execute on function public.update_series_problem(bigint, timestamptz) to service_role;

-- Same as the first version (20261123230000_collection_tables.sql), plus
-- `failing_since` and the problem update at the end.
-- A night counts once: a failure within 12 hours of an earlier failure (the
-- 05:30 retry after the 23:30 run) adds no night.
create or replace function public.record_failed_check(p_series_id bigint, p_error text, p_checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.series_checks as c
    (series_id, last_checked_at, consecutive_failed_nights, failing_since, last_error)
  values (p_series_id, p_checked_at, 1, p_checked_at, p_error)
  on conflict (series_id) do update set
    consecutive_failed_nights = c.consecutive_failed_nights + case
      when c.last_checked_at > p_checked_at - interval '12 hours'
        and c.last_checked_at is distinct from c.last_success_at then 0
      else 1
    end,
    failing_since = coalesce(c.failing_since, p_checked_at),
    last_checked_at = p_checked_at,
    last_error = p_error;

  perform public.update_series_problem(p_series_id, p_checked_at);
end;
$$;

-- Same as 20261128140000_value_decimals.sql, plus `last_new_value_at` and
-- `failing_since` in the check status and the problem update at the end.
create or replace function public.record_successful_check(p_series_id bigint, p_values jsonb, p_checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_first_load boolean;
  v_series record;
begin
  v_first_load := not exists (select 1 from public.series_values where series_id = p_series_id);

  select s.frequency, s.unit, s.decimals, p.name as publisher,
    concat_ws(', ', i.name, r.name) as label -- "Unemployment rate, United States"
  into strict v_series
  from public.series s
  join public.indicators i on i.number = s.indicator_number
  left join public.regions r on r.code = s.region_code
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
    where not v_first_load
  )
  insert into public.update_log (logged_at, kind, series_id, sentence, details)
  select p_checked_at, 'new_value', p_series_id, sentence, details
  from (select * from history_line union all select * from new_value_lines) lines
  order by period;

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
