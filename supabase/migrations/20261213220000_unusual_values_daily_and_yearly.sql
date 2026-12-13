-- Unusual values for daily, weekly and yearly Series (ticket #122, spec
-- #115, ADR 0007). A daily or weekly Series is averaged by month before it
-- is judged, then follows the monthly rules; a yearly Series opens and ends
-- on a single release, and its sentence adds "Based on a single yearly
-- figure." No weekly Series is collected yet.
--
-- The Series judged, one per Indicator and Region, as in
-- 20261213120000_unusual_values_every_indicator.sql: the faster Series of an
-- Indicator collected twice (so not the yearly ICT equipment of 21, judged
-- each quarter), and, where an Indicator has no total, the first Series in
-- the research note's order (office and administrative support in the US,
-- general and keyboard clerks in France and the EU, for 5). Each is named by
-- Indicator, Region and name (null for a Series with no name).
do $$
declare
  v_marked integer;
begin
  with judged (indicator_number, region_code, name) as (
    values
      (5, 'US', 'office and administrative support'), (5, 'FR', 'general and keyboard clerks'),
      (5, 'EU', 'general and keyboard clerks'),
      (9, 'FR', null), (9, 'EU', null),
      (10, 'US', null), (10, 'FR', null), (10, 'EU', null),
      (18, 'US', null), (18, 'FR', null), (18, 'EU', null),
      (19, 'FR', null), (19, 'EU', null)
  ),
  marked as (
    update public.series s set judged = true
    from judged j
    where s.indicator_number = j.indicator_number
      and s.region_code is not distinct from j.region_code
      and s.name is not distinct from j.name
    returning s.id
  )
  select count(*) into v_marked from marked;
  -- One Series per line above: a name that matches nothing stops the migration.
  if v_marked <> 13 then
    raise exception 'Expected 13 judged Series, marked %', v_marked;
  end if;
end;
$$;

comment on column public.openings.based_on is
  'The releases it was based on: two in a row, or one for a yearly Series; for a daily or weekly Series, its monthly averages. Unusual value: period and value; for a change over a year, also the value a year earlier and the change, in points or per cent as its sentence says. Divergence: period, values (by Indicator number), gap, gap a year earlier and change.';
