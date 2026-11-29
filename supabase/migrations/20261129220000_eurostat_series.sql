-- Eurostat Series for France and the European Union (ticket #21, spec #15).
--
-- 1. Industries, matched explicitly between NACE version 2 and 2.1.
--    Eurostat's job vacancies use NACE 2.1; its national accounts, business
--    registrations and bankruptcies, and survey of firms using AI still use
--    NACE 2. Some letters changed meaning: in NACE 2, K is finance; in 2.1,
--    K is telecoms and IT, and finance moved to L. So an industry is never
--    found by its letter: each one lists its codes in each version. The
--    codes and their meaning were read in Eurostat's own labels on
--    2026-11-29 (`jvs_q_r21` for 2.1; `namq_10_a10_e`, `sts_rb_q` and
--    `isoc_eb_ain2` for 2).
-- 2. Industry breakdowns for the two industry groups Indicator 6 follows,
--    wherever Eurostat gives them (the Owner's choice, 2026-11-29): job
--    openings (3), business failures (15), business creations (16) and
--    firms using AI (22).
-- 3. Every Eurostat Series is collected from tonight, except real pay per
--    hour, which Spock computes (ticket #23).

create table public.industries (
  code text primary key,
  name text not null
);

-- Which NACE codes make up each industry, in each NACE version.
create table public.industry_nace_codes (
  industry_code text not null references public.industries (code),
  nace_version text not null check (nace_version in ('2', '2.1')),
  nace_code text not null,
  primary key (nace_version, nace_code)
);

-- Null for a Series that is not an industry breakdown.
alter table public.series add column industry_code text references public.industries (code);

alter table public.industries enable row level security;
alter table public.industry_nace_codes enable row level security;
create policy "Anyone can read" on public.industries for select using (true);
create policy "Anyone can read" on public.industry_nace_codes for select using (true);
revoke insert, update, delete, truncate on public.industries, public.industry_nace_codes from anon, authenticated;

insert into public.industries (code, name) values
  ('information_and_communication', 'Information and communication'),
  ('professional_and_support_services',
    'Professional, scientific, technical, administrative and support services');

insert into public.industry_nace_codes (industry_code, nace_version, nace_code) values
  -- NACE 2 J (publishing, broadcasting, telecoms, IT) became two sections in
  -- 2.1: J (publishing, broadcasting and content) and K (telecoms and IT).
  ('information_and_communication', '2', 'J'),
  ('information_and_communication', '2.1', 'J'),
  ('information_and_communication', '2.1', 'K'),
  -- NACE 2 M (professional, scientific and technical) and N (administrative
  -- and support) became N and O in 2.1.
  ('professional_and_support_services', '2', 'M_N'),
  ('professional_and_support_services', '2', 'M'),
  ('professional_and_support_services', '2', 'N'),
  ('professional_and_support_services', '2.1', 'N_O'),
  ('professional_and_support_services', '2.1', 'N'),
  ('professional_and_support_services', '2.1', 'O');

-- Indicators 6 and 24 are already industry figures (NACE 2).
update public.series set industry_code = 'information_and_communication'
where publisher_code = 'EUROSTAT' and publisher_options ->> 'nace_r2' = 'J'
  and publisher_series_code in ('namq_10_a10_e', 'namq_10_a10');
update public.series set industry_code = 'professional_and_support_services'
where publisher_code = 'EUROSTAT' and publisher_options ->> 'nace_r2' = 'M_N'
  and publisher_series_code = 'namq_10_a10_e';

-- Each option set was checked on Eurostat's API on 2026-11-29: it picks
-- exactly one series with values. France's job openings are a count, the
-- EU's a rate (Eurostat publishes no EU count), as for the totals.
insert into public.series (
  indicator_number, region_code, publisher_code, publisher_series_code, publisher_options, name, industry_code,
  frequency, unit, seasonally_adjusted, wave, status
) values
  (3, 'FR', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"J","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JOBVAC","geo":"FR"}'::jsonb, 'publishing, broadcasting and content', 'information_and_communication', 'quarterly', 'job vacancies', false, 1, 'coming_soon'),
  (3, 'FR', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"K","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JOBVAC","geo":"FR"}'::jsonb, 'telecoms, IT and information services', 'information_and_communication', 'quarterly', 'job vacancies', false, 1, 'coming_soon'),
  (3, 'FR', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"N_O","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JOBVAC","geo":"FR"}'::jsonb, 'professional, scientific, technical, administrative and support services', 'professional_and_support_services', 'quarterly', 'job vacancies', false, 1, 'coming_soon'),
  (3, 'EU', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"J","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JVR","geo":"EU27_2020"}'::jsonb, 'vacancy rate, publishing, broadcasting and content', 'information_and_communication', 'quarterly', 'percent', false, 1, 'coming_soon'),
  (3, 'EU', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"K","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JVR","geo":"EU27_2020"}'::jsonb, 'vacancy rate, telecoms, IT and information services', 'information_and_communication', 'quarterly', 'percent', false, 1, 'coming_soon'),
  (3, 'EU', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"N_O","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JVR","geo":"EU27_2020"}'::jsonb, 'vacancy rate, professional, scientific, technical, administrative and support services', 'professional_and_support_services', 'quarterly', 'percent', false, 1, 'coming_soon'),
  (15, 'FR', 'EUROSTAT', 'sts_rb_q', '{"indic_bt":"BKRT","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"FR"}'::jsonb, 'information and communication, quarterly', 'information_and_communication', 'quarterly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (15, 'EU', 'EUROSTAT', 'sts_rb_q', '{"indic_bt":"BKRT","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"EU27_2020"}'::jsonb, 'information and communication, quarterly', 'information_and_communication', 'quarterly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (15, 'FR', 'EUROSTAT', 'sts_rb_m', '{"indic_bt":"BKRT","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"FR"}'::jsonb, 'information and communication, monthly', 'information_and_communication', 'monthly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (15, 'EU', 'EUROSTAT', 'sts_rb_m', '{"indic_bt":"BKRT","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"EU27_2020"}'::jsonb, 'information and communication, monthly', 'information_and_communication', 'monthly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (16, 'FR', 'EUROSTAT', 'sts_rb_q', '{"indic_bt":"REG","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"FR"}'::jsonb, 'information and communication, quarterly', 'information_and_communication', 'quarterly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (16, 'EU', 'EUROSTAT', 'sts_rb_q', '{"indic_bt":"REG","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"EU27_2020"}'::jsonb, 'information and communication, quarterly', 'information_and_communication', 'quarterly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (16, 'FR', 'EUROSTAT', 'sts_rb_m', '{"indic_bt":"REG","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"FR"}'::jsonb, 'information and communication, monthly', 'information_and_communication', 'monthly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (16, 'EU', 'EUROSTAT', 'sts_rb_m', '{"indic_bt":"REG","nace_r2":"J","s_adj":"SCA","unit":"I21","geo":"EU27_2020"}'::jsonb, 'information and communication, monthly', 'information_and_communication', 'monthly', 'index (2021 = 100)', true, 1, 'coming_soon'),
  (22, 'FR', 'EUROSTAT', 'isoc_eb_ain2', '{"size_emp":"GE10","nace_r2":"J","indic_is":"E_AI_TANY","unit":"PC_ENT","geo":"FR"}'::jsonb, 'information and communication', 'information_and_communication', 'yearly', 'percent of firms', false, 1, 'coming_soon'),
  (22, 'EU', 'EUROSTAT', 'isoc_eb_ain2', '{"size_emp":"GE10","nace_r2":"J","indic_is":"E_AI_TANY","unit":"PC_ENT","geo":"EU27_2020"}'::jsonb, 'information and communication', 'information_and_communication', 'yearly', 'percent of firms', false, 1, 'coming_soon'),
  (22, 'FR', 'EUROSTAT', 'isoc_eb_ain2', '{"size_emp":"GE10","nace_r2":"M","indic_is":"E_AI_TANY","unit":"PC_ENT","geo":"FR"}'::jsonb, 'professional, scientific and technical activities', 'professional_and_support_services', 'yearly', 'percent of firms', false, 1, 'coming_soon'),
  (22, 'EU', 'EUROSTAT', 'isoc_eb_ain2', '{"size_emp":"GE10","nace_r2":"M","indic_is":"E_AI_TANY","unit":"PC_ENT","geo":"EU27_2020"}'::jsonb, 'professional, scientific and technical activities', 'professional_and_support_services', 'yearly', 'percent of firms', false, 1, 'coming_soon'),
  (22, 'FR', 'EUROSTAT', 'isoc_eb_ain2', '{"size_emp":"GE10","nace_r2":"N","indic_is":"E_AI_TANY","unit":"PC_ENT","geo":"FR"}'::jsonb, 'administrative and support services', 'professional_and_support_services', 'yearly', 'percent of firms', false, 1, 'coming_soon'),
  (22, 'EU', 'EUROSTAT', 'isoc_eb_ain2', '{"size_emp":"GE10","nace_r2":"N","indic_is":"E_AI_TANY","unit":"PC_ENT","geo":"EU27_2020"}'::jsonb, 'administrative and support services', 'professional_and_support_services', 'yearly', 'percent of firms', false, 1, 'coming_soon');

-- Decimals: the most Eurostat writes in each dataset and unit, read in its
-- answers of 2026-11-29. Usual gap: the frequency, since Eurostat releases
-- each Series once a period.
update public.series set status = 'active',
  decimals = case
    when publisher_series_code = 'jvs_q_r21' then
      case publisher_options ->> 'indic_em' when 'JOBVAC' then 0 else 1 end
    when publisher_series_code = 'une_rt_m' then
      case publisher_options ->> 'unit' when 'THS_PER' then 0 else 1 end
    when publisher_series_code in ('isoc_eb_ai', 'isoc_eb_ain2', 'namq_10_a10_e', 'namq_10_pe', 'nasq_10_ki') then 2
    when publisher_series_code = 'namq_10_lp_ulc' then 3
    else 1
  end,
  usual_gap = case frequency
    when 'monthly' then interval '1 month'
    when 'quarterly' then interval '3 months'
    when 'yearly' then interval '1 year'
  end
where publisher_code = 'EUROSTAT' and computed_from is null;
