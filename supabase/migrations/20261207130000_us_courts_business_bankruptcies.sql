-- Business failures (Indicator 15) for the United States: business
-- bankruptcy filings of each quarter, from US Courts (ticket #30, spec #15).
--
-- US Courts (the Administrative Office of the US Courts) publishes table
-- F-2, "Business and Nonbusiness Cases Commenced, by Chapter of the
-- Bankruptcy Code", for each quarter, as one file per quarter, with no key
-- and no API. Each quarter has a page at
-- www.uscourts.gov/data-news/data-tables/<year>/<month>/<day>/bankruptcy-filings/f-2-three-months
-- (the day the quarter ends) linking its files. Checked on 2026-12-07 on all
-- 103 quarterly pages, from the three months to 31 March 2001 to those to 30
-- September 2026:
-- - 101 quarters have an Excel file: the old Excel format (.xls) up to June
--   2016, the current one (.xlsx) since. Their names follow no single
--   pattern, so the options list each one, by the day its quarter ends.
-- - The quarters to 31 December 2004 and 31 March 2005 have only a PDF
--   document: they are left out, never guessed.
-- A quarter after the last listed is found on its page once US Courts
-- publishes it, about a month after the quarter ends.
--
-- The figure is the national total of business filings ("Predominant Nature
-- of Debt: Business", all chapters). The layout changed several times since
-- 2001, so the collector finds the total row and the business and
-- nonbusiness columns by their names, checks that the file says it covers
-- the quarter listed, and that business and nonbusiness filings add up to
-- the total. A file that differs is a missed check, never a guess.
-- Decimals: counts of cases, whole numbers. Not seasonally adjusted.
update public.series set
  publisher_options = jsonb_build_object('files', '{
    "2001-03-31": "statistics_import_dir/0301_f23.xls",
    "2001-06-30": "statistics_import_dir/0601_f23.xls",
    "2001-09-30": "statistics_import_dir/0901_f23.xls",
    "2001-12-31": "statistics_import_dir/1201_f23.xls",
    "2002-03-31": "statistics_import_dir/0302_f23.xls",
    "2002-06-30": "statistics_import_dir/0602_f23.xls",
    "2002-09-30": "statistics_import_dir/0902_f23.xls",
    "2002-12-31": "statistics_import_dir/1202_f23.xls",
    "2003-03-31": "statistics_import_dir/0303_f23.xls",
    "2003-06-30": "statistics_import_dir/0603_f23.xls",
    "2003-09-30": "statistics_import_dir/0903_f23.xls",
    "2003-12-31": "statistics_import_dir/1203_f23.xls",
    "2004-03-31": "statistics_import_dir/0304_f23.xls",
    "2004-06-30": "statistics_import_dir/0604_f23.xls",
    "2004-09-30": "statistics_import_dir/0904_f23.xls",
    "2005-06-30": "statistics_import_dir/0605_f23.xls",
    "2005-09-30": "statistics_import_dir/0905_f23.xls",
    "2005-12-31": "statistics_import_dir/1205_f23.xls",
    "2006-03-31": "statistics_import_dir/0306_f23.xls",
    "2006-06-30": "statistics_import_dir/0606_f23.xls",
    "2006-09-30": "statistics_import_dir/0906_f23.xls",
    "2006-12-31": "statistics_import_dir/1206_f23.xls",
    "2007-03-31": "statistics_import_dir/0307_f23.xls",
    "2007-06-30": "statistics_import_dir/0607_f23.xls",
    "2007-09-30": "statistics_import_dir/0907_f23.xls",
    "2007-12-31": "statistics_import_dir/1207_f23.xls",
    "2008-03-31": "statistics_import_dir/0308_f23.xls",
    "2008-06-30": "statistics_import_dir/0608_f23.xls",
    "2008-09-30": "statistics_import_dir/0908_f23.xls",
    "2008-12-31": "statistics_import_dir/1208_f23.xls",
    "2009-03-31": "statistics_import_dir/0309_f23.xls",
    "2009-06-30": "statistics_import_dir/0609_f23.xls",
    "2009-09-30": "statistics_import_dir/0909_f23.xls",
    "2009-12-31": "statistics_import_dir/1209_f23.xls",
    "2010-03-31": "statistics_import_dir/0310_f23.xls",
    "2010-06-30": "statistics_import_dir/0610_f23.xls",
    "2010-09-30": "statistics_import_dir/0910_f23.xls",
    "2010-12-31": "statistics_import_dir/1210_f23.xls",
    "2011-03-31": "statistics_import_dir/0311_f23.xls",
    "2011-06-30": "statistics_import_dir/0611_f23.xls",
    "2011-09-30": "statistics_import_dir/0911_f23.xls",
    "2011-12-31": "statistics_import_dir/1211_f23.xls",
    "2012-03-31": "statistics_import_dir/0312_f23.xls",
    "2012-06-30": "statistics_import_dir/0612_f23.xls",
    "2012-09-30": "statistics_import_dir/0912_f2q.xls",
    "2012-12-31": "statistics_import_dir/1212_f2q.xls",
    "2013-03-31": "statistics_import_dir/0313_f2q.xls",
    "2013-06-30": "statistics_import_dir/0613_f2q.xls",
    "2013-09-30": "statistics_import_dir/0913_f2q.xls",
    "2013-12-31": "statistics_import_dir/1213_f2q.xls",
    "2014-03-31": "statistics_import_dir/0314_f2q.xls",
    "2014-06-30": "statistics_import_dir/0614_f2q.xls",
    "2014-09-30": "statistics_import_dir/0914_f2q.xls",
    "2014-12-31": "statistics_import_dir/1214_f2q.xls",
    "2015-03-31": "0315_f2q_0.xls",
    "2015-06-30": "0615_f23_0.xls",
    "2015-09-30": "0915_f2q_0.xls",
    "2015-12-31": "table_f-_2_quarterly_dec_2015_0.xls",
    "2016-03-31": "0316_f2q.xls",
    "2016-06-30": "data_tables/bf_f2.3_0630.2016.xls",
    "2016-09-30": "data_tables/bf_f2.3_0930.2016.xlsx",
    "2016-12-31": "data_tables/bf_f2.3_1231.2016.xlsx",
    "2017-03-31": "data_tables/bf_f2.3_0331.2017.xlsx",
    "2017-06-30": "data_tables/bf_f2.3_0630.2017.xlsx",
    "2017-09-30": "data_tables/bf_f2.3_0930.2017.xlsx",
    "2017-12-31": "data_tables/bf_f2.3_1231.2017.xlsx",
    "2018-03-31": "data_tables/bf_f2.3_0331.2018.xlsx",
    "2018-06-30": "bf_f2.3_0630.2018_0.xlsx",
    "2018-09-30": "data_tables/bf_f2.3_0930.2018.xlsx",
    "2018-12-31": "data_tables/bf_f2.3_1231.2018.xlsx",
    "2019-03-31": "bf_f2.3_0331.2019.xlsx",
    "2019-06-30": "bf_f2.3_0630.2019.xlsx",
    "2019-09-30": "bf_f2.3_0930.2019.xlsx",
    "2019-12-31": "bf_f2.3_1231.2019.xlsx",
    "2020-03-31": "bf_f2.3_0331.2020.xlsx",
    "2020-06-30": "bf_f2.3_0630.2020.xlsx",
    "2020-09-30": "bf_f2.3_0930.2020.xlsx",
    "2020-12-31": "bf_f2.3_1231.2020.xlsx",
    "2021-03-31": "data_tables/bf_f2.3_0331.2021.xlsx",
    "2021-06-30": "data_tables/bf_f2.3_0630.2021.xlsx",
    "2021-09-30": "data_tables/bf_f2.3_0930.2021.xlsx",
    "2021-12-31": "data_tables/bf_f2.3_1231.2021.xlsx",
    "2022-03-31": "data_tables/bf_f2.3_0331.2022.xlsx",
    "2022-06-30": "data_tables/bf_f2.3_0630.2022.xlsx",
    "2022-09-30": "data_tables/bf_f2.3_0930.2022.xlsx",
    "2022-12-31": "2025-03/bf_f2.3_1231.2022.xlsx",
    "2023-03-31": "document/bf_f2.3_0331.2023.xlsx",
    "2023-06-30": "data_tables/bf_f2.3_0630.2023.xlsx",
    "2023-09-30": "data_tables/bf_f2.3_0930.2023.xlsx",
    "2023-12-31": "data_tables/bf_f2.3_1231.2023.xlsx",
    "2024-03-31": "data_tables/bf_f2.3_0331.2024.xlsx",
    "2024-06-30": "data_tables/bf_f2.3_0630.2024.xlsx",
    "2024-09-30": "data_tables/bf_f2.3_0930.2024.xlsx",
    "2024-12-31": "2025-01/bf_f2.3_1231.2024.xlsx",
    "2025-03-31": "document/bf_f2.3_0331.2025.xlsx",
    "2025-06-30": "document/bf_f2.3_0630.2025.xlsx",
    "2025-09-30": "document/bf_f2.3_0930.2025.xlsx",
    "2025-12-31": "document/bf_f2.3_1231.2025.xlsx",
    "2026-03-31": "document/bf_f2.3_0331.2026.xlsx",
    "2026-06-30": "document/bf_f2.3_0630.2026.xlsx",
    "2026-09-30": "document/bf_f2.3_0930.2026.xlsx"
  }'::jsonb),
  status = 'active',
  decimals = 0,
  usual_gap = interval '3 months'
where publisher_code = 'US_COURTS' and publisher_series_code = 'F-2';
