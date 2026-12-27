-- A Publisher that closes its service for a while, and says so, reads "is
-- temporarily closed" instead of "had an unexpected shape" (issue #197,
-- wording approved by the Owner on 2026-12-27). Same as in
-- 20261129180000_failure_reasons.sql, plus the kind `publisher_closed`.
create or replace function public.short_failure_reason(p_kind text, p_status integer, p_publisher text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind = 'publisher_answered' and p_status between 100 and 599
      then format('%s answered %s', p_publisher, p_status)
    when p_kind = 'publisher_unreachable' then format('%s could not be reached', p_publisher)
    when p_kind = 'publisher_closed' then format('%s is temporarily closed', p_publisher)
    when p_kind = 'unexpected_answer' then format('%s''s answer had an unexpected shape', p_publisher)
    when p_kind = 'storing_failed' then 'storing the values failed'
    else 'unexpected error'
  end;
$$;
