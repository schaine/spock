-- The nine Watched relationships, as reference data every screen and check
-- reads from one place (issue #151, spec #149): each one's question, kind,
-- section of the Signals dashboard and Indicators, in the order of
-- docs/research/starter-indicators.md ("Watched relationships").
--
-- The checks' tickets (#124 to #126, spec #115) extend these tables with what
-- they judge (how a gap is measured, a Pattern's worrying directions, its
-- count and its required Indicator) instead of making a second list.

create table public.watched_relationships (
  -- W1 to W9.
  number smallint primary key check (number between 1 and 9),
  question text not null,
  kind text not null check (kind in ('divergence', 'pattern')),
  -- The Signals dashboard's section: 1 Is AI arriving?, 2 Is AI replacing
  -- work?, 3 Who gets the gains?, 4 Are households and firms paying the price?
  section smallint not null check (section between 1 and 4)
);

create table public.watched_relationship_indicators (
  watched_relationship_number smallint not null references public.watched_relationships (number),
  indicator_number integer not null references public.indicators (number),
  -- A Divergence's Indicators: the two it compares (headline), those its
  -- sentence names (supporting) and an economy-wide yardstick (W3's total
  -- employment). A Pattern's Indicators have no role: they all count.
  role text check (role in ('headline', 'supporting', 'yardstick')),
  -- The order the Indicators are listed in.
  position smallint not null,
  primary key (watched_relationship_number, indicator_number),
  unique (watched_relationship_number, position)
);

insert into public.watched_relationships (number, question, kind, section) values
  (1, 'Are workers getting their share of AI''s gains?', 'divergence', 3),
  (2, 'Is AI investment replacing the jobs it targets?', 'pattern', 2),
  (3, 'Is the tech industry growing without hiring?', 'divergence', 2),
  (4, 'Are young people hit first?', 'divergence', 2),
  (5, 'Are employers hiring less without laying off yet?', 'divergence', 2),
  (6, 'Are households getting worried and cutting back?', 'pattern', 4),
  (7, 'Is the financial system turning against firms and households?', 'pattern', 4),
  (8, 'Is AI adoption showing up in productivity, and where first?', 'divergence', 1),
  (9, 'Is the AI boom paying for itself?', 'divergence', 1);

insert into public.watched_relationship_indicators
  (watched_relationship_number, indicator_number, role, position) values
  -- W1: productivity against real pay per hour; labour share and inequality alongside.
  (1, 7, 'headline', 1),
  (1, 8, 'headline', 2),
  (1, 9, 'supporting', 3),
  (1, 10, 'supporting', 4),
  -- W2: AI investment, adoption and spending up, employment in AI-exposed occupations down.
  (2, 20, null, 1),
  (2, 21, null, 2),
  (2, 22, null, 3),
  (2, 23, null, 4),
  (2, 25, null, 5),
  (2, 5, null, 6),
  -- W3: the information industry's output against its employment; total employment as yardstick.
  (3, 24, 'headline', 1),
  (3, 6, 'headline', 2),
  (3, 2, 'yardstick', 3),
  -- W4: youth unemployment against the overall rate.
  (4, 4, 'headline', 1),
  (4, 1, 'headline', 2),
  -- W5: job openings against unemployment.
  (5, 3, 'headline', 1),
  (5, 1, 'headline', 2),
  -- W6: unemployment fears, saving, consumption and disposable income.
  (6, 14, null, 1),
  (6, 13, null, 2),
  (6, 12, null, 3),
  (6, 11, null, 4),
  -- W7: lending standards, financial stress, failures, creations and arrears.
  (7, 17, null, 1),
  (7, 18, null, 2),
  (7, 15, null, 3),
  (7, 16, null, 4),
  (7, 19, null, 5),
  -- W8: productivity compared across the three Regions; adoption and IT investment named alongside.
  (8, 22, 'supporting', 1),
  (8, 21, 'supporting', 2),
  (8, 7, 'headline', 3),
  -- W9: revenue of AI model companies against hyperscaler spending; their margin named alongside.
  (9, 20, 'headline', 1),
  (9, 25, 'headline', 2),
  (9, 26, 'supporting', 3);

-- Read-only for Visitors (ADR 0002): only the collection, with the secret key, writes.
alter table public.watched_relationships enable row level security;
alter table public.watched_relationship_indicators enable row level security;

create policy "Anyone can read" on public.watched_relationships for select using (true);
create policy "Anyone can read" on public.watched_relationship_indicators for select using (true);
revoke insert, update, delete, truncate on public.watched_relationships, public.watched_relationship_indicators
  from anon, authenticated;
