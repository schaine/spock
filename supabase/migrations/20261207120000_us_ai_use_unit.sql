-- The US share of firms using AI (Indicator 22) is a share of firms, like
-- France's and the EU's from Eurostat. Writing its unit the same way puts
-- the three Regions on the same scale, so the Data dashboard shows their
-- real percentages instead of rebasing them to 100 (issue #80; Owner,
-- 2026-12-07).
update public.series set unit = 'percent of firms'
where indicator_number = 22 and region_code = 'US' and publisher_series_code = 'BTOS';
