-- Zolop: Phase 12, Task 12.3/12.4 — get_weekly_review
--
-- One row, two relational columns (period_start/period_end) plus one
-- jsonb column (review) holding every section — the approved contract:
-- deliberately not independent top-level RPC fields, so a future phase
-- can add a new section, or a new key inside an existing one, with a
-- CREATE OR REPLACE FUNCTION body-only change, never a return-shape
-- (and therefore DROP FUNCTION + CREATE FUNCTION) change. This is the
-- exact lesson get_profile_by_username's own three-times-changed return
-- shape already taught this schema, applied up front here instead of
-- learned again later.
--
-- period_start/period_end are computed server-side (now() - interval
-- '7 days' to now()), never client-supplied — the same "don't trust the
-- client with time" reasoning app_events' own created_at column already
-- follows.
--
-- SECURITY INVOKER: every underlying query explicitly filters to
-- auth.uid() itself (not merely relying on each table's own RLS to do
-- it), so no elevation is needed or wanted — matching feed_items_is_
-- visible_to's own reasoning for why invoker is correct when a function
-- adds no privilege beyond what the caller already has.
--
-- suggested_next_action (Task 12.4) lives entirely here — the lowest-
-- position, incomplete item of the caller's own *active* plan, null when
-- there is no active plan or nothing left incomplete. get_action_plan()
-- is not modified; this keeps that API scoped to action plans only, per
-- the approved architecture.
--
-- completed_items is scoped to the caller's action_plan_items generally
-- (any plan, not only the active one) — a plan can be archived
-- (regenerated on goal-stage change) between when an item was completed
-- and when the review runs, and work actually done in the window should
-- still show up as completed. outstanding_items and suggested_next_
-- action, by contrast, are scoped to the active plan only, since only
-- the active plan represents "what's next."

create or replace function public.get_weekly_review()
returns table (
  period_start timestamptz,
  period_end timestamptz,
  review jsonb
)
language plpgsql
security invoker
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
  'Task 12.3/12.4 — self-scoped weekly review, SECURITY INVOKER. Returns
   one row: period_start/period_end (server-computed trailing 7-day
   window, never client-supplied) plus one review jsonb document holding
   completed_items, outstanding_items, suggested_next_action, poll_
   participation, community_participation, and progress_summary — the
   approved single-document contract, not independent top-level fields,
   so future sections can be added without a signature change.
   suggested_next_action lives entirely here; get_action_plan() is
   unmodified.';

revoke all on function public.get_weekly_review() from public, anon;
grant execute on function public.get_weekly_review() to authenticated;
