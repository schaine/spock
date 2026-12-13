-- Divergences, first one: W4 "Are young people hit first?" (ticket #124,
-- spec #115, ADR 0007).
--
-- How each Divergence's gap is measured, as reference data beside its
-- Indicators. The gap is taken between the Series judged of its two headline
-- Indicators in a Region, the first (by position) against the second. W4:
-- youth unemployment (4) minus the overall rate (1), in points. The other
-- Divergences get theirs with #125 (ratio of indexes, ratio, openings per
-- unemployed person, Region against Region); until then they are not judged.
alter table public.watched_relationships add column gap text
  check (gap in ('difference_in_points'));

comment on column public.watched_relationships.gap is
  'How a Divergence''s gap is measured between its two headline Indicators, the first minus the second for a difference in points; null for a Pattern, or a Divergence not judged yet.';

update public.watched_relationships set gap = 'difference_in_points' where number = 4;

-- A Divergence's openings name the relationship, not an Indicator; their
-- based_on holds, for each release, both Indicators' values (by Indicator
-- number), the gap, the gap a year earlier and the change.
comment on column public.openings.based_on is
  'The two releases it was based on. Unusual value: period and value; for a change over a year, also the value a year earlier and the change, in points or per cent as its sentence says. Divergence: period, values (by Indicator number), gap, gap a year earlier and change.';
