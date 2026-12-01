-- The known Breaks of the collected US Series from BLS (ticket #69), as
-- 20261130233000_us_breaks.sql and 20261130235000_us_breaks_bea_fed.sql did
-- for the Census Bureau's, BEA's and the Federal Reserve's. FRED republishes
-- these Series without notes on Breaks; the dates and reasons come from BLS
-- (see the pull request of ticket #69 for the page behind each one).
-- - Number of unemployed people: each January, the Current Population Survey
--   is weighted to the Census Bureau's updated population estimates, and BLS
--   does not recompute earlier months. BLS's yearly notes give the effect on
--   the number of unemployed people, measured on the December before.
-- - Productivity and costs: two changes to how BLS measures hours worked, and
--   the price index it uses for real pay, reach back only part of the
--   Series' history.
-- Jobs (CES) and job openings (JOLTS) have none: BLS carries its yearly
-- benchmarks and its industry reclassifications back over the whole history.
-- A Series is found by its Publisher's code, because ids differ between
-- databases. Label (ADR 0006): "major" when BLS's measured effect of the
-- change, or the step at the Break when BLS measures none,
-- is at least twice the Series' usual move from one period to the next (the
-- median); "minor" otherwise. A Break on a Series' first value is left out.
with explanations (key, explanation) as (values
  ('cps_population_2005', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 4,000 fewer unemployed people)'),
  ('cps_population_2006', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 8,000 fewer unemployed people)'),
  ('cps_population_2007', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 10,000 more unemployed people)'),
  ('cps_population_2008', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 40,000 fewer unemployed people)'),
  ('cps_population_2009', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 42,000 fewer unemployed people)'),
  ('cps_population_2010', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 5,000 fewer unemployed people)'),
  ('cps_population_2011', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 32,000 fewer unemployed people)'),
  ('cps_population_2013', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 9,000 more unemployed people)'),
  ('cps_population_2014', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 2,000 more unemployed people)'),
  ('cps_population_2015', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 24,000 more unemployed people)'),
  ('cps_population_2016', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 12,000 more unemployed people)'),
  ('cps_population_2017', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 21,000 fewer unemployed people)'),
  ('cps_population_2018', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 15,000 more unemployed people)'),
  ('cps_population_2019', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 18,000 fewer unemployed people)'),
  ('cps_population_2020', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 17,000 fewer unemployed people)'),
  ('cps_population_2021', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 20,000 fewer unemployed people)'),
  ('cps_population_2022', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 59,000 more unemployed people)'),
  ('cps_population_2023', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 60,000 more unemployed people)'),
  ('cps_population_2024', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 28,000 fewer unemployed people)'),
  ('cps_population_2025', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates; earlier figures were not recomputed (BLS: 105,000 more unemployed people)'),
  ('cps_population_2026', 'From this month, the survey''s figures are weighted to the Census Bureau''s updated population estimates, now based on the 2020 Census itself; earlier figures were not recomputed (BLS: 15,000 more unemployed people)'),
  ('lpc_hours_ratios_1989', 'From this quarter, BLS turns the hours employees are paid for into hours actually worked with ratios from its National Compensation Survey, industry by industry; earlier quarters keep the older ratios (introduced by BLS in 2017)'),
  ('lpc_hours_all_employees_2006', 'From this quarter, BLS measures hours worked from the hours of all employees rather than of production workers only, and adds hours worked but not paid; earlier quarters keep the older method (introduced by BLS in 2022)'),
  ('lpc_cpi_rs_1978', 'From this quarter, BLS adjusts pay for inflation with its research consumer price index (CPI-U-RS), which applies today''s methods to past prices; before, with the consumer price index as first published (CPI-U)')
),
known (code, period, importance, key) as (values
  -- Number of unemployed people (Indicator 1), in thousands; the usual move is 119.5.
  -- Labelled by BLS's measured effect (in the explanation), not by the step,
  -- which mixes it with the month's change in the economy.
  ('UNEMPLOY', date '2005-01-01', 'minor', 'cps_population_2005'), -- effect -4k (0.0×); step 7934 → 7784 (1.3×)
  ('UNEMPLOY', '2006-01-01', 'minor', 'cps_population_2006'),  -- effect -8k (0.1×); step 7279 → 7064 (1.8×)
  ('UNEMPLOY', '2007-01-01', 'minor', 'cps_population_2007'),  -- effect +10k (0.1×); step 6762 → 7116 (3.0×)
  ('UNEMPLOY', '2008-01-01', 'minor', 'cps_population_2008'),  -- effect -40k (0.3×); step 7645 → 7685 (0.3×)
  ('UNEMPLOY', '2009-01-01', 'minor', 'cps_population_2009'),  -- effect -42k (0.4×); step 11286 → 12058 (6.5×)
  ('UNEMPLOY', '2010-01-01', 'minor', 'cps_population_2010'),  -- effect -5k (0.0×); step 15098 → 15046 (0.4×)
  ('UNEMPLOY', '2011-01-01', 'minor', 'cps_population_2011'),  -- effect -32k (0.3×); step 14348 → 14013 (2.8×)
  ('UNEMPLOY', '2013-01-01', 'minor', 'cps_population_2013'),  -- effect +9k (0.1×); step 12298 → 12471 (1.4×)
  ('UNEMPLOY', '2014-01-01', 'minor', 'cps_population_2014'),  -- effect +2k (0.0×); step 10404 → 10202 (1.7×)
  ('UNEMPLOY', '2015-01-01', 'minor', 'cps_population_2015'),  -- effect +24k (0.2×); step 8717 → 8885 (1.4×)
  ('UNEMPLOY', '2016-01-01', 'minor', 'cps_population_2016'),  -- effect +12k (0.1×); step 7907 → 7627 (2.3×)
  ('UNEMPLOY', '2017-01-01', 'minor', 'cps_population_2017'),  -- effect -21k (0.2×); step 7521 → 7468 (0.4×)
  ('UNEMPLOY', '2018-01-01', 'minor', 'cps_population_2018'),  -- effect +15k (0.1×); step 6632 → 6489 (1.2×)
  ('UNEMPLOY', '2019-01-01', 'minor', 'cps_population_2019'),  -- effect -18k (0.2×); step 6389 → 6475 (0.7×)
  ('UNEMPLOY', '2020-01-01', 'minor', 'cps_population_2020'),  -- effect -17k (0.1×); step 5853 → 5869 (0.1×)
  ('UNEMPLOY', '2021-01-01', 'minor', 'cps_population_2021'),  -- effect -20k (0.2×); step 10770 → 10260 (4.3×)
  ('UNEMPLOY', '2022-01-01', 'minor', 'cps_population_2022'),  -- effect +59k (0.5×); step 6413 → 6533 (1.0×)
  ('UNEMPLOY', '2023-01-01', 'minor', 'cps_population_2023'),  -- effect +60k (0.5×); step 5781 → 5770 (0.1×)
  ('UNEMPLOY', '2024-01-01', 'minor', 'cps_population_2024'),  -- effect -28k (0.2×); step 6329 → 6175 (1.3×)
  ('UNEMPLOY', '2025-01-01', 'minor', 'cps_population_2025'),  -- effect +105k (0.9×); step 6920 → 6865 (0.5×)
  ('UNEMPLOY', '2026-01-01', 'minor', 'cps_population_2026'),  -- effect +15k (0.1×); step 7503 → 7368 (1.1×)
  -- Labor productivity (Indicator 7), nonfarm business, quarterly; the usual move is 0.362.
  ('OPHNFB', '1989-01-01', 'minor', 'lpc_hours_ratios_1989'),        -- 56.869 → 56.967 (0.3×)
  ('OPHNFB', '2006-04-01', 'minor', 'lpc_hours_all_employees_2006'), -- 85.416 → 85.322 (0.3×)
  -- Real pay per hour (Indicator 8), nonfarm business, quarterly; the usual move is 0.3465.
  ('COMPRNFB', '1978-01-01', 'major', 'lpc_cpi_rs_1978'),              -- 69.492 → 70.251 (2.2×)
  ('COMPRNFB', '1989-01-01', 'minor', 'lpc_hours_ratios_1989'),        -- 76.286 → 75.728 (1.6×)
  ('COMPRNFB', '2006-04-01', 'major', 'lpc_hours_all_employees_2006')  -- 94.268 → 93.570 (2.0×)
)
insert into public.breaks (series_id, period, importance, explanation)
select s.id, k.period, k.importance, e.explanation
from known k
join explanations e on e.key = k.key
join public.series s on s.publisher_code = 'FRED' and s.publisher_series_code = k.code;

-- ADR 0006 also relabels the January 2012 Break of ticket #65, entered as
-- major by its step (13093 → 12797, 2.5×): BLS measured the effect of the
-- Census 2010 population estimates at 42,000 more unemployed people (0.4×),
-- in the Employment Situation release of 3 February 2012.
-- Its explanation gains that effect, as the yearly Breaks above carry theirs,
-- so a Visitor sees why it is minor.
update public.breaks b
set importance = 'minor',
  explanation = 'From this month, the survey''s figures are weighted to population estimates based on the 2010 Census; earlier figures were not recomputed (BLS: 42,000 more unemployed people)'
from public.series s
where b.series_id = s.id
  and s.publisher_code = 'FRED' and s.publisher_series_code = 'UNEMPLOY'
  and b.period = date '2012-01-01';
