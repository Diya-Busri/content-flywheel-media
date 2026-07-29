-- Zolop: Momentum (Option B) — get_progress_activity
--
-- A per-week activity series backing the self-facing momentum strip on the
-- owner's own Profile. Returns one row per trailing 7-day bucket for the
-- last p_weeks weeks (ordered oldest-first), each with a count of the
-- caller's own progress updates created in that bucket.
--
-- Counts from progress_events (event_type = 'progress_update_created') —
-- the SAME source get_weekly_review's progress_updates_count uses — so the
-- most-recent bucket equals the "N this week" number the momentum element
-- already shows. progress_events is an append-only activity log, so the
-- strip reflects updates *created* per week (a pure momentum signal),
-- unaffected by a later soft-delete: the intended "how much have I been
-- moving" semantics, matching the weekly review rather than the live
-- progress_updates row set.
--
-- Buckets are half-open [start, end): an event on a boundary is counted in
-- exactly one bucket, never two. bucket 0 = [now() - 7 days, now()), the
-- same trailing window get_weekly_review uses (its inclusive <= now() upper
-- bound vs this exclusive < now() differ only for an event at the exact
-- instant of now(), which cannot occur).
--
-- p_weeks is the only client input and is clamped server-side to [1, 12];
-- identity is auth.uid() and time is now(), never client-supplied — the
-- same "don't trust the client with identity or time" reasoning
-- get_weekly_review follows.
--
-- SECURITY INVOKER: the query filters to auth.uid() itself and reads only
-- progress_events, which already has a self-only SELECT policy ("Users can
-- read their own progress events"), so no elevation is needed or wanted —
-- matching get_weekly_review's own invoker rationale.

create or replace function public.get_progress_activity(p_weeks integer default 8)
returns table (
  bucket_start timestamptz,
  bucket_end timestamptz,
  update_count integer
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_weeks integer := least(greatest(coalesce(p_weeks, 8), 1), 12);
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Not authenticated.';
  end if;

  return query
  select
    b.bucket_start,
    b.bucket_end,
    (
      select count(*)::integer
      from public.progress_events pe
      where pe.user_id = v_user_id
        and pe.event_type = 'progress_update_created'
        and pe.created_at >= b.bucket_start
        and pe.created_at < b.bucket_end
    ) as update_count
  from (
    select
      v_now - ((g.i + 1) * interval '7 days') as bucket_start,
      v_now - (g.i * interval '7 days') as bucket_end
    from generate_series(0, v_weeks - 1) as g(i)
  ) as b
  order by b.bucket_start asc;
end;
$$;

comment on function public.get_progress_activity is
  'Momentum (Option B) — self-scoped per-week progress activity, SECURITY
   INVOKER. Returns one row per trailing 7-day bucket for the last p_weeks
   weeks (p_weeks clamped server-side to [1,12], default 8), ordered
   oldest-first, each with update_count = the caller''s own progress
   updates created in that half-open [start, end) window. Counts from
   progress_events (event_type = progress_update_created), the same source
   as get_weekly_review''s progress_updates_count, so the most-recent
   bucket matches the weekly "this week" number. Identity is auth.uid(),
   time is now() — never client-supplied.';

revoke all on function public.get_progress_activity(integer) from public, anon;
grant execute on function public.get_progress_activity(integer) to authenticated;
