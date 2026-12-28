-- The day Spock found an Unusual value, a Divergence or a Pattern no longer
-- Open (ticket #121, ADR 0007), for the Owner's weekly summary of what ended.
-- `ended_period` cannot say it: it is the release that ended it, often weeks
-- before the night the Publisher gave it.
alter table public.openings add column no_longer_open_on date;

-- Those already ended keep none: the day was not recorded, and is not made up.
comment on column public.openings.no_longer_open_on is
  'The day in Paris the nightly run found it no longer Open: ended, or no longer met while still Open. Null while Open, and for those that ended before Spock recorded this day (ticket #121).';

alter table public.openings add constraint openings_no_longer_open_ended_or_no_longer_met
  check (no_longer_open_on is null or ended_period is not null or no_longer_met_on is not null);
