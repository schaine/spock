-- Patterns: W2, W6 and W7, with Breadth (ticket #126, spec #115, ADR 0007).
--
-- An Indicator points the worrying way when it has an open Unusual value in
-- the direction below. A Pattern opens in a Region when enough of its
-- Indicators point the worrying way at once, and ends when they no longer
-- do:
-- - W2: employment in AI-exposed occupations (5) down, required, and at
--   least 2 of these up: hyperscaler spending (20), IT investment (21), firms
--   using AI (22), data-centre construction (23), revenue of AI model
--   companies (25);
-- - W6: at least 2 of 4: unemployment fears (14) up, saving rate (13) up,
--   real consumption (12) down, real disposable income (11) down;
-- - W7: at least 3 of 5: lending standards (17) tighter, financial stress
--   (18) up, business failures (15) up, new business creations (16) down,
--   household arrears (19) up.

-- 1. What each Pattern counts, in the reference data of the Watched relationships.
alter table public.watched_relationships add column pattern_count smallint check (pattern_count > 0);
alter table public.watched_relationships add column pattern_name text;
comment on column public.watched_relationships.pattern_count is
  'A Pattern''s count: how many of its Indicators that are not required must point the worrying way for it to open. Null for a Divergence.';
comment on column public.watched_relationships.pattern_name is
  'How a Pattern''s sentence names it, followed by the Region. Null for a Divergence.';

update public.watched_relationships set pattern_count = 2,
  pattern_name = 'AI investment against jobs in AI-exposed occupations' where number = 2;
update public.watched_relationships set pattern_count = 2,
  pattern_name = 'Households'' fears, saving, spending and income' where number = 6;
update public.watched_relationships set pattern_count = 3,
  pattern_name = 'Credit, financial stress, failures, creations and arrears' where number = 7;

alter table public.watched_relationship_indicators add column worrying_direction text
  check (worrying_direction in ('up', 'down'));
alter table public.watched_relationship_indicators add column worrying_words text;
alter table public.watched_relationship_indicators add column required boolean not null default false;
comment on column public.watched_relationship_indicators.worrying_direction is
  'A Pattern''s Indicator: the direction of an open Unusual value that makes it point the worrying way. Null for a Divergence.';
comment on column public.watched_relationship_indicators.worrying_words is
  'How the sentence says the worrying direction, when not "up" or "down": lending standards are "tighter".';
comment on column public.watched_relationship_indicators.required is
  'A Pattern''s Indicator that must point the worrying way for it to open, outside its count: employment in AI-exposed occupations (5) for W2.';

update public.watched_relationship_indicators set worrying_direction = 'up'
  where watched_relationship_number = 2 and indicator_number in (20, 21, 22, 23, 25);
update public.watched_relationship_indicators set worrying_direction = 'down', required = true
  where watched_relationship_number = 2 and indicator_number = 5;
update public.watched_relationship_indicators set worrying_direction = 'up'
  where watched_relationship_number = 6 and indicator_number in (14, 13);
update public.watched_relationship_indicators set worrying_direction = 'down'
  where watched_relationship_number = 6 and indicator_number in (12, 11);
-- Every lending standards Series judged gives the net share of banks tightening: up is tighter.
update public.watched_relationship_indicators set worrying_direction = 'up', worrying_words = 'tighter'
  where watched_relationship_number = 7 and indicator_number = 17;
update public.watched_relationship_indicators set worrying_direction = 'up'
  where watched_relationship_number = 7 and indicator_number in (18, 15, 19);
update public.watched_relationship_indicators set worrying_direction = 'down'
  where watched_relationship_number = 7 and indicator_number = 16;

-- 2. A Pattern has no direction of its own, and no Usual range: each of its
--    Indicators has its own.
alter table public.openings alter column direction drop not null;
alter table public.openings alter column basis drop not null;
alter table public.openings add constraint openings_pattern_has_no_direction
  check ((kind = 'pattern') = (direction is null and basis is null));

comment on column public.openings.based_on is
  'The releases it was based on: two in a row, or one for a yearly Series; for a daily or weekly Series, its monthly averages. Unusual value: period and value; for a change over a year, also the value a year earlier and the change, in points or per cent as its sentence says. Divergence: period, the two sides'' values (by Indicator number; by Region for W8), averaged over the period for a faster side, the gap, the gap a year earlier and the change. Pattern: the Unusual values pointing the worrying way when it opened, each with its Indicator, Region (null for worldwide), direction and the period it opened.';

-- 3. A Pattern's Breadth: how many of its Indicators point the worrying way,
--    out of those the Region has, recorded when it opens and each time it
--    changes while open. Read by Visitors; never deleted (ADR 0005).
create table public.breadths (
  opening_id bigint not null references public.openings (id),
  -- The period it changed: the period an Unusual value of one of its Indicators opened or ended.
  period date not null,
  pointing smallint not null check (pointing >= 0),
  -- The Pattern's Indicators the Region has, with enough history to be judged.
  out_of smallint not null check (out_of >= pointing),
  -- The day in Paris the nightly run found it.
  found_on date not null,
  primary key (opening_id, period)
);

alter table public.breadths enable row level security;
create policy "Anyone can read" on public.breadths for select using (true);
revoke insert, update, delete, truncate on public.breadths from anon, authenticated;
