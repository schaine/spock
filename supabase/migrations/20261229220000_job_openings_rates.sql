-- Job openings (Indicator 3) as a rate in every Region (ticket #214, ADR
-- 0008): unfilled jobs as a percentage of all jobs, filled or not, so that
-- the three Regions are on the Same scale. The Series were chosen in
-- docs/research/matching-series-for-region-comparisons.md.
--
-- New rates are new Series, never an old one with new options: a night would
-- otherwise record every value that differs as a Revision its Publisher
-- never made.

-- 1. A Series Spock no longer follows is "retired": not collected and not
--    shown, but kept, because the Update log is kept forever (ADR 0005).
alter table public.series drop constraint series_status_check;
alter table public.series add constraint series_status_check
  check (status in ('coming_soon', 'active', 'retired'));

-- 2. The counts stay for W5 only, which divides them by the number of
--    unemployed people (ADR 0007): named, since the rate is now the
--    Indicator itself, and off the Data dashboard and the checks.
update public.series set
  name = 'number of job openings',
  for_watched_relationships_only = true,
  judged = false
where publisher_series_code = 'JTSJOL'
  or publisher_options @> '{"indic_em": "JOBVAC", "nace_r2_1": "B-T", "geo": "FR"}';

-- 3. No longer followed: the industry counts, and the EU's unadjusted rate.
update public.series set status = 'retired', judged = false
where publisher_series_code = 'JTU5100JOL'
  or (publisher_options @> '{"indic_em": "JOBVAC", "geo": "FR"}' and publisher_options ->> 'nace_r2_1' <> 'B-T')
  or publisher_options @> '{"indic_em": "JVR", "nace_r2_1": "B-T", "s_adj": "NSA", "geo": "EU27_2020"}';

insert into public.update_log (kind, series_id, sentence, details)
select 'series_change', s.id,
  format('%s: no longer collected. Spock now follows job openings as a rate in every Region', public.label(s)),
  '{"retired": true}'::jsonb
from public.series s
where s.status = 'retired'
order by s.id;

-- 4. The EU's industry rates stay, named as in France: every Series of the
--    Indicator is now a rate, so the name no longer says it.
update public.series set name = replace(name, 'vacancy rate, ', '')
where indicator_number = 3 and region_code = 'EU' and status = 'active';

-- 5. The rates. Totals are seasonally adjusted in the three Regions.
--    Industries are not, since Eurostat has no adjusted ones for the EU.
--    Each option set was checked on Eurostat's API on 2026-12-29: it picks
--    exactly one series with values. Both Publishers give one decimal.
insert into public.series (
  indicator_number, region_code, publisher_code, publisher_series_code, publisher_options, name, industry_code,
  frequency, unit, seasonally_adjusted, wave, decimals, usual_gap, judged, status
) values
  (3, 'US', 'FRED', 'JTSJOR', '{}'::jsonb, null, null, 'monthly', 'percent', true, 1, 1, interval '1 month', true, 'active'),
  (3, 'US', 'FRED', 'JTU5100JOR', '{}'::jsonb, 'information', null, 'monthly', 'percent', false, 1, 1, interval '1 month', false, 'active'),
  (3, 'FR', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"B-T","sizeclas":"TOTAL","s_adj":"SA","indic_em":"JVR","geo":"FR"}'::jsonb, null, null, 'quarterly', 'percent', true, 1, 1, interval '3 months', true, 'active'),
  (3, 'FR', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"J","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JVR","geo":"FR"}'::jsonb, 'publishing, broadcasting and content', 'information_and_communication', 'quarterly', 'percent', false, 1, 1, interval '3 months', false, 'active'),
  (3, 'FR', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"K","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JVR","geo":"FR"}'::jsonb, 'telecoms, IT and information services', 'information_and_communication', 'quarterly', 'percent', false, 1, 1, interval '3 months', false, 'active'),
  (3, 'FR', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"N_O","sizeclas":"TOTAL","s_adj":"NSA","indic_em":"JVR","geo":"FR"}'::jsonb, 'professional, scientific, technical, administrative and support services', 'professional_and_support_services', 'quarterly', 'percent', false, 1, 1, interval '3 months', false, 'active'),
  (3, 'EU', 'EUROSTAT', 'jvs_q_r21', '{"nace_r2_1":"B-T","sizeclas":"TOTAL","s_adj":"SA","indic_em":"JVR","geo":"EU27_2020"}'::jsonb, null, null, 'quarterly', 'percent', true, 1, 1, interval '3 months', true, 'active');

