-- A public short reason for each failed check (ticket #19, Option C approved
-- by the Owner on 2026-11-29). The full technical error stays private in
-- `last_error`; the problem issues job, which reads only what a Visitor can
-- read, names the problem with this short reason instead. Its sentences come only
-- from the fixed list below, filled with the Publisher's name and an HTTP
-- status number, so nothing a Publisher, a key or an error message holds
-- can reach it.

alter table public.series_checks
  -- The short reason of the latest failed check; null after a success.
  add column failure_reason text;

grant select (failure_reason) on public.series_checks to anon, authenticated;

-- The fixed list. `p_kind` is what the collection found: one of the kinds of
-- `PublisherProblem` (supabase/functions/_shared/collectors/collector.ts), or
-- one the run adds (supabase/functions/_shared/nightly_collection.ts). Any
-- other kind, or a status that is not an HTTP status, reads "unexpected error".
create function public.short_failure_reason(p_kind text, p_status integer, p_publisher text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind = 'publisher_answered' and p_status between 100 and 599
      then format('%s answered %s', p_publisher, p_status)
    when p_kind = 'publisher_unreachable' then format('%s could not be reached', p_publisher)
    when p_kind = 'unexpected_answer' then format('%s''s answer had an unexpected shape', p_publisher)
    when p_kind = 'storing_failed' then 'storing the values failed'
    else 'unexpected error'
  end;
$$;

-- Same as 20261129120000_missed_checks.sql, plus the short reason.
drop function public.record_failed_check(bigint, text, timestamptz);

create function public.record_failed_check(
  p_series_id bigint,
  p_error text,
  p_reason_kind text,
  p_status integer,
  p_checked_at timestamptz
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_reason text;
begin
  select public.short_failure_reason(p_reason_kind, p_status, p.name)
  into strict v_reason
  from public.series s
  join public.publishers p on p.code = s.publisher_code
  where s.id = p_series_id;

  insert into public.series_checks as c
    (series_id, last_checked_at, consecutive_failed_nights, failing_since, last_error, failure_reason)
  values (p_series_id, p_checked_at, 1, p_checked_at, p_error, v_reason)
  on conflict (series_id) do update set
    consecutive_failed_nights = c.consecutive_failed_nights + case
      when c.last_checked_at > p_checked_at - interval '12 hours'
        and c.last_checked_at is distinct from c.last_success_at then 0
      else 1
    end,
    failing_since = coalesce(c.failing_since, p_checked_at),
    last_checked_at = p_checked_at,
    last_error = p_error,
    failure_reason = v_reason;

  perform public.update_series_problem(p_series_id, p_checked_at);
end;
$$;

revoke execute on function public.record_failed_check(bigint, text, text, integer, timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_failed_check(bigint, text, text, integer, timestamptz) to service_role;

-- A successful check clears the short reason, as `record_successful_check`
-- clears `last_error`, in the same transaction.
create function public.clear_failure_reason()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A successful check sets both moments to the same time.
  if new.last_success_at is not distinct from new.last_checked_at then
    new.failure_reason := null;
  end if;
  return new;
end;
$$;

create trigger clear_failure_reason
before update on public.series_checks
for each row execute function public.clear_failure_reason();
