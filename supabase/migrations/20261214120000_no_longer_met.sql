-- Unusual values and Divergences no longer met (ticket #120, ADR 0007,
-- ADR 0005): nothing is ever deleted. When a recorded one would no longer
-- open, it keeps its row, values and sentence, and gets a dated mark: "No
-- longer met after the Revision of [date]" when a Publisher revised its
-- figures, or "No longer met after a change to the checks of [date]" when
-- Spock's own rules changed (the Owner's words, 2026-12-13).
alter table public.openings add column no_longer_met_mark text;

comment on column public.openings.no_longer_met_on is
  'The day in Paris of the Revision, or of the change to the checks, after which it would no longer open.';
comment on column public.openings.no_longer_met_mark is
  'The dated mark a Visitor reads: "No longer met after the Revision of [date]" or "No longer met after a change to the checks of [date]".';

alter table public.openings add constraint openings_no_longer_met_dated
  check ((no_longer_met_on is null) = (no_longer_met_mark is null));