-- 6. W5 in the EU compares two rates: the adjusted one, like the
--    unemployment rate it is divided by. The US and France keep the counts.
update public.divergence_series d set series_id = adjusted.id
from public.series unadjusted, public.series adjusted
where d.series_id = unadjusted.id
  and unadjusted.status = 'retired' and unadjusted.region_code = 'EU'
  and adjusted.indicator_number = 3 and adjusted.region_code = 'EU' and adjusted.name is null;

-- 7. The next checks judge the rates for the first time: with no check
--    status, what they find in the past is labelled as found that day and
--    opens no issue for the Owner, as for any Series judged for the first
--    time. Those recorded from the counts that the rates do not open are
--    marked "No longer met after a change to the checks" (ADR 0007).
--    The same goes for W5 in the EU, whose Series changes in step 6.
delete from public.check_status
where (kind = 'unusual_value' and indicator_number = 3)
  or (kind = 'divergence' and watched_relationship_number = 5 and region_code = 'EU');

-- 8. France's change of method in the fourth quarter of 2015 (ADR 0006):
--    its quality report says that a better correction of missing answers
--    raised the raw figures from then on, and was not carried back (unlike
--    the wider coverage of 2018, which was, and is no Break). Source:
--    https://ec.europa.eu/eurostat/cache/metadata/en/jvs_esqrs_fr.htm,
--    sections 6.3 and 8.3. It gives no measured effect, so each label comes
--    from the step at the Break against the Series' usual move.
insert into public.breaks (series_id, period, importance, explanation)
select s.id, date '2015-10-01', k.importance,
  'From this quarter, the French survey corrects better for employers who do not answer, which raised the job openings it counts; earlier quarters were not recomputed'
from (values
  ('JVR', 'B-T', 'SA', 'minor'),     -- 1.1 → 1.2, usual move 0.1 (1.0×)
  ('JOBVAC', 'B-T', 'NSA', 'minor'), -- 176,833 → 211,440, usual move 18,102 (1.9×)
  ('JVR', 'J', 'NSA', 'major'),      -- 1.1 → 2.0, usual move 0.2 (4.5×)
  ('JVR', 'K', 'NSA', 'major'),      -- 1.8 → 3.2, usual move 0.3 (4.7×)
  ('JVR', 'N_O', 'NSA', 'major')     -- 1.1 → 1.4, usual move 0.1 (3.0×)
) as k (indic_em, nace, s_adj, importance)
join public.series s on s.publisher_series_code = 'jvs_q_r21' and s.region_code = 'FR'
  and s.publisher_options ->> 'indic_em' = k.indic_em
  and s.publisher_options ->> 'nace_r2_1' = k.nace
  and s.publisher_options ->> 's_adj' = k.s_adj;

-- 9. An option set or a code above that matches nothing stops the migration.
do $$
begin
  if (select count(*) from public.series where status = 'retired') <> 5
    or (select count(*) from public.series where name = 'number of job openings') <> 2
    or (select count(*) from public.series where indicator_number = 3 and judged) <> 3
    or (select count(*) from public.divergence_series d join public.series s on s.id = d.series_id
        where s.indicator_number = 3 and s.status = 'active') <> 3
    or (select count(*) from public.breaks b join public.series s on s.id = b.series_id
        where s.indicator_number = 3) <> 5
  then
    raise exception 'The Series of job openings are not as expected';
  end if;
end;
$$;
