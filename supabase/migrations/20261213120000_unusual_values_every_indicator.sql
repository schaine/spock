-- Unusual values for every monthly and quarterly Indicator (ticket #118,
-- spec #115, ADR 0007).

-- 1. What the checks judge of each Indicator: its change over a year, or its
--    level for the four "temperature readings" (ADR 0007): unemployment
--    fears (14), bank lending standards (17), the financial stress index (18)
--    and the profit margin of AI model companies (26).
alter table public.indicators add column judged_on text not null default 'change'
  check (judged_on in ('change', 'level'));
update public.indicators set judged_on = 'level' where number in (14, 17, 18, 26);

-- 2. The Series judged, one per Indicator and Region (ADR 0007): the faster
--    Series of an Indicator collected at two frequencies (12, 15, 16, 21),
--    the total and never an industry breakdown, and the worldwide Series of
--    20, 25 and 26 once, for every Region. Yearly, weekly and daily Series
--    come with #122. Where an Indicator has no total, the Series judged is
--    the one its card on the Data dashboard draws: the first in the research
--    note's order (information for 6, information processing equipment for
--    21 in the US, Anthropic for 25 and 26). For 14, the Series judged is
--    unemployment expectations, the "unemployment fears" of ADR 0007.
--    Each is named by Indicator, Region and name (null for a Series with no
--    name), as Visitors read them.
do $$
declare
  v_marked integer;
begin
  with judged (indicator_number, region_code, name) as (
  values
    (1, 'US', null), (1, 'FR', null), (1, 'EU', null),
    (2, 'US', null), (2, 'FR', null), (2, 'EU', null),
    (3, 'US', null), (3, 'FR', null), (3, 'EU', 'vacancy rate'),
    (4, 'US', null), (4, 'FR', null), (4, 'EU', null),
    (6, 'US', 'information'), (6, 'FR', 'information and communication'),
    (6, 'EU', 'information and communication'),
    (7, 'US', null), (7, 'FR', null), (7, 'EU', null),
    (8, 'US', null), (8, 'FR', null), (8, 'EU', null),
    (9, 'US', null),
    (11, 'US', null), (11, 'FR', null), (11, 'EU', null),
    (12, 'US', 'monthly'), (12, 'FR', null), (12, 'EU', null),
    (13, 'US', null), (13, 'FR', null), (13, 'EU', null),
    (14, 'US', 'unemployment expectations'), (14, 'FR', 'unemployment expectations'),
    (14, 'EU', 'unemployment expectations'),
    (15, 'US', null), (15, 'FR', 'monthly'), (15, 'EU', 'monthly'),
    (16, 'US', null), (16, 'FR', 'monthly'), (16, 'EU', 'monthly'),
    (17, 'US', null), (17, 'FR', null), (17, 'EU', null),
    (19, 'US', null),
    (20, null, 'all seven companies'),
    (21, 'US', 'information processing equipment'), (21, 'FR', 'intellectual property products'),
    (21, 'EU', 'intellectual property products'),
    (23, 'US', null),
    (24, 'US', null), (24, 'FR', null), (24, 'EU', null),
    (25, null, 'Anthropic'),
    (26, null, 'Anthropic')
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
  if v_marked <> 54 then
    raise exception 'Expected 54 judged Series, marked %', v_marked;
  end if;
end;
$$;

-- 3. What an opening was based on, now that some are judged on their level.
comment on column public.openings.based_on is
  'The two releases it was based on: period and value; for a change over a year, also the value a year earlier and the change, in points or per cent as its sentence says.';
