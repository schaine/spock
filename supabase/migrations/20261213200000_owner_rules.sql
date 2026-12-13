-- The Owner's rules for three young Indicators (ticket #123, spec #115,
-- ADR 0007). Until they have the minimum history (5 years and 20 values),
-- an Unusual value of these opens on the Owner's rule, and its sentence
-- says "rule set by the Owner":
-- - 22 Firms using AI: the share moves by more than 5 points over a year,
--   either way;
-- - 25 Revenue of AI model companies: lower than the quarter before;
-- - 26 Profit margin of AI model companies: crosses zero, either way.
alter table public.indicators add column owner_rule text
  check (owner_rule in ('moves_more_than_5_points_over_a_year', 'lower_than_the_quarter_before', 'crosses_zero'));
update public.indicators set owner_rule = 'moves_more_than_5_points_over_a_year' where number = 22;
update public.indicators set owner_rule = 'lower_than_the_quarter_before' where number = 25;
update public.indicators set owner_rule = 'crosses_zero' where number = 26;

-- The Series judged for firms using AI (22), one per Region, the total and
-- never an industry breakdown: the US share from the Census Bureau's survey,
-- every two weeks, averaged by month before it is judged, and the yearly
-- shares of France and the EU from Eurostat.
do $$
declare
  v_marked integer;
begin
  with marked as (
    update public.series set judged = true
    where indicator_number = 22 and name is null
    returning id
  )
  select count(*) into v_marked from marked;
  if v_marked <> 3 then
    raise exception 'Expected 3 judged Series for firms using AI, marked %', v_marked;
  end if;
end;
$$;
