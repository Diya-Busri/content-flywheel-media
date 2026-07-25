-- Zolop: Phase 12, Task 12.3 — fix get_weekly_review's poll join visibility gap
--
-- Found during this task's own verification, not anticipated in
-- planning: SECURITY INVOKER meant the poll_participation.responses join
-- to public.polls respected that table's own third-party visibility RLS
-- (feed_items_is_visible_to, keyed off the poll *author's* relationship
-- to the caller) — but a weekly review is about the caller's own past
-- actions, and "I responded to this poll" is the caller's own fact,
-- unrelated to whether they currently satisfy some visibility
-- relationship with the poll's author. poll_responses' own SELECT policy
-- already lets a responder read their own response row regardless of the
-- poll's current visibility; the polls join for the question text was
-- the one place this function's SECURITY INVOKER choice silently dropped
-- data the caller is plainly entitled to see.
--
-- Fixed by switching to SECURITY DEFINER — the same justification
-- get_profile_by_username already established for this schema: the
-- query's own filtering (every subquery here is hardcoded to v_user_id,
-- never parameterized) is what enforces correctness, not the security
-- mode; elevating only removes an incidental restriction that was never
-- meant to gate a user's own historical record, it does not widen what
-- data is reachable, since nothing here reads anything not already
-- scoped to auth.uid() at the moment the function begins.
--
-- No other change: the query body, return shape, and every other table's
-- access pattern (action_plans/action_plan_items/progress_events/
-- community_members) are already strictly self-scoped by their own
-- explicit v_user_id filters and are unaffected by this change.

create or replace function public.get_weekly_review()
returns table (
  period_start timestamptz,
  period_end timestamptz,
  review jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_period_start timestamptz := now() - interval '7 days';
  v_period_end timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Not authenticated.';
  end if;

  return query
  select
    v_period_start,
    v_period_end,
    jsonb_build_object(
      'completed_items', coalesce((
        select jsonb_agg(
          jsonb_build_object('id', api.id, 'title', api.title, 'completed_at', api.completed_at)
          order by api.completed_at desc
        )
        from public.action_plan_items api
        join public.action_plans ap on ap.id = api.action_plan_id
        where ap.user_id = v_user_id
          and api.is_complete = true
          and api.completed_at >= v_period_start
          and api.completed_at <= v_period_end
      ), '[]'::jsonb),
      'outstanding_items', coalesce((
        select jsonb_agg(
          jsonb_build_object('id', api.id, 'title', api.title, 'position', api.position)
          order by api.position
        )
        from public.action_plan_items api
        join public.action_plans ap on ap.id = api.action_plan_id
        where ap.user_id = v_user_id
          and ap.status = 'active'
          and api.is_complete = false
      ), '[]'::jsonb),
      'suggested_next_action', (
        select jsonb_build_object('id', api.id, 'title', api.title, 'description', api.description)
        from public.action_plan_items api
        join public.action_plans ap on ap.id = api.action_plan_id
        where ap.user_id = v_user_id
          and ap.status = 'active'
          and api.is_complete = false
        order by api.position asc
        limit 1
      ),
      'poll_participation', jsonb_build_object(
        'responded_count', (
          select count(*)
          from public.poll_responses pr
          where pr.user_id = v_user_id
            and pr.created_at >= v_period_start
            and pr.created_at <= v_period_end
        ),
        'responses', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'poll_id', pr.poll_id, 'question', pl.question,
              'response', pr.response, 'responded_at', pr.created_at
            )
            order by pr.created_at desc
          )
          from public.poll_responses pr
          join public.polls pl on pl.id = pr.poll_id
          where pr.user_id = v_user_id
            and pr.created_at >= v_period_start
            and pr.created_at <= v_period_end
        ), '[]'::jsonb)
      ),
      'community_participation', jsonb_build_object(
        'communities_joined_count', (
          select count(*)
          from public.community_members cm
          where cm.user_id = v_user_id
            and cm.joined_at >= v_period_start
            and cm.joined_at <= v_period_end
        )
      ),
      'progress_summary', jsonb_build_object(
        'progress_updates_count', (
          select count(*)
          from public.progress_events pe
          where pe.user_id = v_user_id
            and pe.event_type = 'progress_update_created'
            and pe.created_at >= v_period_start
            and pe.created_at <= v_period_end
        )
      )
    );
end;
$$;

comment on function public.get_weekly_review is
  'Task 12.3/12.4 — self-scoped weekly review, SECURITY DEFINER (fixed
   from invoker in 20260728130000 — see that migration''s own comment for
   why: the poll question join must not depend on the poll author''s
   current visibility relationship with the caller). Returns one row:
   period_start/period_end (server-computed trailing 7-day window, never
   client-supplied) plus one review jsonb document holding
   completed_items, outstanding_items, suggested_next_action, poll_
   participation, community_participation, and progress_summary.
   Every underlying query is hardcoded to auth.uid() captured at entry,
   never parameterized — elevation does not widen reachable data.
   get_action_plan() is unmodified.';

revoke all on function public.get_weekly_review() from public, anon;
grant execute on function public.get_weekly_review() to authenticated;
