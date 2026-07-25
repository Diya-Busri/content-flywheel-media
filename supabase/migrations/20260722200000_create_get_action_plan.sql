-- Zolop: action-plan read RPC (Phase 6, Task 6.3)
--
-- Returns the goal's active plan and its ordered items as one resource —
-- one network request, one consistent snapshot (a single SQL statement,
-- STABLE, same reasoning as get_current_direction, Task 5.1) — rather
-- than the two separate direct-table reads originally proposed for this
-- task. security invoker: select remains directly granted to
-- authenticated on both tables (Task 6.2 only locked down
-- insert/update/delete), so this reuses the caller's own existing read
-- access rather than needing elevated privilege. The explicit
-- ap.user_id = auth.uid() check is redundant with RLS but kept for
-- clarity, matching get_blocked_accounts' identical posture.
--
-- Returns zero rows (not an error) when the goal has no active plan —
-- callers treat an empty result as "not generated yet", the same
-- "empty means genuinely absent" convention used throughout this schema.
create or replace function public.get_action_plan(p_user_goal_id uuid)
returns table (
  plan_id uuid,
  status text,
  generated_for_stage text,
  template_version integer,
  generated_at timestamptz,
  items jsonb
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    ap.id,
    ap.status,
    ap.generated_for_stage,
    ap.template_version,
    ap.generated_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', api.id,
        'position', api.position,
        'step_slug', api.step_slug,
        'title', api.title,
        'description', api.description,
        'is_complete', api.is_complete,
        'completed_at', api.completed_at
      ) order by api.position)
      from public.action_plan_items api
      where api.action_plan_id = ap.id
    ), '[]'::jsonb) as items
  from public.action_plans ap
  where ap.user_goal_id = p_user_goal_id
    and ap.user_id = auth.uid()
    and ap.status = 'active';
$$;

comment on function public.get_action_plan is
  'The caller''s own active plan (and its ordered items) for one goal, as
   a single consistent snapshot. Returns zero rows when no active plan
   exists yet — not an error. security invoker, reusing the caller''s
   own existing select grant on action_plans/action_plan_items.';

grant execute on function public.get_action_plan(uuid) to authenticated;
revoke execute on function public.get_action_plan(uuid) from anon;
revoke execute on function public.get_action_plan(uuid) from public;
