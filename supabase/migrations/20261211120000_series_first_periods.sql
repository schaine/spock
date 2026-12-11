-- The first period each Series has a value for, so the Sources page can say
-- where each Series starts ("From Q1 2015") and a "No data" before that date
-- has its explanation (spec #71, story 63; issue #84). One row per Series
-- with a value, from what screens show (Publisher values and figures entered
-- from a document).

create view public.series_first_periods with (security_invoker = true) as
select series_id, min(period) as first_period
from public.values_shown
group by series_id;

-- Read-only for Visitors (ADR 0002).
revoke all on public.series_first_periods from anon, authenticated;
grant select on public.series_first_periods to anon, authenticated;
