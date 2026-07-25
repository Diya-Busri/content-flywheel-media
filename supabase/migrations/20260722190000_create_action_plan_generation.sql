-- Zolop: deterministic action-plan generation (Phase 6, Task 6.2)
--
-- Locks down Task 6.1's tables to RPC-only writes and adds the two
-- controlled write paths: generate_action_plan (create/regenerate) and
-- set_action_plan_item_completion (mark an item done/undone). No Edge
-- Function, no LLM call — the template content is a fixed, code-owned
-- mapping (action_plan_template_for_stage below), mirroring
-- goal_type_category's existing precedent of a deterministic SQL mapping
-- kept in sync by hand with a TypeScript source of truth in
-- packages/shared/src/action-plans.ts (see that file's own comment).

-- template_version -----------------------------------------------------
--
-- Both tables are empty (Task 6.1 shipped with no client writing to them
-- yet), so this NOT NULL column needs no default/backfill. Distinct from
-- generated_for_stage: a goal can stay on the same stage while the
-- deterministic catalogue itself changes in a later release — this column
-- is what lets future code detect that staleness, which stage-matching
-- alone cannot.
alter table public.action_plans add column template_version integer not null;

comment on column public.action_plans.template_version is
  'Which version of action_plan_template_for_stage''s (and
   packages/shared/src/action-plans.ts ACTION_PLAN_TEMPLATES'') content
   this plan was generated from. Bump both together, in sync, whenever the
   template catalogue''s content changes — this lets a plan generated
   under an old template be detected as stale even when
   generated_for_stage still matches the goal''s current stage.';

-- RPC-only writes ---------------------------------------------------------
--
-- Task 6.1 left select/insert/update granted to authenticated, matching
-- user_goals/user_obstacles' posture. That's too broad here: unlike a
-- freeform post caption, this schema's entire premise is that its content
-- is *deterministic* — came from the fixed template, not arbitrary
-- client-supplied text. A direct update grant would let a client rewrite
-- title/step_slug/position/generated_for_stage/status just as easily as
-- a direct insert would let it fabricate a whole plan. Revoking
-- insert/update/delete (delete was never granted) and routing all writes
-- through security definer RPCs with their own ownership checks is the
-- same shape block_user already uses for blocks — the RPC becomes the
-- only path, not a convenience wrapper around an otherwise-open grant.
-- select stays direct and unchanged: reading your own already-legitimate
-- rows carries none of that risk.

revoke insert, update, delete on public.action_plans from authenticated;
revoke insert, update, delete on public.action_plan_items from authenticated;

-- action_plan_template_for_stage ------------------------------------------
--
-- Internal helper only — mirrors goal_type_category's exact shape (a
-- pure, deterministic `case`/values mapping, no table). Deliberately
-- never exposed as a client-callable RPC: generate_action_plan (security
-- definer, below) can still call it regardless of these revokes, since a
-- security definer function's internal calls run under its owner's
-- privileges, not the original caller's — revoking here only blocks a
-- client from calling this helper *directly* and bypassing
-- generate_action_plan's ownership/locking logic entirely.
create or replace function public.action_plan_template_for_stage(p_stage text)
returns table (item_position integer, step_slug text, title text, description text)
language sql
immutable
as $$
  select * from (values
    (1, 'exploring_success_sentence', 'Write down what success looks like in one sentence', null::text),
    (2, 'exploring_find_examples', 'List 3 people who''ve done something similar', null::text),
    (3, 'exploring_research', 'Spend 30 minutes researching your options', null::text)
  ) as t (item_position, step_slug, title, description)
  where p_stage = 'exploring'

  union all

  select * from (values
    (1, 'planning_define_mvp', 'Define your MVP scope', null::text),
    (2, 'planning_set_milestone_date', 'Set a target date for your first milestone', null::text),
    (3, 'planning_list_resources', 'List the resources you''ll need', null::text)
  ) as t (item_position, step_slug, title, description)
  where p_stage = 'planning'

  union all

  select * from (values
    (1, 'building_break_down_week', 'Break your next milestone into this week''s tasks', null::text),
    (2, 'building_riskiest_assumption', 'Identify your single riskiest assumption', null::text),
    (3, 'building_share_progress', 'Share your progress with someone', null::text)
  ) as t (item_position, step_slug, title, description)
  where p_stage = 'building'

  union all

  select * from (values
    (1, 'launched_get_feedback', 'Get feedback from your first users', null::text),
    (2, 'launched_track_metric', 'Track one key metric daily', null::text),
    (3, 'launched_fix_friction', 'Fix your biggest friction point', null::text)
  ) as t (item_position, step_slug, title, description)
  where p_stage = 'launched'

  union all

  select * from (values
    (1, 'growing_double_down', 'Identify what''s working and do more of it', null::text),
    (2, 'growing_next_stage_goal', 'Set a goal for the next stage', null::text),
    (3, 'growing_remove_bottleneck', 'Find one way to remove yourself from a bottleneck', null::text)
  ) as t (item_position, step_slug, title, description)
  where p_stage = 'growing'

  order by item_position;
$$;

comment on function public.action_plan_template_for_stage is
  'Deterministic, version-1 step catalogue for a given current_stage.
   Mirrors packages/shared/src/action-plans.ts ACTION_PLAN_TEMPLATES —
   update both together, and bump generate_action_plan''s TEMPLATE_VERSION
   constant below whenever this content changes. Internal helper only:
   execute is revoked from anon/authenticated/public below; only
   generate_action_plan (security definer) calls it.';

revoke execute on function public.action_plan_template_for_stage(text) from anon;
revoke execute on function public.action_plan_template_for_stage(text) from authenticated;
revoke execute on function public.action_plan_template_for_stage(text) from public;

