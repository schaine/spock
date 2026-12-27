-- A corrected Breadth, beside the one it corrects (follows ticket #155, ADR 0005, ADR 0007).
--
-- An Open Pattern's Breadth can change on a period already recorded: a
-- Revision, or an Indicator the Region starts to have. The new one is added
-- with the day it was found, and the earlier one stays.
alter table public.breadths drop constraint breadths_pkey;
alter table public.breadths add primary key (opening_id, period, found_on);

comment on table public.breadths is
  'A Pattern''s Breadth on each period it changed while open. Of several for one period, the one found last holds; the others are kept as they were found. The Breadth now is the one found last for the latest period.';
