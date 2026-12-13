-- Divergences: W1, W3, W5, W8 and W9 (ticket #125, spec #115, ADR 0007).
--
-- 1. How each Divergence's gap is measured (ADR 0007), the first side
--    against the second:
--    - W1: productivity (7) against real pay per hour (8), a ratio of
--      indexes (each side 100 at the first period both have);
--    - W3: output of the information industry (24) against its employment
--      (6), a ratio;
--    - W4: youth unemployment minus the overall rate, a difference in points
--      (ticket #124);
--    - W5: job openings per unemployed person; for the EU total, the vacancy
--      rate against the unemployment rate (a ratio);
--    - W8: productivity (7) of one Region against another, a ratio of
--      indexes, for each pair of Regions;
--    - W9: revenue of AI model companies (25) against hyperscaler spending
--      (20), a ratio.
--    A ratio is judged on its change over a year in per cent, a difference
--    in points on its change in points.
alter table public.watched_relationships drop constraint watched_relationships_gap_check;
alter table public.watched_relationships add constraint watched_relationships_gap_check
  check (gap in ('difference_in_points', 'ratio', 'ratio_of_indexes'));

-- How a Divergence's sentence names its gap, before the Region.
alter table public.watched_relationships add column gap_name text;

comment on column public.watched_relationships.gap is
  'How a Divergence''s gap is measured between its two sides: the first minus the second (difference in points), the first divided by the second (ratio), or the same with each side first made an index, 100 at the first period both have (ratio of indexes). Null for a Pattern.';
comment on column public.watched_relationships.gap_name is
  'How a Divergence''s sentence names its gap, followed by the Region (or Regions, or "worldwide").';

update public.watched_relationships set gap = 'ratio_of_indexes',
  gap_name = 'Productivity against real pay per hour' where number = 1;
update public.watched_relationships set gap = 'ratio',
  gap_name = 'Output of the information industry against its employment' where number = 3;
update public.watched_relationships set
  gap_name = 'Youth unemployment rate minus unemployment rate' where number = 4;
update public.watched_relationships set gap = 'ratio',
  gap_name = 'Job openings against unemployment' where number = 5;
update public.watched_relationships set gap = 'ratio_of_indexes', gap_name = 'Productivity' where number = 8;
update public.watched_relationships set gap = 'ratio',
  gap_name = 'Revenue of AI model companies against hyperscaler spending' where number = 9;

-- 2. The Series each Divergence compares, for each subject: a Region, a pair
--    of Regions (W8: the first Region against the compared one), or
--    worldwide (W9). Each side is one Series, or several added up period by
--    period (the revenue of each AI model company, as the Divergence chart
--    of the Signals dashboard draws it). A side faster than the other is
--    averaged over each period of the slower one (ADR 0007).
create table public.divergence_series (
  watched_relationship_number smallint not null references public.watched_relationships (number),
  -- Null for a worldwide Divergence (W9).
  region_code text references public.regions (code),
  -- W8 only: the Region compared with region_code.
  compared_region_code text references public.regions (code),
  -- 1: the side measured against 2.
  side smallint not null check (side in (1, 2)),
  series_id bigint not null references public.series (id),
  unique nulls not distinct (watched_relationship_number, region_code, compared_region_code, side, series_id)
);

do $$
declare
  v_added integer;
begin
  with compared (relationship, region_code, compared_region_code, side, indicator_number, series_region, name) as (
    values
      -- W1
      (1, 'US', null, 1, 7, 'US', null), (1, 'US', null, 2, 8, 'US', null),
      (1, 'FR', null, 1, 7, 'FR', null), (1, 'FR', null, 2, 8, 'FR', null),
      (1, 'EU', null, 1, 7, 'EU', null), (1, 'EU', null, 2, 8, 'EU', null),
      -- W3: the jobs of the industry whose output is compared.
      (3, 'US', null, 1, 24, 'US', null), (3, 'US', null, 2, 6, 'US', 'information'),
      (3, 'FR', null, 1, 24, 'FR', null), (3, 'FR', null, 2, 6, 'FR', 'information and communication'),
      (3, 'EU', null, 1, 24, 'EU', null), (3, 'EU', null, 2, 6, 'EU', 'information and communication'),
      -- W4, as ticket #124 compared it.
      (4, 'US', null, 1, 4, 'US', null), (4, 'US', null, 2, 1, 'US', null),
      (4, 'FR', null, 1, 4, 'FR', null), (4, 'FR', null, 2, 1, 'FR', null),
      (4, 'EU', null, 1, 4, 'EU', null), (4, 'EU', null, 2, 1, 'EU', null),
      -- W5: Eurostat counts the EU's job openings only as a rate.
      (5, 'US', null, 1, 3, 'US', null), (5, 'US', null, 2, 1, 'US', 'number of unemployed people'),
      (5, 'FR', null, 1, 3, 'FR', null), (5, 'FR', null, 2, 1, 'FR', 'number of unemployed people'),
      (5, 'EU', null, 1, 3, 'EU', 'vacancy rate'), (5, 'EU', null, 2, 1, 'EU', null),
      -- W8: each pair of Regions.
      (8, 'US', 'FR', 1, 7, 'US', null), (8, 'US', 'FR', 2, 7, 'FR', null),
      (8, 'US', 'EU', 1, 7, 'US', null), (8, 'US', 'EU', 2, 7, 'EU', null),
      (8, 'FR', 'EU', 1, 7, 'FR', null), (8, 'FR', 'EU', 2, 7, 'EU', null),
      -- W9: worldwide, every AI model company's revenue added up.
      (9, null, null, 1, 25, null, 'Anthropic'), (9, null, null, 1, 25, null, 'CoreWeave'),
      (9, null, null, 2, 20, null, 'all seven companies')
  ),
  added as (
    insert into public.divergence_series
      (watched_relationship_number, region_code, compared_region_code, side, series_id)
    select c.relationship, c.region_code, c.compared_region_code, c.side, s.id
    from compared c
    join public.series s on s.indicator_number = c.indicator_number
      and s.region_code is not distinct from c.series_region
      and s.name is not distinct from c.name
    returning series_id
  )
  select count(*) into v_added from added;
  -- One Series per line above: a name that matches nothing stops the migration.
  if v_added <> 33 then
    raise exception 'Expected 33 compared Series, added %', v_added;
  end if;
end;
$$;

alter table public.divergence_series enable row level security;
create policy "Anyone can read" on public.divergence_series for select using (true);
revoke insert, update, delete, truncate on public.divergence_series from anon, authenticated;

-- 3. W8's openings and check status name a pair of Regions: the first in
--    region_code, the one compared with it in compared_region_code.
alter table public.openings add column compared_region_code text references public.regions (code);
alter table public.check_status add column compared_region_code text references public.regions (code);

alter table public.openings drop constraint openings_kind_indicator_number_watched_relationship_number__key;
alter table public.openings add constraint openings_one_per_subject_and_period unique nulls not distinct
  (kind, indicator_number, watched_relationship_number, region_code, compared_region_code, opened_period);
alter table public.check_status drop constraint check_status_kind_indicator_number_watched_relationship_num_key;
alter table public.check_status add constraint check_status_one_per_subject unique nulls not distinct
  (kind, indicator_number, watched_relationship_number, region_code, compared_region_code);

comment on column public.openings.compared_region_code is
  'W8 only: the Region compared with region_code.';
comment on column public.check_status.compared_region_code is
  'W8 only: the Region compared with region_code.';

comment on column public.openings.based_on is
  'The releases it was based on: two in a row, or one for a yearly Series; for a daily or weekly Series, its monthly averages. Unusual value: period and value; for a change over a year, also the value a year earlier and the change, in points or per cent as its sentence says. Divergence: period, the two sides'' values (by Indicator number; by Region for W8), averaged over the period for a faster side, the gap, the gap a year earlier and the change.';
