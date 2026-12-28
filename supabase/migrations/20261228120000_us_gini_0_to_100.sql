-- US income inequality (Indicator 10) on the 0-to-100 scale of France's and
-- the EU's, so the three Regions share one unit and the Data dashboard shows
-- their real values (ADR 0008, issue #132). FRED publishes GINIALLRH from 0
-- to 1 with three decimals (0.490): times 100, it reads with one (49.0).
-- The collector multiplies what it reads by `multiplied_by`, and the Sources
-- page says so.
update public.series set
  publisher_options = publisher_options || '{"multiplied_by": 100}'::jsonb,
  unit = 'Gini coefficient (0 to 100)',
  decimals = 1
where publisher_code = 'FRED' and publisher_series_code = 'GINIALLRH';

-- The values already stored change scale with the unit: not a Revision, since
-- the Publisher corrected nothing. trim_scale drops the zeros a product adds
-- (48.500), which sentences would show. No Update log sentence has given one yet.
update public.series_values v set value = trim_scale(v.value * 100)
from public.series s
where s.id = v.series_id and s.publisher_code = 'FRED' and s.publisher_series_code = 'GINIALLRH';

-- The figures past Unusual values were based on follow. Their changes and
-- sentences are in per cent, which the scale does not alter.
update public.openings o set based_on = (
  select jsonb_agg(e || jsonb_build_object(
      'value', trim_scale((e ->> 'value')::numeric * 100),
      'value_a_year_earlier', trim_scale((e ->> 'value_a_year_earlier')::numeric * 100)
    ) order by k)
  from jsonb_array_elements(o.based_on) with ordinality as t (e, k)
)
where o.kind = 'unusual_value' and o.indicator_number = 10 and o.region_code = 'US'
  and jsonb_array_length(o.based_on) > 0;
