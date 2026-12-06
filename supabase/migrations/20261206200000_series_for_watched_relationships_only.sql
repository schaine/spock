-- Series collected only to compute a Watched relationship are left off the
-- Data dashboard (spec #71, story 52; ticket #78): each card shows the
-- Indicator itself. Today these are the numbers of unemployed people, which
-- W5 divides job openings by (docs/research/starter-indicators.md, "How
-- Watched relationships are calculated").

alter table public.series
  add column for_watched_relationships_only boolean not null default false;

update public.series set for_watched_relationships_only = true
where indicator_number = 1 and name = 'number of unemployed people';
