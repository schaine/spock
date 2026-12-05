-- Anthropic's figures from its prospectus (ticket #26, decision 23 of
-- docs/research/starter-indicators.md), until its first machine-readable
-- report: revenue (Indicator 25) and operating margin (Indicator 26).
--
-- Read by the agent on 2026-12-05 from the final prospectus (form 424B4,
-- filed 2026-11-19), "Quarterly Consolidated Statements of Operations",
-- pages 165 and 166: revenue and operating income (loss) for each of the
-- seven quarters from 2025 Q1 to 2026 Q3, in million dollars, exactly as
-- printed. They add up to the totals the prospectus gives elsewhere
-- (revenue of $33.2 billion and an operating loss of $1.3 billion for the
-- nine months to 30 September 2026). The prospectus gives 2023 and 2024
-- only as whole years: no quarter of them is entered, never guessed.
--
-- The operating margin is computed from the same two lines as the nightly
-- run computes it (computed_series.ts): operating income ÷ revenue × 100,
-- rounded to a hundredth of a percent.

with quarters (period, revenue, operating_income) as (values
  (date '2025-01-01', 376, -935),
  (date '2025-04-01', 787, -1200),
  (date '2025-07-01', 1382, -3089),
  (date '2025-10-01', 2040, -2836),
  (date '2026-01-01', 4731, -1667),
  (date '2026-04-01', 11555, 974),
  (date '2026-07-01', 16956, -567)
),
anthropic as (
  select id, indicator_number from public.series
  where publisher_code = 'SEC' and publisher_options ->> 'cik' = '2130357'
    and entered_from = 'anthropic_prospectus'
)
insert into public.document_figures (series_id, period, value)
select a.id, q.period,
  case a.indicator_number
    when 25 then q.revenue
    else round(q.operating_income::numeric / q.revenue * 100, 2)
  end
from anthropic a
cross join quarters q;

-- The Update log says once that these figures were entered (spec #15,
-- story 42: changes to a Series).
insert into public.update_log (kind, series_id, sentence, details)
select 'series_change', s.id,
  format('%s: figures for %s to %s entered from %s', public.label(s),
    public.format_period(min(f.period), s.frequency), public.format_period(max(f.period), s.frequency),
    d.title),
  jsonb_build_object('change', 'document_figures', 'document', d.code, 'first', min(f.period),
    'last', max(f.period), 'count', count(*))
from public.series s
join public.documents d on d.code = s.entered_from
join public.document_figures f on f.series_id = s.id
where d.code = 'anthropic_prospectus'
group by s.id, d.code, d.title;
