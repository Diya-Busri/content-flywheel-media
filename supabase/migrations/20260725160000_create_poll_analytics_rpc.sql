-- Zolop: Phase 10, Task 10.8 — honest validation analytics (author-only)
--
-- Aggregate-only, exactly as poll_responses' own migration comment
-- (Task 10.2) foreshadowed: "Future aggregate-only analytics (Task 10.8)
-- are explicitly a separate, not-yet-built concern." Author-only, not
-- public: chosen after an explicit visibility-model comparison, on
-- independent grounds — (1) it is the only model requiring zero new
-- privilege, since poll_responses' own SELECT RLS (Task 10.2) already
-- lets a poll's author read every response to their own poll; a public
-- model would require the first-ever SECURITY DEFINER surface over
-- poll_responses; (2) Task 10.4 already made a deliberate choice to
-- exclude all response-interaction state from the poll feed payload —
-- public aggregates would be a strictly bigger version of the exposure
-- that decision declined to add; (3) publicly visible running tallies
-- measurably bias subsequent responses (bandwagon effect), working
-- against "honest" validation specifically, not just "validation".
--
-- SECURITY INVOKER: this function adds no privilege beyond what
-- poll_responses' own RLS already grants the caller. The explicit
-- authorization check below does not replace that RLS — it exists solely
-- to prevent a non-author caller from silently receiving a misleadingly
-- partial aggregate (their own RLS-scoped view would only ever contain
-- their own single response row, not the true total). The underlying row
-- access is, and remains, governed entirely by poll_responses' existing
-- policy.
--
-- Dense by construction, not by a secondary zero-fill step: four
-- independent COUNT(*) FILTER (...) expressions in one ungrouped
-- aggregate row, not GROUP BY response — a GROUP BY would produce a
-- sparse result (no row at all for a response value with zero
-- occurrences). Standard SQL aggregate semantics guarantee exactly one
-- row even over an empty poll_responses set, with COUNT(*) returning 0,
-- not null, for each filter.
--
-- No responder identities, raw rows, or feedback text are returned —
-- the query never selects poll_responses.user_id or .feedback_text at
-- all, only .response (for the filter predicates). No schema change, no
-- trigger, no persisted counters, no feed payload change, no
-- notification work, no analytics caching, no UI.

create function public.get_poll_analytics(p_poll_id uuid)
returns table (
  yes_count bigint,
  maybe_count bigint,
  no_count bigint,
  feedback_count bigint,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  -- Same generic exception for "poll not found" and "not the author" —
  -- deliberately not distinguished, so this RPC cannot be used to
  -- enumerate which poll ids exist.
  if not exists (
    select 1 from public.feed_items fi
    where fi.id = p_poll_id and fi.author_id = auth.uid()
  ) then
    raise exception 'Only the poll''s own author can view its analytics.';
  end if;

  return query
  select
    count(*) filter (where pr.response = 'yes') as yes_count,
    count(*) filter (where pr.response = 'maybe') as maybe_count,
    count(*) filter (where pr.response = 'no') as no_count,
    count(*) filter (where pr.response = 'feedback') as feedback_count,
    count(*) as total_count
  from public.poll_responses pr
  where pr.poll_id = p_poll_id;
end;
$$;

-- anon is auto-granted execute on any new function at creation time,
-- independent of any explicit grant — see Task 9.5/10.6/10.7's own
-- comments on this gotcha.
revoke execute on function public.get_poll_analytics(uuid) from public;
revoke execute on function public.get_poll_analytics(uuid) from anon;
grant execute on function public.get_poll_analytics(uuid) to authenticated;

comment on function public.get_poll_analytics is
  'Author-only aggregate response counts for a poll (Task 10.8): yes/
   maybe/no/feedback counts plus a total, always a single dense row
   (zero-filled for categories with no responses), never individual rows,
   responder identity, or feedback text. SECURITY INVOKER — the explicit
   author check exists only to prevent a non-author caller from silently
   receiving a misleadingly partial aggregate (their own RLS-scoped view
   of poll_responses would return only their own row, not the true
   total); it does not replace or widen poll_responses'' own RLS, which
   remains the sole governor of row-level access. Same exception for a
   nonexistent poll and a poll owned by someone else, to avoid id
   enumeration. No schema change, no trigger, no persisted counters, no
   feed payload change.';
