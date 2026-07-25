-- Task 5.1 — the caller's own synthesized "current direction": focus goal,
-- that goal's open obstacles, latest intent, and full memory, as one
-- transactionally consistent snapshot. Read-only, additive — no existing
-- table, RPC, policy, or client code changes. goal-context.tsx and its
-- consuming screens (goal-setup/intent-setup/goal-details) keep reading
-- the four tables directly for their own CRUD needs; this is a new,
-- separate surface for the not-yet-built Task 5.2 personalization UI.
--
-- security invoker, no parameters: every sub-select is scoped by
-- auth.uid(), redundantly with (not instead of) user_goals/user_obstacles/
-- user_intents/user_memory's own existing RLS policies (all four already
-- `for select to authenticated using (auth.uid() = user_id)`). Matches
-- get_weekly_entertainment_engagement()/get_blocked_accounts()'s existing
-- precedent for this exact "own data only, no target-user parameter"
-- shape — cross-user access is structurally impossible here, since there
-- is no id argument to even attempt to pass another user's data through.
--
-- Transactional consistency: the entire function body is one SQL
-- statement (language sql, stable) — every sub-select therefore shares
-- the single MVCC snapshot Postgres takes at the start of that statement,
-- so the four tables can never be observed in a partially-updated state
-- relative to each other, regardless of what concurrent writers commit
-- while this runs. This is why the function is written as one `select`
-- with independent sub-selects rather than a plpgsql function issuing
-- multiple sequential statements (which would each take their own,
-- potentially different, snapshot under READ COMMITTED).
--
-- open_obstacles is scoped to the focus goal only (not every open
-- obstacle across every active goal) — "current direction" is about the
-- single focus goal. current_intent stays global per user (not scoped to
-- the focus goal), matching goal-context.tsx's existing fetchLatestIntent
-- behavior exactly, since user_intents.user_goal_id is nullable and
-- intents aren't goal-scoped anywhere else in the app today. memory is
-- returned unfiltered by category — category-relevance filtering is a
-- presentation concern for Task 5.2, not this RPC's job.
--
-- schema_version is a literal constant (not derived from any table) so
-- future phases can evolve this payload's shape without ambiguity about
-- which version a given cached/logged response represents.
create or replace function public.get_current_direction()
returns table (
  schema_version integer,
  focus_goal jsonb,
  open_obstacles jsonb,
  current_intent jsonb,
  memory jsonb
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    1 as schema_version,
    (
      select jsonb_build_object(
        'id', ug.id,
        'goal_type_slug', ug.goal_type_slug,
        'custom_label', ug.custom_label,
        'status', ug.status,
        'current_stage', ug.current_stage,
        'started_at', ug.started_at,
        'updated_at', ug.updated_at
      )
      from public.user_goals ug
      where ug.user_id = auth.uid() and ug.is_focus = true
      limit 1
    ) as focus_goal,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', uo.id,
          'tag_slug', uo.tag_slug,
          'note', uo.note,
          'created_at', uo.created_at
        )
        order by uo.created_at desc
      )
      from public.user_obstacles uo
      join public.user_goals ug on ug.id = uo.user_goal_id
      where uo.user_id = auth.uid()
        and uo.status = 'open'
        and ug.user_id = auth.uid()
        and ug.is_focus = true
    ), '[]'::jsonb) as open_obstacles,
    (
      select jsonb_build_object(
        'id', ui.id,
        'intent_slug', ui.intent_slug,
        'custom_text', ui.custom_text,
        'set_at', ui.set_at
      )
      from public.user_intents ui
      where ui.user_id = auth.uid()
      order by ui.seq desc
      limit 1
    ) as current_intent,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'category', um.category,
          'key', um.key,
          'value', um.value,
          'source', um.source
        )
        order by um.category, um.key
      )
      from public.user_memory um
      where um.user_id = auth.uid()
    ), '[]'::jsonb) as memory;
$$;

comment on function public.get_current_direction() is
  'The caller''s own synthesized "current direction" — focus goal, its
   open obstacles, latest intent, and full memory — as one transactionally
   consistent snapshot (single SQL statement, STABLE, so every sub-select
   shares one MVCC snapshot). schema_version lets future phases evolve
   this payload without ambiguity about which shape a given response is.
   Read-only; Task 5.1.';

grant execute on function public.get_current_direction() to authenticated;
revoke execute on function public.get_current_direction() from anon;
revoke execute on function public.get_current_direction() from public;
