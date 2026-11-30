-- Breaks (spec #15, stories 22 to 25; ticket #24): a date at which a Series
-- changes method, so its values before and after are not strictly
-- comparable. Major Breaks are meant for charts, as a tick Visitors can hide;
-- minor ones live in the Update log only. Breaks are entered by the agent in
-- a migration, with the label proposed in the pull request for the Owner to
-- check.

create table public.breaks (
  id bigint generated always as identity primary key,
  series_id bigint not null references public.series (id),
  -- First period of the Series measured the new way.
  period date not null,
  importance text not null check (importance in ('major', 'minor')),
  -- One line, in plain words, read by Visitors.
  explanation text not null,
  unique (series_id, period)
);

-- Read-only for Visitors (ADR 0002): row level security on, a read policy,
-- no write policy.
alter table public.breaks enable row level security;
create policy "Anyone can read" on public.breaks for select using (true);
revoke insert, update, delete, truncate on public.breaks from anon, authenticated;

-- The known Breaks of the collected Series: the breaks Eurostat marks in its
-- own data (flag "b"), explained from Eurostat's notes where they say why
-- (see the pull request of ticket #24 for the reference behind each one). A Break on a Series'
-- first value is left out: there is nothing before it to compare with. A
-- Series is found by its Publisher's code and options, because ids differ
-- between databases. Proposed label: "major" when the step at the Break is
-- at least twice the Series' usual move from one period to the next, so a
-- chart reader could take it for a real change; "minor" otherwise. A Break
-- whose reason Eurostat does not give is minor whatever its step, so no
-- chart shows a tick it cannot explain (the Owner, 2026-11-30, PR #62).
with explanations (key, explanation) as (values
  ('unexplained', 'Eurostat marks a break in the series here; its notes do not say why'),
  ('overseas_2003', 'From this month, Eurostat''s figures cover France with its overseas departments (Mayotte included since a change in October 2026); before, mainland France only'),
  ('overseas_lfs_2014', 'Eurostat marks a break in the series; from this year the survey also covers four overseas departments (Guadeloupe, Martinique, French Guiana and Réunion)'),
  ('new_rules_lfs_2021', 'Eurostat marks a break in the series: the survey follows new EU rules from this year, which changed how people are counted as employed'),
  ('new_rules_silc_2020', 'Eurostat marks a break in the series: from 2020 the survey changed with new EU rules, COVID-19 and changes to its sample or interviews'),
  ('overseas_silc_2022', 'From this year, the survey also covers four overseas departments (Guadeloupe, Martinique, French Guiana and Réunion)')
),
known (code, options, period, importance, key) as (values
  -- Unemployment rate, number of unemployed people and youth unemployment
  -- rate, France (Indicators 1 and 4).
  ('une_rt_m', '{"age": "TOTAL", "geo": "FR", "sex": "T", "unit": "PC_ACT", "s_adj": "SA"}'::jsonb, date '2003-01-01', 'major', 'overseas_2003'),
  ('une_rt_m', '{"age": "TOTAL", "geo": "FR", "sex": "T", "unit": "THS_PER", "s_adj": "SA"}', '2003-01-01', 'major', 'overseas_2003'),
  ('une_rt_m', '{"age": "Y_LT25", "geo": "FR", "sex": "T", "unit": "PC_ACT", "s_adj": "SA"}', '2003-01-01', 'major', 'overseas_2003'),
  -- Employment in AI-exposed occupations, France (Indicator 5): ICT
  -- professionals, general and keyboard clerks, customer services clerks.
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC25"}', '2013-01-01', 'minor', 'unexplained'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC25"}', '2014-01-01', 'minor', 'overseas_lfs_2014'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC25"}', '2021-01-01', 'major', 'new_rules_lfs_2021'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC25"}', '2024-01-01', 'minor', 'unexplained'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC41"}', '2013-01-01', 'minor', 'unexplained'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC41"}', '2014-01-01', 'major', 'overseas_lfs_2014'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC41"}', '2021-01-01', 'major', 'new_rules_lfs_2021'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC41"}', '2024-01-01', 'minor', 'unexplained'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC42"}', '2013-01-01', 'minor', 'unexplained'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC42"}', '2014-01-01', 'major', 'overseas_lfs_2014'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC42"}', '2021-01-01', 'minor', 'new_rules_lfs_2021'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "FR", "sex": "T", "unit": "THS_PER", "isco08": "OC42"}', '2024-01-01', 'minor', 'unexplained'),
  -- Employment in AI-exposed occupations, European Union (Indicator 5).
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "EU27_2020", "sex": "T", "unit": "THS_PER", "isco08": "OC25"}', '2021-01-01', 'major', 'new_rules_lfs_2021'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "EU27_2020", "sex": "T", "unit": "THS_PER", "isco08": "OC41"}', '2021-01-01', 'major', 'new_rules_lfs_2021'),
  ('lfsa_egai2d', '{"age": "Y15-74", "geo": "EU27_2020", "sex": "T", "unit": "THS_PER", "isco08": "OC42"}', '2021-01-01', 'minor', 'new_rules_lfs_2021'),
  -- Income inequality (Indicator 10).
  ('ilc_di12', '{"age": "TOTAL", "geo": "FR", "statinfo": "GINI_HND"}', '2008-01-01', 'minor', 'unexplained'),
  ('ilc_di12', '{"age": "TOTAL", "geo": "FR", "statinfo": "GINI_HND"}', '2020-01-01', 'minor', 'new_rules_silc_2020'),
  ('ilc_di12', '{"age": "TOTAL", "geo": "FR", "statinfo": "GINI_HND"}', '2022-01-01', 'minor', 'overseas_silc_2022'),
  ('ilc_di12', '{"age": "TOTAL", "geo": "EU27_2020", "statinfo": "GINI_HND"}', '2020-01-01', 'minor', 'new_rules_silc_2020'),
  -- Household loan arrears, France (Indicator 19).
  ('ilc_mdes08', '{"geo": "FR", "unit": "PC", "hhcomp": "TOTAL", "rskpovth": "TOTAL"}', '2020-01-01', 'minor', 'new_rules_silc_2020'),
  ('ilc_mdes08', '{"geo": "FR", "unit": "PC", "hhcomp": "TOTAL", "rskpovth": "TOTAL"}', '2022-01-01', 'major', 'overseas_silc_2022'),
  -- Share of firms using AI, France, all firms and three industries (Indicator 22).
  ('isoc_eb_ai', '{"geo": "FR", "unit": "PC_ENT", "nace_r2": "C10-S951_X_K", "indic_is": "E_AI_TANY", "size_emp": "GE10"}', '2023-01-01', 'minor', 'unexplained'),
  ('isoc_eb_ain2', '{"geo": "FR", "unit": "PC_ENT", "nace_r2": "J", "indic_is": "E_AI_TANY", "size_emp": "GE10"}', '2023-01-01', 'minor', 'unexplained'),
  ('isoc_eb_ain2', '{"geo": "FR", "unit": "PC_ENT", "nace_r2": "M", "indic_is": "E_AI_TANY", "size_emp": "GE10"}', '2023-01-01', 'minor', 'unexplained'),
  ('isoc_eb_ain2', '{"geo": "FR", "unit": "PC_ENT", "nace_r2": "N", "indic_is": "E_AI_TANY", "size_emp": "GE10"}', '2023-01-01', 'minor', 'unexplained'),
  -- Real household disposable income, European Union (Indicator 11).
  ('nasq_10_ki', '{"geo": "EU27_2020", "unit": "PC", "s_adj": "SCA", "sector": "S14_S15", "na_item": "B6G_R_HAB_2010"}', '2020-01-01', 'minor', 'unexplained')
)
insert into public.breaks (series_id, period, importance, explanation)
select s.id, k.period, k.importance, e.explanation
from known k
join explanations e on e.key = k.key
join public.series s on s.publisher_code = 'EUROSTAT' and s.publisher_series_code = k.code
  and s.publisher_options = k.options;

-- Writes one change-to-a-Series line in the Update log for each Break not
-- logged yet, dated by the night that first sees it: the known Breaks on
-- the first night, a Break entered later on the night after.
create function public.log_new_breaks(p_checked_at timestamptz)
returns void
language sql
set search_path = ''
as $$
  insert into public.update_log (logged_at, kind, series_id, sentence, details)
  select p_checked_at, 'series_change', b.series_id,
    format('Break in %s, from %s: %s', public.label(s), public.format_period(b.period, s.frequency), b.explanation),
    jsonb_build_object('break_id', b.id, 'period', b.period, 'importance', b.importance)
  from public.breaks b
  join public.series s on s.id = b.series_id
  where not exists (
    select 1 from public.update_log l
    where l.kind = 'series_change' and l.series_id = b.series_id and (l.details ->> 'break_id')::bigint = b.id
  )
  order by b.series_id, b.period;
$$;

revoke execute on function public.log_new_breaks(timestamptz) from public, anon, authenticated;
grant execute on function public.log_new_breaks(timestamptz) to service_role;
