-- The checks' tables (spec #115, ADR 0007; ticket #117): the Unusual
-- values, Divergences and Patterns Spock opens, and each subject's check
-- status. Visitors read them; only the nightly run, with the secret key,
-- writes them (ADR 0002). Breadth history comes with the Patterns (#126).

-- One row per Unusual value, Divergence or Pattern, open or ended. Never
-- deleted (ADR 0005): a Revision adds a dated mark instead (#120).
create table public.openings (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('unusual_value', 'divergence', 'pattern')),
  -- The subject: an Indicator (Unusual value) or a Watched relationship.
  indicator_number integer references public.indicators (number),
  watched_relationship_number smallint references public.watched_relationships (number),
  -- Null for a worldwide Series, which counts for every Region.
  region_code text references public.regions (code),
  direction text not null check (direction in ('up', 'down')),
  -- The 95% rule, or a rule set by the Owner (#123).
  basis text not null check (basis in ('usual_range', 'owner_rule')),
  -- The release that opened it: the second in a row outside the Usual range.
  opened_period date not null,
  -- The day in Paris the nightly run found it.
  found_on date not null,
  -- Found on the first night the checks ran, looking back over the whole history.
  found_on_first_run boolean not null,
  -- "Found on [date], from today's figures" for those found on the first run.
  label text,
  -- The release that ended it: the second in a row back inside.
  ended_period date,
  -- "No longer met after the Revision of [date]" (#120).
  no_longer_met_on date,
  -- The releases it was based on: period, value, value a year earlier, change.
  based_on jsonb not null,
  usual_range_low numeric,
  usual_range_high numeric,
  -- ADR 0007's fixed factual sentence, with "Ended in..." once it ends.
  sentence text not null,
  check ((kind = 'unusual_value') = (indicator_number is not null and watched_relationship_number is null)),
  check ((kind <> 'unusual_value') = (watched_relationship_number is not null and indicator_number is null)),
  -- Each opening is recorded once, however many nights find it.
  unique nulls not distinct (kind, indicator_number, watched_relationship_number, region_code, opened_period)
);

-- Whether each subject in each Region could be judged at the latest run.
create table public.check_status (
  kind text not null check (kind in ('unusual_value', 'divergence', 'pattern')),
  indicator_number integer references public.indicators (number),
  watched_relationship_number smallint references public.watched_relationships (number),
  region_code text references public.regions (code),
  status text not null check (status in ('checked', 'too_little_history', 'missing_data')),
  checked_at timestamptz not null,
  unique nulls not distinct (kind, indicator_number, watched_relationship_number, region_code)
);

-- The Series the checks judge, one per Indicator and Region: its faster
-- Series, never an industry breakdown (ADR 0007). The US unemployment rate
-- first (#117); the others follow (#118, #122).
alter table public.series add column judged boolean not null default false;
update public.series set judged = true where publisher_code = 'FRED' and publisher_series_code = 'UNRATE';

-- Read-only for Visitors (ADR 0002): row level security on, a read policy,
-- no write policy.
alter table public.openings enable row level security;
alter table public.check_status enable row level security;
create policy "Anyone can read" on public.openings for select using (true);
create policy "Anyone can read" on public.check_status for select using (true);
revoke insert, update, delete, truncate on public.openings, public.check_status from anon, authenticated;
