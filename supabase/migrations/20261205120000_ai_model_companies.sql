-- AI model companies (Indicators 25 and 26, ticket #26, spec #15 stories 7,
-- 15 and 16): revenue and operating margin of CoreWeave and Anthropic, from
-- their filings to the SEC. Operating margin is computed by Spock: operating
-- income ÷ revenue.
--
-- Anthropic has filed no machine-readable figures yet: until its first
-- report, its figures are entered by the agent from its prospectus (decision
-- 23 of docs/research/starter-indicators.md), labelled with that source and
-- a link. The nightly run keeps asking the SEC; the first night the SEC has
-- figures, the Series switch to them by themselves.

-- 1. Documents that figures are entered from, by hand, until a Publisher
--    gives them in machine-readable form.
create table public.documents (
  code text primary key,
  -- How a figure from it is labelled on screen: "from the prospectus".
  label text not null,
  -- How the Update log names it: "Anthropic's prospectus of 19 November 2026".
  title text not null,
  link text not null
);

insert into public.documents (code, label, title, link) values
  ('anthropic_prospectus', 'from the prospectus', 'Anthropic''s prospectus of 19 November 2026',
    'https://www.sec.gov/Archives/edgar/data/2130357/000162828026074944/anthropicpbc-424b4.htm');

alter table public.series
  -- The document the Series' figures are entered from until the Publisher's
  -- first machine-readable report; null for the others.
  add column entered_from text references public.documents (code),
  -- When the Publisher's first machine-readable figures arrived, and the
  -- Series switched to them.
  add column first_report_at timestamptz,
  -- The last day the first report can be filed: if nothing has come by
  -- then, the Series is late and the Owner gets the usual problem issue.
  -- Without it, a report filed under another tag would go unnoticed.
  add column first_report_expected_by date,
  add constraint series_first_report_needs_document check (
    (first_report_at is null and first_report_expected_by is null) or entered_from is not null
  );

-- Figures entered from a Series' document, kept apart from the Publisher's
-- values: the collection never changes or withdraws them, and a Publisher's
-- value for the same period takes their place on screen.
create table public.document_figures (
  series_id bigint not null references public.series (id),
  -- First day of the period, as in series_values.
  period date not null,
  value numeric not null,
  primary key (series_id, period)
);

-- What screens show for each Series and period: the Publisher's value, or
-- else the figure entered from the Series' document, with its label and link.
create view public.values_shown with (security_invoker = true) as
select v.series_id, v.period, v.value, null::text as from_document, null::text as document_link
from public.series_values v
union all
select f.series_id, f.period, f.value, d.label, d.link
from public.document_figures f
join public.series s on s.id = f.series_id
join public.documents d on d.code = s.entered_from
where not exists (select 1 from public.series_values v where v.series_id = f.series_id and v.period = f.period);

-- Read-only for Visitors (ADR 0002).
alter table public.documents enable row level security;
alter table public.document_figures enable row level security;
create policy "Anyone can read" on public.documents for select using (true);
create policy "Anyone can read" on public.document_figures for select using (true);
revoke insert, update, delete, truncate on public.documents, public.document_figures from anon, authenticated;
revoke all on public.values_shown from anon, authenticated;
grant select on public.values_shown to anon, authenticated;

