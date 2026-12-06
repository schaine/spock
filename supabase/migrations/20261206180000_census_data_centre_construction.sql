-- Data-centre construction spending (Indicator 23) for the United States,
-- from the US Census Bureau (ticket #28, spec #15).
--
-- The figures are the "Data center" column of the file `privsatime.xlsx`
-- (private construction, seasonally adjusted annual rate, millions of
-- dollars) at www.census.gov/construction/c30/xlsx/, downloaded with no key.
-- Checked on 2026-12-06 in the file of 1 December 2026: one sheet, a title
-- line, the unit line, column names starting with "Date", then one row per
-- month, newest first, from October 2026 back to January 1993; the
-- data-centre column has figures from January 2014. The Census Bureau
-- publishes each month's first figure about two months later and revises
-- the months before it in the same file.
--
-- The file is laid out for people, so the options state the layout the
-- collector expects: the title word for word (it says the figures are
-- seasonally adjusted, at an annual rate), the unit, and the column's name.
-- A file that differs is a missed check, never a guess.
-- Decimals: the Census Bureau gives whole millions.
update public.series set
  publisher_options = jsonb_build_object(
    'title', 'Value of Private Construction Put in Place - Seasonally Adjusted Annual Rate',
    'unit', 'Millions of dollars',
    'column', 'Data center'
  ),
  status = 'active',
  decimals = 0,
  usual_gap = interval '1 month'
where publisher_code = 'CENSUS' and publisher_series_code = 'privsatime.xlsx';
