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
  add constraint series_first_report_needs_document check (first_report_at is null or entered_from is not null);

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
  entered_from = case publisher_options ->> 'cik' when '2130357' then 'anthropic_prospectus' end
where indicator_number in (25, 26) and publisher_code = 'SEC';
