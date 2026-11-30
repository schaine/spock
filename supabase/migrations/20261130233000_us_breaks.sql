-- The known Breaks of the collected US Series (ticket #65), as
-- 20261130220000_breaks.sql did for Eurostat's. FRED republishes these
-- Series without notes on Breaks; the dates and reasons come from the
-- Census Bureau and BLS, who run the surveys behind them (see the pull
-- request of ticket #65 for the reference behind each one):
-- - the Current Population Survey's technical paper 77 (Census Bureau and
--   BLS, 2019) for the unemployment Series;
-- - the footnotes of the Census Bureau's table H-4 for income inequality.
-- A Series is found by its Publisher's code, because ids differ between
-- databases. Label: "major" when the step at the Break is at least twice
-- the Series' usual move from one period to the next (the median), so a
-- chart reader could take it for a real change; "minor" otherwise. A Break
-- on a Series' first value is left out.
with explanations (key, explanation) as (values
  ('cps_redesign_1994', 'From this month, the survey asks its questions with a new computer-based questionnaire and tighter definitions (the 1994 redesign of the Current Population Survey)'),
  ('cps_migration_1997_1999', 'From this month, the survey''s figures are weighted to new population estimates that use new information on immigration and emigration'),
  ('cps_population_2003', 'From this month, the survey''s figures include a large rise in the population estimates, added in full to this month'),
  ('cps_migration_2004', 'From this month, the survey''s figures are weighted to lower population estimates that use new information on immigration since 2000'),
  ('cps_census_2012', 'From this month, the survey''s figures are weighted to population estimates based on the 2010 Census; earlier figures were not recomputed'),
  ('cps_industries_2009', 'From this month, the survey sorts jobs with a new version of its industry classification; the changes were minor and earlier figures were not recomputed'),
  ('asec_1971', 'From this year, the Census Bureau''s income survey uses a sample design and population estimates based on the 1970 Census'),
  ('asec_1972', 'From this year, the income survey''s sample design based on the 1970 Census is fully in place'),
  ('asec_1974', 'From this year, the income survey uses a new processing system and asks 11 income questions'),
  ('asec_1979', 'From this year, the income survey uses population estimates based on the 1980 Census and records more sources of income'),
  ('asec_1984', 'From this year, the income survey weights its answers to the Hispanic population and begins a sample design based on the 1980 Census'),
  ('asec_1985', 'From this year, the income survey records higher earnings amounts, and its sample design based on the 1980 Census is fully in place'),
  ('asec_1987', 'From this year, the income survey uses a new processing system'),
  ('asec_1992', 'From this year, the income survey uses population estimates based on the 1990 Census'),
  ('asec_1993', 'From this year, the income survey interviews by computer instead of on paper, and records much higher income amounts'),
  ('asec_1994', 'From this year, the income survey uses a sample design based on the 1990 Census'),
  ('asec_1995', 'From this year, the income survey''s 1990 Census sample design is fully in place, with 7,000 fewer households'),
  ('asec_1999', 'From this year, the income survey uses population estimates based on the 2000 Census'),
  ('asec_2000', 'From this year, the income survey''s sample is 28,000 households larger'),
  ('asec_2009', 'From this year, the top income bracket used to compute the index is $250,000 or more, instead of $100,000 or more'),
  ('asec_2010', 'From this year, the income survey uses population estimates based on the 2010 Census'),
  ('asec_2013', 'From this year, the income survey asks redesigned income questions'),
  ('asec_2017', 'From this year, the income survey uses a new data processing system'),
  ('asec_2020', 'From this year, the income survey uses population estimates based on the 2020 Census'),
  ('asec_2024', 'From this year, the income survey uses the Census Bureau''s newer series of population estimates (Vintage 2025)')
),
known (code, period, importance, key) as (values
  -- Unemployment rate (Indicator 1): step 6.5 → 6.6 (1.0×).
  ('UNRATE', date '1994-01-01', 'minor', 'cps_redesign_1994'),
  -- Youth unemployment rate (Indicator 4): 12.5 → 13.4 (3.0×).
  ('LNS14024887', '1994-01-01', 'major', 'cps_redesign_1994'),
  -- Number of unemployed people (Indicator 1), in thousands. Only this level
  -- Series gets the new population estimates: technical paper 77 says they
  -- left unemployment rates "not substantially affected" (2003) or with
  -- "little or no effect" (2004), so a step in a rate that month is the
  -- economy, not the method.
  ('UNEMPLOY', '1994-01-01', 'minor', 'cps_redesign_1994'),   -- 8477 → 8630 (1.3×)
  ('UNEMPLOY', '1997-01-01', 'minor', 'cps_migration_1997_1999'), -- 7253 → 7158 (0.8×)
  ('UNEMPLOY', '1999-01-01', 'minor', 'cps_migration_1997_1999'), -- 6032 → 5976 (0.5×)
  ('UNEMPLOY', '2003-01-01', 'minor', 'cps_population_2003'), -- 8640 → 8520 (1.0×)
  ('UNEMPLOY', '2004-01-01', 'minor', 'cps_migration_2004'),  -- 8317 → 8370 (0.4×)
  ('UNEMPLOY', '2012-01-01', 'major', 'cps_census_2012'),     -- 13093 → 12797 (2.5×)
  -- Unemployment rate, information industry (Indicator 1): 6.9 → 7.4 (0.8×).
  ('LNU04032237', '2009-01-01', 'minor', 'cps_industries_2009'),
  -- Income inequality (Indicator 10), Gini index; the usual move is 0.003.
  ('GINIALLRH', '1971-01-01', 'minor', 'asec_1971'), -- 0.394 → 0.396
  ('GINIALLRH', '1972-01-01', 'minor', 'asec_1972'), -- 0.396 → 0.401
  ('GINIALLRH', '1974-01-01', 'minor', 'asec_1974'), -- 0.400 → 0.395
  ('GINIALLRH', '1979-01-01', 'minor', 'asec_1979'), -- 0.402 → 0.404
  ('GINIALLRH', '1984-01-01', 'minor', 'asec_1984'), -- 0.414 → 0.415
  ('GINIALLRH', '1985-01-01', 'minor', 'asec_1985'), -- 0.415 → 0.419
  ('GINIALLRH', '1987-01-01', 'minor', 'asec_1987'), -- 0.425 → 0.426
  ('GINIALLRH', '1992-01-01', 'minor', 'asec_1992'), -- 0.428 → 0.433
  ('GINIALLRH', '1993-01-01', 'major', 'asec_1993'), -- 0.433 → 0.454 (7.0×)
  ('GINIALLRH', '1994-01-01', 'minor', 'asec_1994'), -- 0.454 → 0.456
  ('GINIALLRH', '1995-01-01', 'major', 'asec_1995'), -- 0.456 → 0.450 (2.0×)
  ('GINIALLRH', '1999-01-01', 'minor', 'asec_1999'), -- 0.456 → 0.458
  ('GINIALLRH', '2000-01-01', 'minor', 'asec_2000'), -- 0.458 → 0.462
  ('GINIALLRH', '2009-01-01', 'minor', 'asec_2009'), -- 0.466 → 0.468
  ('GINIALLRH', '2010-01-01', 'minor', 'asec_2010'), -- 0.468 → 0.470
  ('GINIALLRH', '2013-01-01', 'minor', 'asec_2013'), -- 0.477 → 0.482
  ('GINIALLRH', '2017-01-01', 'major', 'asec_2017'), -- 0.481 → 0.489 (2.7×)
  ('GINIALLRH', '2020-01-01', 'minor', 'asec_2020'), -- 0.484 → 0.488
  ('GINIALLRH', '2024-01-01', 'minor', 'asec_2024')  -- 0.485 → 0.489
)
insert into public.breaks (series_id, period, importance, explanation)
select s.id, k.period, k.importance, e.explanation
from known k
join explanations e on e.key = k.key
join public.series s on s.publisher_code = 'FRED' and s.publisher_series_code = k.code;
