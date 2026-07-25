-- Zolop: deterministic personal action plans (Phase 6, Task 6.1)
--
-- Schema only — no generation logic, no RPC, no client UI. Task 6.2 will
-- add the deterministic (non-AI, non-Edge-Function) plan-generation logic;
-- Task 6.3 the client UI; Task 6.4 the progress_events wiring. See §4G of
-- the Year 1 architecture audit for what stays explicitly out of scope
-- for all of Phase 6 (AI-generated plan content, an AI usage/rate-limit
-- table).
--
-- Ownership chain: user_goals -> action_plans -> action_plan_items, each
-- level using the same composite-foreign-key trick as user_obstacles
-- (see 20260719120000_create_goal_model.sql's own comment on why) — an
-- action_plans row's user_id is structurally guaranteed to match the
-- user_goals row it references, and an action_plan_items row's user_id is
-- structurally guaranteed to match the action_plans row it references,
-- for any caller including future server-side code that bypasses RLS
-- entirely.

create table public.action_plans (
  id uuid primary key default gen_random_uuid(),
  user_goal_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'archived')),
  -- Which current_stage the goal was at when this plan was generated —
  -- lets a future task detect staleness (user_goals.current_stage <>
  -- action_plans.generated_for_stage) and prompt regeneration, without
  -- this task needing to implement that comparison itself.
  generated_for_stage text not null
    check (generated_for_stage in ('exploring', 'planning', 'building', 'launched', 'growing')),
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target of action_plan_items' composite foreign key below.
  constraint action_plans_id_user_id_key unique (id, user_id),
  constraint action_plans_goal_owner_fk
    foreign key (user_goal_id, user_id) references public.user_goals (id, user_id) on delete cascade
);

comment on table public.action_plans is
  'One row per generated plan. A goal may accumulate several archived
   plans over time (regenerated on stage/goal change, Task 6.2/6.3) but
   at most one active plan at once, enforced below — archived, never
   deleted, preserving history the same way obstacles are resolved
   rather than removed.';

-- Mirrors user_goals_one_focus_per_user's exact shape: at most one
-- row per parent satisfying the predicate, enforced by the database,
-- not merely a convention Task 6.2's generation logic has to remember.
create unique index action_plans_one_active_per_goal
  on public.action_plans (user_goal_id) where status = 'active';

create trigger action_plans_set_updated_at
before update on public.action_plans
for each row
execute function public.set_updated_at();

alter table public.action_plans enable row level security;

create policy "Users can read their own action plans"
on public.action_plans
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own action plans"
on public.action_plans
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own action plans"
on public.action_plans
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- No delete policy — a plan is archived (status = 'archived'), never
-- removed, consistent with user_goals/user_obstacles' same posture.
--
-- These owner-scoped insert/update policies are Task 6.1's temporary
-- direct-write boundary: with no generation/regeneration/completion RPC
-- built yet, any authenticated caller can write their own rows directly
-- through these policies exactly like user_goals/user_obstacles already
-- allow today. Task 6.2 will explicitly decide whether direct writes
-- remain supported for some operations or whether plan generation,
-- regeneration, and item completion become RPC-only write paths funneled
-- through controlled logic. Either way, the composite foreign keys, RLS,
-- uniqueness constraints, and consistency checks in this migration remain
-- the authoritative integrity protections regardless of which write path
-- Task 6.2 chooses — an RPC would rely on the same guarantees, not
-- replace them.

grant select, insert, update on public.action_plans to authenticated;

create table public.action_plan_items (
  id uuid primary key default gen_random_uuid(),
  action_plan_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  position integer not null check (position > 0),
  -- step_slug is nullable (a future static template catalog, defined in
  -- Task 6.2 — not this task) but title is always required: every item
  -- must have displayable text regardless of whether it originated from
  -- a catalog slug or free text.
  step_slug text,
  title text not null,
  description text,
  is_complete boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint action_plan_items_completion_consistency check (
    (is_complete = false and completed_at is null)
    or (is_complete = true and completed_at is not null)
  ),
  constraint action_plan_items_position_unique unique (action_plan_id, position),
  constraint action_plan_items_plan_owner_fk
    foreign key (action_plan_id, user_id) references public.action_plans (id, user_id) on delete cascade
);

comment on table public.action_plan_items is
  'Ordered steps within a plan (position, 1-based — enforced positive by
   the check constraint, but contiguous numbering is not database-
   enforced, matching create_post''s own existing position-validation
   posture). step_slug will refer to a static template catalog Task 6.2
   defines; title is always required so every item is displayable even
   before that catalog exists. is_complete/completed_at are kept
   consistent with each other by the check constraint above, not left to
   application code to maintain correctly.';

create trigger action_plan_items_set_updated_at
before update on public.action_plan_items
for each row
execute function public.set_updated_at();

alter table public.action_plan_items enable row level security;

create policy "Users can read their own action plan items"
on public.action_plan_items
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own action plan items"
on public.action_plan_items
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own action plan items"
on public.action_plan_items
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- No delete policy — same posture as action_plans above.

grant select, insert, update on public.action_plan_items to authenticated;
