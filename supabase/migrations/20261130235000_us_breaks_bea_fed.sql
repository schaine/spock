-- The known Breaks of the collected US Series from BEA and the Federal
-- Reserve (ticket #67), as 20261130233000_us_breaks.sql did for the Census
-- Bureau's. FRED republishes these Series without notes on Breaks; the
-- dates and reasons come from the bodies that publish them (see the pull
-- request of ticket #67 for the reference behind each one).
-- BEA recomputes most of its history at its big revisions, so only changes
-- it applied from a later year count. The Owner chose (2026-11-30) to enter
-- two kinds: changes of definition (what a figure counts) that BEA names as
-- touching the Series, and new price measures for a Series' own product
-- (software, cloud computing, mobile phones, medical equipment). BEA's other
-- improvements to its estimates are left out.
-- A Series is found by its Publisher's code, because ids differ between
-- databases. Label: "major" when the step at the Break is at least twice
-- the Series' usual move from one period to the next (the median); "minor"
-- otherwise. A Break on a Series' first value is left out.
with explanations (key, explanation) as (values
  -- BEA, changes of definition.
  ('bea_fund_services_1959', 'From this year, BEA measures differently the services that mutual funds and securities dealers give households without charging an explicit fee (introduced by BEA in 1991 and 1999)'),
  ('bea_disasters_1971', 'From this year, BEA no longer counts damage from disasters as a cost of business, nor insurance payouts for it as income (introduced by BEA in 2009)'),
  ('bea_state_local_1973', 'From this year, BEA classifies several state and local government taxes and benefit programs differently (introduced by BEA in 1999)'),
  ('bea_government_insurance_1976', 'From this year, BEA measures the insurance services of government enterprises as it does those of private insurers (introduced by BEA in 2009)'),
  ('bea_mutual_funds_1979', 'From this year, BEA records in full the interest and dividends that mutual funds pass on to their shareholders, and the funds'' services as a charge to them (introduced by BEA in 2023)'),
  ('bea_software_originals_1987', 'From this year, BEA counts the original versions of software that businesses write for themselves as research and development rather than as software (introduced by BEA in 2018)'),
  ('bea_tribal_governments_1990', 'From this year, BEA counts Indian tribal governments as state and local governments rather than as businesses (introduced by BEA in 2003)'),
  ('bea_farm_inventories_1991', 'From this year, BEA counts farms'' stocks of materials and supplies as inventories, which changes farmers'' income (introduced by BEA in 2003)'),
  ('bea_transit_benefits_1998', 'From this year, BEA counts federal employees'' mass transit benefits as part of their pay (introduced by BEA in 2003)'),
  ('bea_reit_dividends_2002', 'From this year, BEA leaves capital gains out of the dividends that real estate investment trusts pay their shareholders (introduced by BEA in 2023)'),
  ('bea_capital_services_2007', 'From this year, BEA values the software and research that businesses produce for their own use with a return on the capital used, not only their costs (introduced by BEA in 2018)'),
  -- BEA, new price measures for a Series' own product.
  ('bea_software_productivity_1997', 'From this year, BEA''s prices for custom and in-house software allow for the rising productivity of programmers (introduced by BEA in 2018)'),
  ('bea_software_2007', 'From this year, BEA values the software that businesses write for themselves with a return on the capital used, and measures the prices of packaged software with a broader price index (introduced by BEA in 2018)'),
  ('bea_software_occupations_2013', 'From this year, BEA counts more kinds of computer workers, such as web developers and database administrators, when it measures the software that businesses write for themselves (introduced by BEA in 2023)'),
  ('bea_medical_phones_2002', 'From this year, BEA measures the prices of medical scanners and mobile phones with price indexes that allow for their quality (introduced by BEA in 2018)'),
  ('bea_phones_2014', 'From this quarter, BEA measures the prices of mobile phones with a new price index that allows for their quality (introduced by BEA in 2019)'),
  ('bea_smartphones_2018', 'From this quarter, BEA measures the prices of mobile phones with the consumer price index for smartphones, which allows for their quality (announced by BEA in 2018, introduced in 2019)'),
  ('bea_cloud_prices_2016', 'From this quarter, BEA adjusts the output of cloud computing services for inflation with new prices that allow for their quality (introduced by BEA in 2023)'),
  -- Federal Reserve.
  ('fed_call_report_2001', 'From this quarter, all banks report on new Call Report forms that use the regulators'' loan categories; before, smaller banks could use their own categories and the Federal Reserve adjusted their figures'),
  ('fed_sloos_panel_2012', 'From this quarter, the survey''s panel includes about 20 more domestic banks, with a lower minimum size (the Federal Reserve''s change of May 2012)')
),
known (code, period, importance, key) as (values
  -- Real disposable income (Indicator 11), monthly; the usual move is 23.3.
  ('DSPIC96', date '1971-01-01', 'major', 'bea_disasters_1971'), -- 3900.0 → 3959.8 (2.6×)
  ('DSPIC96', '1973-01-01', 'minor', 'bea_state_local_1973'),        -- 4435.1 → 4411.9 (1.0×)
  ('DSPIC96', '1976-01-01', 'minor', 'bea_government_insurance_1976'), -- 4595.3 → 4625.1 (1.3×)
  ('DSPIC96', '1979-01-01', 'minor', 'bea_mutual_funds_1979'),       -- 5139.6 → 5164.0 (1.0×)
  ('DSPIC96', '1987-01-01', 'minor', 'bea_software_originals_1987'), -- 6473.8 → 6494.2 (0.9×)
  ('DSPIC96', '1991-01-01', 'minor', 'bea_farm_inventories_1991'),   -- 7224.7 → 7205.7 (0.8×)
  ('DSPIC96', '1998-01-01', 'major', 'bea_transit_benefits_1998'),   -- 8944.3 → 9022.9 (3.4×)
  ('DSPIC96', '2002-01-01', 'major', 'bea_reit_dividends_2002'),     -- 10298.9 → 10514.7 (9.3×)
  ('DSPIC96', '2007-01-01', 'minor', 'bea_capital_services_2007'),   -- 11958.6 → 11956.6 (0.1×)
  -- Saving rate (Indicator 13), monthly; the usual move is 0.3.
  ('PSAVERT', '1971-01-01', 'minor', 'bea_disasters_1971'),          -- 13.2 → 13.3 (0.3×)
  ('PSAVERT', '1973-01-01', 'major', 'bea_state_local_1973'),        -- 13.7 → 12.4 (4.3×)
  ('PSAVERT', '1976-01-01', 'minor', 'bea_government_insurance_1976'), -- 12.0 → 11.7 (1.0×)
  ('PSAVERT', '1979-01-01', 'major', 'bea_mutual_funds_1979'),       -- 10.4 → 11.1 (2.3×)
  ('PSAVERT', '1987-01-01', 'major', 'bea_software_originals_1987'), -- 6.8 → 9.4 (8.7×)
  ('PSAVERT', '1990-01-01', 'minor', 'bea_tribal_governments_1990'), -- 7.7 → 7.9 (0.7×)
  ('PSAVERT', '1991-01-01', 'major', 'bea_farm_inventories_1991'),   -- 8.8 → 9.4 (2.0×)
  ('PSAVERT', '1998-01-01', 'major', 'bea_transit_benefits_1998'),   -- 6.1 → 7.0 (3.0×)
  ('PSAVERT', '2002-01-01', 'major', 'bea_reit_dividends_2002'),     -- 3.7 → 5.6 (6.3×)
  ('PSAVERT', '2007-01-01', 'minor', 'bea_capital_services_2007'),   -- 2.6 → 2.4 (0.7×)
  -- Real consumer spending (Indicator 12), quarterly; the usual move is 45.0.
  ('PCECC96', '1959-01-01', 'minor', 'bea_fund_services_1959'),      -- 2002.3 → 2039.0 (0.8×)
  ('PCECC96', '1973-01-01', 'minor', 'bea_state_local_1973'),        -- 3713.0 → 3780.8 (1.5×)
  ('PCECC96', '1990-01-01', 'minor', 'bea_tribal_governments_1990'), -- 6304.2 → 6357.2 (1.2×)
  -- Investment in information processing equipment (Indicator 21); the usual move is 0.117.
  ('Y034RA3Q086SBEA', '2002-01-01', 'major', 'bea_medical_phones_2002'), -- 28.942 → 28.429 (4.4×)
  ('Y034RA3Q086SBEA', '2014-01-01', 'major', 'bea_phones_2014'),         -- 77.606 → 78.218 (5.2×)
  ('Y034RA3Q086SBEA', '2018-01-01', 'major', 'bea_smartphones_2018'),    -- 104.059 → 107.040 (25.5×)
  -- Investment in software (Indicator 21); the usual move is 0.227.
  ('B985RA3Q086SBEA', '1987-01-01', 'minor', 'bea_software_originals_1987'),    -- 3.549 → 3.666 (0.5×)
  ('B985RA3Q086SBEA', '1997-01-01', 'major', 'bea_software_productivity_1997'), -- 14.301 → 15.934 (7.2×)
  ('B985RA3Q086SBEA', '2007-01-01', 'major', 'bea_software_2007'),              -- 42.572 → 44.325 (7.7×)
  ('B985RA3Q086SBEA', '2013-01-01', 'major', 'bea_software_occupations_2013'),  -- 66.367 → 68.666 (10.2×)
  -- Real value added of the information industry (Indicator 24): 909.7 → 932.8 (1.2×).
  ('RVAI', '2016-01-01', 'minor', 'bea_cloud_prices_2016'),
  -- Credit card delinquency rate (Indicator 19): 4.57 → 4.81 (2.4×).
  ('DRCCLACBS', '2001-01-01', 'major', 'fed_call_report_2001'),
  -- Lending standards (Indicator 17), July 2012 survey: −6.9 → −9.5 (0.5×).
  ('DRTSCILM', '2012-07-01', 'minor', 'fed_sloos_panel_2012')
)
insert into public.breaks (series_id, period, importance, explanation)
select s.id, k.period, k.importance, e.explanation
from known k
join explanations e on e.key = k.key
join public.series s on s.publisher_code = 'FRED' and s.publisher_series_code = k.code;
