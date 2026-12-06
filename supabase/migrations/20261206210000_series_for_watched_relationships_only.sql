-- Series collected only to compute a Watched relationship are left off the
-- Data dashboard (spec #71, story 52; ticket #78): each card shows the
-- Indicator itself. Today these are the numbers of unemployed people, which
-- W5 divides job openings by (docs/research/starter-indicators.md, "How
-- Watched relationships are calculated").
--
-- First merged as 20261206200000, the version of
-- 20261206200000_census_btos_ai_use.sql, merged just before it: Spock's
-- database refused it as a duplicate and never applied it, so it moves here.

alter table public.series
  add column for_watched_relationships_only boolean not null default false;

update public.series set for_watched_relationships_only = true
where indicator_number = 1 and name = 'number of unemployed people';
