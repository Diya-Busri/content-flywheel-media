-- Zolop: goal model (Phase 0)
--
-- Goal types, obstacle tags and intent options are product configuration,
-- not database entities — they live as code constants in
-- packages/shared/src/goals.ts (goal_type_slug / tag_slug / intent_slug
-- below are validated against that list at the app layer, not via a
-- foreign key to a lookup table). If a genuine need for runtime
-- management, localisation, A/B testing or admin editing appears later,
-- promote them to tables at that point — not ahead of it.
--
-- user_goals: a user may have several goals with status = 'active' at
-- once (e.g. simultaneously looking for a part-time job, building a
-- business, and learning a skill), but at most one is the current focus
-- goal (is_focus), enforced by the partial unique index below rather than
-- a convention only enforced client-side.

create table public.user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_type_slug text,
  custom_label text,
  status text not null default 'active'
    check (status in ('active', 'paused', 'achieved', 'abandoned')),
  current_stage text not null default 'exploring'
    check (current_stage in ('exploring', 'planning', 'building', 'launched', 'growing')),
  is_focus boolean not null default false,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_goals_label_required check (goal_type_slug is not null or custom_label is not null),
  -- Target of user_obstacles' composite foreign key below — lets the
  -- database (not just RLS) guarantee an obstacle's user_id always matches
  -- the actual owner of the goal it references.
  constraint user_goals_id_user_id_key unique (id, user_id)
);

comment on table public.user_goals is
  'One row per goal a user is pursuing. goal_type_slug refers to
   packages/shared/src/goals.ts GOAL_TYPES, validated at the app layer —
   not a DB foreign key, since goal types are code-owned configuration.';

create unique index user_goals_one_focus_per_user on public.user_goals (user_id) where is_focus;

create trigger user_goals_set_updated_at
before update on public.user_goals
for each row
execute function public.set_updated_at();

-- A goal that isn't active must never remain the focus goal — e.g. marking
-- the current focus goal "abandoned" must not silently leave it as the
-- thing future decisioning treats as the user's focus. Enforced here (not
-- only in application code) so it holds regardless of which code path
-- changes status.
create or replace function public.clear_focus_if_inactive()
returns trigger
language plpgsql
as $$
begin
  if new.status <> 'active' and new.is_focus then
    new.is_focus := false;
  end if;
  return new;
end;
$$;

create trigger user_goals_clear_focus_if_inactive
before update on public.user_goals
for each row
execute function public.clear_focus_if_inactive();

alter table public.user_goals enable row level security;

create policy "Users can read their own goals"
on public.user_goals
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own goals"
on public.user_goals
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own goals"
on public.user_goals
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- No delete policy: users retire a goal via status = 'abandoned' rather
-- than removing the row, consistent with how profiles/legal_consent_events
-- avoid self-serve row deletion. Account deletion still removes everything
-- via the auth.users FK cascade.

grant select, insert, update on public.user_goals to authenticated;

-- Atomic focus switching ------------------------------------------------
--
-- security invoker (not definer): runs as the calling user, so both
-- updates below are still subject to the RLS policies above — this grants
-- no privilege the caller didn't already have for their own rows. Its only
-- job is atomicity: unset the old focus and set the new one in one
-- transaction, so the partial unique index above is never transiently
-- violated by a client doing this as two separate round-trips.
--
-- Atomicity also covers failure: a plpgsql function body is one implicit
-- transaction from the caller's point of view — if the second update below
-- matches no row and the function raises, Postgres rolls back the first
-- update too, so a failed focus switch can never leave the caller with no
-- focus goal as a side effect.
--
-- Only a goal with status = 'active' may become focus (see also
-- clear_focus_if_inactive, which enforces the converse: an active focus
-- goal that becomes inactive loses focus automatically). A caller must
-- reactivate a paused/achieved/abandoned goal first.

create or replace function public.set_focus_goal(p_goal_id uuid)
returns public.user_goals
language plpgsql
security invoker
as $$
declare
  v_goal public.user_goals;
begin
  if p_goal_id is null then
    raise exception 'Goal not found';
  end if;

  update public.user_goals
  set is_focus = false, updated_at = now()
  where user_id = auth.uid() and is_focus = true and id <> p_goal_id;

  update public.user_goals
  set is_focus = true, updated_at = now()
  where id = p_goal_id and user_id = auth.uid() and status = 'active'
  returning * into v_goal;

  if v_goal.id is null then
    raise exception 'Goal not found, not yours, or not active';
  end if;

  return v_goal;
