-- Employment in AI-exposed occupations (Indicator 5) for the United States,
-- from BLS's yearly OEWS survey (ticket #32): office and administrative
-- support, customer service representatives, interpreters and translators,
-- and software developers, every May (one estimate a year before 2003).
--
-- BLS's data service gives only the survey's latest year, and BLS's website
-- refuses automated requests. The Owner chose to download BLS's yearly files
-- once (issue #139, option A, 2026-12-09): the collector gives the years
-- 1999 to 2025 read from them together with the service's latest year.

-- 1. A Publisher that gives only its latest period (BLS's data service for
--    the OEWS survey): an earlier period missing from its answer is not
--    withdrawn, so the Update log does not say every year that BLS "no
--    longer gives" last year's value.
alter table public.series
  add column latest_period_only boolean not null default false;

-- 2. Same as 20261130120000_ecb_series.sql, except that a Series whose
--    Publisher gives only its latest period never has values withdrawn.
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

  select s.frequency, s.unit, s.decimals, s.publisher_code, s.latest_period_only, p.name as publisher,
    public.label(s) as label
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
      -- A Publisher that gives only its latest period no longer giving an
      -- earlier one has withdrawn nothing.
      and not v_series.latest_period_only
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

-- 3. Where a Series' past years come from when its Publisher's data
--    service no longer gives them (for the Sources page, issue #84): BLS's
--    yearly files, downloaded once by the Owner.
alter table public.series
  add column past_years_from text references public.documents (code);

insert into public.documents (code, label, title, link) values
  ('bls_oews_files', 'from BLS''s yearly files', 'BLS''s yearly national OEWS files, 1999 to 2025',
    'https://www.bls.gov/oes/tables.htm');

-- 4. The four Series are collected from tonight. Values are whole numbers of
--    people; the usual gap is one year.
update public.series set status = 'active', decimals = 0, usual_gap = interval '1 year', latest_period_only = true,
  past_years_from = 'bls_oews_files'
where publisher_code = 'BLS' and publisher_series_code = 'OEWS';

-- 5. The Breaks of the four Series (ADR 0006), from BLS's history of the
--    survey (https://www.bls.gov/opub/hom/oews/history.htm) and its page on
--    the 2018 list of occupations (https://www.bls.gov/oes/soc_2018.htm),
--    read on 2026-12-09:
--    - 1999: BLS adopted its federal list of occupations (SOC). It is each
--      Series' first value, so it is left out: nothing comes before it.
--    - May 2010: BLS began moving to the 2010 list; May 2010 and May 2011
--      mix survey answers given under both lists. Software developers: BLS's
--      "computer software engineers" (15-1031, 15-1032) became "software
--      developers" (15-1132, 15-1133).
--    - May 2012: BLS's first estimates based only on the 2010 list.
--    - May 2019: BLS began moving to the 2018 list; May 2019 and May 2020 mix
--      both lists. Software developers are counted with software testers
--      (15-1256) in those two years.
--    - May 2021: BLS's first estimates based only on the 2018 list, and made
--      with a new estimation method (MB3). Software developers (15-1252)
--      without testers.
--    BLS gives no measured effect of these changes, so each label compares
--    the step at the Break with the Series' usual move (the median move from
--    one year to the next, 1999 to 2025): major from twice the usual move.
--      office and administrative support, usual move 186,640: 2010 step
--        -832,650 (major); 2012 -28,980 (minor); 2019 -2,300,740 (major);
--        2021 -248,980 (minor);
--      customer service representatives, usual move 73,385: 2010 -49,740,
--        2012 +86,930, 2019 +47,830, 2021 -46,180 (all minor);
--      interpreters and translators, usual move 2,035: 2010 +4,200 (major);
--        2012 +2,370 (minor); 2019 +1,730 (minor); 2021 -4,750 (major);
--      software developers, usual move 49,920: 2010 -2,500 (minor); 2012
--        +51,110 (minor); 2019 +98,380 (minor, 1.97 times); 2021 -112,620
--        (major).
with explanations (key, explanation) as (values
  ('soc_2010', 'BLS began moving to its 2010 list of occupations; its figures for 2010 and 2011 mix survey answers given under the old and new lists'),
  ('soc_2010_software', 'BLS began moving to its 2010 list of occupations, in which its two kinds of "computer software engineers" became two kinds of software developers; its figures for 2010 and 2011 mix survey answers given under the old and new lists'),
  ('soc_2010_only', 'BLS''s first figures based only on its 2010 list of occupations'),
  ('soc_2018', 'BLS began moving to its 2018 list of occupations; its figures for 2019 and 2020 mix survey answers given under the old and new lists'),
  ('soc_2018_software', 'BLS began moving to its 2018 list of occupations; in 2019 and 2020 software developers are counted together with software testers'),
  ('soc_2018_only', 'BLS''s first figures based only on its 2018 list of occupations, and made with a new estimation method'),
  ('soc_2018_only_software', 'BLS''s first figures based only on its 2018 list of occupations, and made with a new estimation method; software testers are no longer counted with software developers')
),
known (soc, period, importance, key) as (values
  ('43-0000', date '2010-01-01', 'major', 'soc_2010'),
  ('43-0000', '2012-01-01', 'minor', 'soc_2010_only'),
  ('43-0000', '2019-01-01', 'major', 'soc_2018'),
  ('43-0000', '2021-01-01', 'minor', 'soc_2018_only'),
  ('43-4051', '2010-01-01', 'minor', 'soc_2010'),
  ('43-4051', '2012-01-01', 'minor', 'soc_2010_only'),
  ('43-4051', '2019-01-01', 'minor', 'soc_2018'),
  ('43-4051', '2021-01-01', 'minor', 'soc_2018_only'),
  ('27-3091', '2010-01-01', 'major', 'soc_2010'),
  ('27-3091', '2012-01-01', 'minor', 'soc_2010_only'),
  ('27-3091', '2019-01-01', 'minor', 'soc_2018'),
  ('27-3091', '2021-01-01', 'major', 'soc_2018_only'),
  ('15-1252', '2010-01-01', 'minor', 'soc_2010_software'),
  ('15-1252', '2012-01-01', 'minor', 'soc_2010_only'),
  ('15-1252', '2019-01-01', 'minor', 'soc_2018_software'),
  ('15-1252', '2021-01-01', 'major', 'soc_2018_only_software')
)
insert into public.breaks (series_id, period, importance, explanation)
select s.id, k.period, k.importance, e.explanation
from known k
join explanations e on e.key = k.key
join public.series s on s.publisher_code = 'BLS' and s.publisher_series_code = 'OEWS'
  and s.publisher_options ->> 'soc' = k.soc;