-- generate_action_plan ------------------------------------------------------
--
-- security definer: the caller no longer has direct insert on either
-- table (revoked above), so this function's own privileges (not the
-- caller's) are what let it write. Every write is still scoped to
-- auth.uid() by explicit checks in the body below — security definer
-- grants this function elevated privilege, not the caller.
--
-- One operation handles both first-time generation and regeneration:
-- archive any current active plan for the goal, then create a fresh one
-- for the goal's *current* stage. The caller decides when to call this
-- (e.g. after detecting a stage change, or an explicit "regenerate"
-- action) — this function doesn't need to know why.
--
-- Serialization: pg_advisory_xact_lock is acquired on the goal's id
-- before reading its stage or touching any plan row, and held for the
-- rest of this transaction (released automatically on commit/rollback,
-- since a plpgsql function call is its own implicit transaction). A
-- second concurrent call for the *same* goal blocks here until the first
-- commits, then proceeds against the now-current state — archiving the
-- plan the first call just created and making its own new one active.
-- The result is always exactly one active plan per goal with no client-
-- visible error, even under a genuine race; action_plans_one_active_
-- per_goal (Task 6.1) remains the final database-level invariant, not
-- the mechanism a normal concurrent call is expected to hit.
create or replace function public.generate_action_plan(p_user_goal_id uuid)
returns table (
  plan_id uuid,
  status text,
  generated_for_stage text,
  template_version integer,
  generated_at timestamptz,
  items jsonb
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stage text;
  v_plan_id uuid;
  c_template_version constant integer := 1;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_goal_id::text, 0));

  -- Re-read and validate ownership only after acquiring the lock, so a
  -- concurrent caller never reasons about a stage/ownership snapshot that
  -- could still change before it actually gets to write.
  select ug.current_stage into v_stage
  from public.user_goals ug
  where ug.id = p_user_goal_id and ug.user_id = auth.uid();

  if v_stage is null then
    raise exception 'Goal not found or not yours.';
  end if;

  update public.action_plans ap
  set status = 'archived'
  where ap.user_goal_id = p_user_goal_id and ap.user_id = auth.uid() and ap.status = 'active';

  insert into public.action_plans (user_goal_id, user_id, status, generated_for_stage, template_version)
  values (p_user_goal_id, auth.uid(), 'active', v_stage, c_template_version)
  returning id into v_plan_id;

  insert into public.action_plan_items (action_plan_id, user_id, position, step_slug, title, description)
  select v_plan_id, auth.uid(), t.item_position, t.step_slug, t.title, t.description
  from public.action_plan_template_for_stage(v_stage) t;

  return query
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
    ), '[]'::jsonb)
  from public.action_plans ap
  where ap.id = v_plan_id;
end;
$$;

comment on function public.generate_action_plan is
  'Creates a fresh active plan for the goal''s current stage, archiving
   any prior active plan first. Handles both first-time generation and
   regeneration — the same operation either way. security definer: writes
   despite action_plans/action_plan_items having no direct authenticated
   insert grant (revoked above); ownership is enforced explicitly in the
   body, not by RLS (bypassed under security definer). Serialized per
   goal via a transaction-scoped advisory lock so concurrent calls for the
   same goal finish deterministically with one active plan rather than
   surfacing a uniqueness error to the caller.';

grant execute on function public.generate_action_plan(uuid) to authenticated;
revoke execute on function public.generate_action_plan(uuid) from anon;
revoke execute on function public.generate_action_plan(uuid) from public;

-- set_action_plan_item_completion -------------------------------------------
--
-- security definer for the same reason as generate_action_plan: no
-- direct update grant remains on action_plan_items. Ownership is checked
-- via the update's own where clause (id + user_id = auth.uid()) rather
-- than a separate select-then-check — if no row matches, v_item.id stays
-- null and the function raises, so there is no window where an
-- unauthorized caller's intent is distinguishable from "item doesn't
-- exist" (matching set_focus_goal's identical style).
--
-- completed_at is fully determined by p_is_complete, never independently
-- settable by the caller — completing sets it to now(), uncompleting
-- clears it to null, keeping it structurally impossible for a caller to
-- pass a fabricated completion timestamp. updated_at is left to the
-- existing action_plan_items_set_updated_at trigger (Task 6.1) rather
-- than set again here — the trigger already fires on any update to this
-- row, so doing it again in this function would be redundant, not a new
-- guarantee.
--
-- This is the integration point Task 6.4 will extend to also write a
-- progress_events row on completion — not implemented here.
create or replace function public.set_action_plan_item_completion(
  p_action_plan_item_id uuid,
  p_is_complete boolean
)
returns public.action_plan_items
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item public.action_plan_items;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated.';
  end if;

  update public.action_plan_items
  set is_complete = p_is_complete,
      completed_at = case when p_is_complete then now() else null end
  where id = p_action_plan_item_id and user_id = auth.uid()
  returning * into v_item;

  if v_item.id is null then
    raise exception 'Action plan item not found or not yours.';
  end if;

  return v_item;
end;
$$;

comment on function public.set_action_plan_item_completion is
  'Marks one action_plan_item complete or incomplete. security definer —
   no direct update grant remains on action_plan_items (revoked above);
   ownership is enforced by this update''s own where clause. completed_at
   is derived entirely from p_is_complete, never caller-supplied directly.
   updated_at is set by the existing action_plan_items_set_updated_at
   trigger (Task 6.1), not duplicated here. Task 6.4''s intended
   integration point for writing a progress_events row on completion —
   not implemented in this migration.';

grant execute on function public.set_action_plan_item_completion(uuid, boolean) to authenticated;
revoke execute on function public.set_action_plan_item_completion(uuid, boolean) from anon;
revoke execute on function public.set_action_plan_item_completion(uuid, boolean) from public;
