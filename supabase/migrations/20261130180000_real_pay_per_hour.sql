-- Real compensation per hour for France and the European Union (Indicator 8,
-- ticket #23), computed by Spock from Eurostat's figures (decisions 2 and 15
-- of docs/research/starter-indicators.md): compensation of employees ÷ hours
-- worked ÷ price of household consumption (current prices ÷ chain-linked
-- volumes). The nightly run computes it from its inputs' full histories every
-- night, so a new or revised input gives a new value or a Revision, logged
-- like any Series'.

-- Each input says which part of the formula it is, so the computation never
-- depends on the order of the list. The options were checked on Eurostat's
-- API on 2026-11-30: each picks exactly one series with values (France's
-- compensation is only given seasonally adjusted, `SA`, not `SCA`).
update public.series set
  computed_from = jsonb_build_array(
    jsonb_build_object('role', 'compensation', 'publisher', 'EUROSTAT', 'code', 'namq_10_a10',
      'options', jsonb_build_object('unit', 'CP_MEUR', 's_adj', case region_code when 'FR' then 'SA' else 'SCA' end,
        'nace_r2', 'TOTAL', 'na_item', 'D1', 'geo', publisher_options ->> 'geo')),
    jsonb_build_object('role', 'hours', 'publisher', 'EUROSTAT', 'code', 'namq_10_a10_e',
      'options', jsonb_build_object('unit', 'THS_HW', 's_adj', 'SCA', 'nace_r2', 'TOTAL', 'na_item', 'EMP_DC',
        'geo', publisher_options ->> 'geo')),
    jsonb_build_object('role', 'consumption_at_current_prices', 'publisher', 'EUROSTAT', 'code', 'namq_10_gdp',
      'options', jsonb_build_object('unit', 'CP_MEUR', 's_adj', 'SCA', 'na_item', 'P31_S14',
        'geo', publisher_options ->> 'geo')),
    jsonb_build_object('role', 'consumption_at_2020_prices', 'publisher', 'EUROSTAT', 'code', 'namq_10_gdp',
      'options', jsonb_build_object('unit', 'CLV20_MEUR', 's_adj', 'SCA', 'na_item', 'P31_S14',
        'geo', publisher_options ->> 'geo'))
  ),
  -- Compensation in euros ÷ hours ÷ a price level that is 1 in 2020 gives
  -- euros an hour at 2020 prices: a figure a Visitor can read as it is,
  -- without choosing a base year for an index.
  unit = 'euros per hour at 2020 prices',
  decimals = 2,
  usual_gap = interval '3 months',
  status = 'active'
where indicator_number = 8 and publisher_code = 'EUROSTAT'
  and publisher_series_code = 'real_compensation_per_hour';

-- Same as 20261130120000_ecb_series.sql, with "computed by Spock" after the
-- Series' name for a computed Series (spec #15, story 7), so the Update log,
-- problem issues and screens all say so: "Real compensation per hour
-- (computed by Spock), France", "Hyperscaler capital spending (all seven
-- companies, computed by Spock)".
create or replace function public.label(p_series public.series)
returns text
language sql
stable
set search_path = ''
as $$
  select concat_ws(', ',
    i.name || coalesce(' (' || nullif(concat_ws(', ', p_series.name,
      case when p_series.computed_from is not null then 'computed by Spock' end), '') || ')', ''),
    r.name || coalesce(' (' || p_series.coverage || ')', ''))
  from public.indicators i
  left join public.regions r on r.code = p_series.region_code
  where i.number = p_series.indicator_number;
$$;
