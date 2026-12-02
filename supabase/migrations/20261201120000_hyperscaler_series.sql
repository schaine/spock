-- Hyperscaler capital spending (Indicator 20, ticket #25, spec #15 stories
-- 12 to 14 and 17): each company's purchases of property and equipment from
-- its filings to the SEC, and their total, computed by Spock.

-- 1. The total's inputs say which company each is, so the computation never
--    depends on the order of the list.
--    Each company is found by its CIK (docs/research/starter-indicators.md).
update public.series t set computed_from = (
  select jsonb_agg(i || jsonb_build_object('role', case i -> 'options' ->> 'cik'
      when '789019' then 'microsoft'
      when '1652044' then 'alphabet'
      when '1018724' then 'amazon'
      when '1326801' then 'meta'
      when '1341439' then 'oracle'
      when '1769628' then 'coreweave'
      when '1045810' then 'nvidia'
    end) order by k)
  from jsonb_array_elements(t.computed_from) with ordinality as e (i, k)
)
where t.indicator_number = 20 and t.publisher_series_code = 'hyperscaler_total';

-- 2. Every hyperscaler Series is collected from tonight. Decimals: the
--    companies file whole millions (CoreWeave's earliest filings, whole
--    thousands: those values keep their decimals in sentences). Usual gap:
--    one quarter, as each company files once a quarter.
update public.series set status = 'active', decimals = 0, usual_gap = interval '3 months'
where indicator_number = 20 and publisher_code = 'SEC';

-- 3. How many companies have reported each calendar quarter (decision 24):
--    the total exists only once all seven have, and until then a Visitor
--    reads "4 of 7 reported". Quarters before a company filed with the SEC
--    (CoreWeave, 2024) stay short of seven.
create view public.hyperscaler_quarters with (security_invoker = true) as
with total as (
  select id, computed_from from public.series
  where indicator_number = 20 and publisher_series_code = 'hyperscaler_total'
),
companies as (
  select c.id
  from total t
  cross join jsonb_array_elements(t.computed_from) i
  join public.series c on c.publisher_code = i ->> 'publisher' and c.publisher_series_code = i ->> 'code'
    and c.publisher_options = i -> 'options'
),
reported as (
  select v.period, count(*)::integer as companies_reported
  from public.series_values v
  where v.series_id in (select id from companies)
  group by v.period
)
select r.period,
  r.companies_reported,
  (select count(*) from companies)::integer as companies,
  format('%s of %s reported', r.companies_reported, (select count(*) from companies)) as status,
  -- Null until all have reported.
  v.value as total
from reported r
left join public.series_values v on v.series_id = (select id from total) and v.period = r.period;

-- Read-only for Visitors (ADR 0002).
revoke all on public.hyperscaler_quarters from anon, authenticated;
grant select on public.hyperscaler_quarters to anon, authenticated;