end;
$$;

comment on function public.set_focus_goal is
  'Atomically makes p_goal_id the caller''s only focus goal, provided it
   belongs to the caller and is active. security invoker — RLS on
   user_goals still restricts this to the caller''s own rows; this
   function''s job is atomicity and the active-only rule, not privilege
   escalation. A raised exception rolls back the whole call, including the
   unfocus step, so the caller''s prior focus state is never lost on
   failure.';

grant execute on function public.set_focus_goal(uuid) to authenticated;

-- user_obstacles ----------------------------------------------------------
--
-- user_id is denormalized (also derivable via user_goals.user_id) so RLS
-- can check it directly without a join — the same pattern already used by
-- legal_consent_events. That denormalization creates a real risk though:
-- nothing stops user_id and user_goal_id from pointing at two different
-- users unless the database itself enforces they must agree. Rather than
-- rely on RLS (which only governs client access, and would need its own
-- correct-by-construction subquery), user_goal_id is a composite foreign
-- key against user_goals (id, user_id) — see the unique constraint added
-- to user_goals above. This makes the mismatch structurally impossible: no
-- row can exist in user_obstacles unless a matching (id, user_id) pair
-- already exists in user_goals, for any caller, including future
-- server-side code that bypasses RLS entirely.

create table public.user_obstacles (
  id uuid primary key default gen_random_uuid(),
  user_goal_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  tag_slug text,
  note text,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint user_obstacles_tag_or_note check (tag_slug is not null or note is not null),
  constraint user_obstacles_goal_owner_fk
    foreign key (user_goal_id, user_id) references public.user_goals (id, user_id) on delete cascade
);

comment on table public.user_obstacles is
  'Goal-scoped obstacle log. tag_slug refers to packages/shared/src/goals.ts
   OBSTACLE_TAGS, validated at the app layer. Obstacles are marked resolved
   rather than deleted, preserving history for future progress tracking.';

create index user_obstacles_user_goal_id_idx on public.user_obstacles (user_goal_id);

alter table public.user_obstacles enable row level security;

create policy "Users can read their own obstacles"
on public.user_obstacles
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own obstacles"
on public.user_obstacles
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own obstacles"
on public.user_obstacles
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

grant select, insert, update on public.user_obstacles to authenticated;

-- user_intents --------------------------------------------------------------
--
-- Append-only, like legal_consent_events: a changed intent is a new row,
-- never an update to an old one, so no update/delete policy or grant
-- exists. "Current" intent is whichever row has the highest seq for a
-- user — seq (not set_at) is the deterministic tiebreaker, since two
-- inserts can share a timestamptz value at its clock precision and
-- ordering by a non-unique column alone leaves ties unspecified.
--
-- user_goal_id can't use the same composite-foreign-key trick as
-- user_obstacles: it's nullable (an intent need not reference a goal) and
-- uses on delete set null (an intent should outlive the goal it was
-- recorded against), and a composite FK's ON DELETE SET NULL would try to
-- null out user_id too, which is not-null and would error. Ownership is
-- enforced in the insert policy below instead.

create table public.user_intents (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  user_id uuid not null references auth.users (id) on delete cascade,
  user_goal_id uuid references public.user_goals (id) on delete set null,
  intent_slug text,
  custom_text text,
  set_at timestamptz not null default now(),
  constraint user_intents_value_required check (intent_slug is not null or custom_text is not null)
);

comment on table public.user_intents is
  'Append-only log of the user''s short-lived "what do you need today"
   intent. intent_slug refers to packages/shared/src/goals.ts INTENT_TYPES.
   Deliberately separate from user_goals — intent influences the next
   decision without overwriting the goal. "Current" = max(seq) per user.';

create index user_intents_user_id_idx on public.user_intents (user_id, seq desc);

alter table public.user_intents enable row level security;

create policy "Users can read their own intents"
on public.user_intents
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own intents"
on public.user_intents
for insert
to authenticated
with check (
  auth.uid() = user_id
  and (
    user_goal_id is null
    or exists (
      select 1 from public.user_goals g
      where g.id = user_goal_id and g.user_id = auth.uid()
    )
  )
);

grant select, insert on public.user_intents to authenticated;
