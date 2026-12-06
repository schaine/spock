-- Labour share of income (Indicator 9) for France and the European Union,
-- from AMECO (ticket #27, spec #15).
--
-- AMECO now lives on "Redisstat", the European Commission's copy of
-- Eurostat's dissemination platform (its own documentation, read on
-- 2026-12-06), with the same Statistics API. The adjusted wage share
-- (`ALCD2`) is in the chapter `AMECO_CHAPTER07-06`; the options pick one
-- value of each of its other dimensions, so each answer holds one Series.
-- Checked on the API on 2026-12-06: France from 1960, the European Union
-- from 1995, both up to 2028.
--
-- AMECO's latest years are the Commission's forecasts: the collector keeps
-- only years before the current one (decision 20), so a year's figure
-- arrives when the year is over, as a new value, once a year.
-- Decimals: AMECO gives 5 (64.54906); screens show 1, as the other
-- percentages (Eurostat's, the ECB's lending standards), to read alike.
update public.series set
  publisher_options = jsonb_build_object(
    'dataset', 'AMECO_CHAPTER07-06',
    'freq', 'A',
    'ref_area', publisher_options ->> 'country',
    'transformation', '1',
    'agg_method', '0',
    'unit', '0',
    'reference', '0'
  ),
  status = 'active',
  decimals = 1,
  usual_gap = interval '1 year'
where publisher_code = 'AMECO' and publisher_series_code = 'ALCD2';