-- 2. Records a check that brought a Series' first machine-readable figures
--    (spec #15, story 16): a change-to-a-Series line in the Update log, the
--    switch, then the values as any check records them, in one transaction.
--    The daily issues job reads `first_report_at` and opens the Owner's
--    issue comparing them with the document's figures.
create function public.record_first_report_check(p_series_id bigint, p_values jsonb, p_checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_series record;
begin
  select public.label(s) as label, d.code as document, d.title as document_title
  into strict v_series
  from public.series s
  join public.documents d on d.code = s.entered_from
  where s.id = p_series_id and s.first_report_at is null
  for update of s;

  insert into public.update_log (logged_at, kind, series_id, sentence, details)
  values (p_checked_at, 'series_change', p_series_id,
    format('%s: now collected from its reports to the SEC, in place of %s',
      v_series.label, v_series.document_title),
    jsonb_build_object('change', 'first_report', 'document', v_series.document));

  update public.series set first_report_at = p_checked_at where id = p_series_id;

  perform public.record_successful_check(p_series_id, p_values, p_checked_at);
end;
$$;

revoke execute on function public.record_first_report_check(bigint, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.record_first_report_check(bigint, jsonb, timestamptz) to service_role;

-- 3. The operating margin's inputs say which part of the formula each is, so
--    the computation never depends on the order of the list.
update public.series set computed_from = jsonb_build_array(
  jsonb_build_object('role', 'operating_income', 'publisher', 'SEC', 'code', 'OperatingIncomeLoss',
    'options', publisher_options),
  jsonb_build_object('role', 'revenue', 'publisher', 'SEC',
    'code', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'options', publisher_options)
)
where indicator_number = 26 and publisher_series_code = 'operating_margin';

-- 4. Every Series of both Indicators is collected from tonight. Decimals:
--    revenue in whole millions, as the companies file it (CoreWeave's
--    earliest filings, whole thousands: those values keep their decimals in
--    sentences); the margin to one decimal ("5.7%"). Usual gap: one quarter.
--    Anthropic's Series wait for its first report, with its prospectus as
--    their document.
update public.series set status = 'active',
  decimals = case indicator_number when 25 then 0 else 1 end,
  usual_gap = interval '3 months',
  entered_from = case publisher_options ->> 'cik' when '2130357' then 'anthropic_prospectus' end,
  -- Anthropic's prospectus covers up to 30 September 2026, so its first
  -- report is its annual report for 2026 (form 10-K), due 90 days after the
  -- year ends for a newly listed company, 31 March 2027, plus the 15 days
  -- the SEC grants a company that asks for them (form 12b-25).
  first_report_expected_by = case publisher_options ->> 'cik' when '2130357' then date '2027-04-15' end
where indicator_number in (25, 26) and publisher_code = 'SEC';

-- 5. Same as 20261129200000_series_names_and_periods.sql, plus a Series
--    still waiting for its first report: late from the day after it was
--    expected, so a report filed under another tag does not go unnoticed.
create or replace function public.update_series_problem(p_series_id bigint, p_checked_at timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_check public.series_checks;
  v_series record;
  v_problem text;
begin
  select * into strict v_check from public.series_checks where series_id = p_series_id for update;

  select s.frequency, s.usual_gap, s.first_report_expected_by, p.name as publisher, public.label(s) as label,
    (select max(v.period) from public.series_values v where v.series_id = s.id) as latest_period
  into strict v_series
  from public.series s
  join public.publishers p on p.code = s.publisher_code
  where s.id = p_series_id;

  -- A failure is the more urgent problem: it is reported even while late.
  v_problem := case
    when v_check.consecutive_failed_nights >= 3 then 'failing'
    -- Due one usual gap after the last new value; late 1.5 gaps after that.
    when p_checked_at > v_check.last_new_value_at + v_series.usual_gap + v_series.usual_gap * 1.5 then 'late'
    -- Still waiting for its first report after the last day it could be filed.
    when v_series.latest_period is null
      and (p_checked_at at time zone 'Europe/Paris')::date > v_series.first_report_expected_by then 'late'
  end;

  if v_problem is not distinct from v_check.problem then
    null; -- Already reported: one line per problem, not one per night.
  elsif v_problem = 'failing' then
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    values (p_checked_at, 'missed_check', p_series_id,
      format('Missed check: %s could not be read for %s, %s nights in a row',
        v_series.publisher, v_series.label, v_check.consecutive_failed_nights),
      jsonb_build_object('problem', 'failing', 'since', v_check.failing_since,
        'failed_nights', v_check.consecutive_failed_nights));
  elsif v_problem = 'late' and v_series.latest_period is null then
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    values (p_checked_at, 'missed_check', p_series_id,
      format('Missed check: no first report from %s for %s; it was expected by %s',
        v_series.publisher, v_series.label, to_char(v_series.first_report_expected_by, 'FMDD FMMonth YYYY')),
      jsonb_build_object('problem', 'late', 'since', p_checked_at,
        'first_report_expected_by', v_series.first_report_expected_by));
  elsif v_problem = 'late' then
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    values (p_checked_at, 'missed_check', p_series_id,
      format('Missed check: no new value from %s for %s since %s; the latest is %s',
        v_series.publisher, v_series.label,
        to_char(v_check.last_new_value_at at time zone 'Europe/Paris', 'FMDD FMMonth YYYY'),
        public.format_period(v_series.latest_period, v_series.frequency)),
      jsonb_build_object('problem', 'late', 'since', p_checked_at,
        'last_new_value_at', v_check.last_new_value_at));
  elsif v_problem is null then
    insert into public.update_log (logged_at, kind, series_id, sentence, details)
    values (p_checked_at, 'missed_check', p_series_id,
      format('Back to normal: %s, from %s', v_series.label, v_series.publisher),
      jsonb_build_object('problem', 'back_to_normal', 'ended', v_check.problem));
  end if;

  update public.series_checks
  set problem = v_problem,
    problem_since = case
      when v_problem is not distinct from v_check.problem then v_check.problem_since
      when v_problem = 'failing' then v_check.failing_since
      when v_problem = 'late' then p_checked_at
    end,
    -- A late Series is noted at once; a failing one after more than a week,
    -- since a short outage leaves its figure current.
    not_updated_since = case
      when v_problem = 'late' or p_checked_at > v_check.failing_since + interval '7 days'
        then v_check.last_new_value_at
    end
  where series_id = p_series_id;
end;
$$;

-- Same as 20261129120000_missed_checks.sql, with the Series named by `label`.

