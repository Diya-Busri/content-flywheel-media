-- Zolop: Phase 9, Task 9.3 — internal cohort metrics surface
--
-- The smallest usable way for the team to read Task 9.1 + Task 9.2's data
-- together: one view, joined by signup-week cohort, queried directly via
-- the Supabase SQL editor / a privileged DB connection — not a UI
-- dashboard (building one is itself scope creep for "smallest possible
-- version", per Phase 9's own spec) and not a client-facing RPC.
--
-- Deliberately zero client-facing access, stricter than any table so far
-- in this schema (reports at least allows a client to write; this view
-- allows neither read nor write from the app). A view's default
-- execution runs as the view's owner, not the querying role — the same
-- reason this migration must not lean on RLS to protect it (RLS on the
-- underlying tables doesn't apply once the view owner's privileges take
-- over) and must instead revoke every grant explicitly, in this same
-- migration, applying the fix_blocks_anon_select_grant.sql /
-- create_progress_events lesson up front rather than needing a follow-up
-- fix: `revoke all ... from public, anon, authenticated` below is the
-- entire access-control story for this view.
--
-- signup_week is read from profiles.created_at, not auth.users — this
-- schema already treats profile-creation time as the effective "joined"
-- timestamp elsewhere (see feed_items_is_visible_to's 24-hour-old-account
-- check), and it avoids reading the auth schema directly from a
-- migration-owned object.
--
-- total_entertainment_actions here is deliberately NOT the same number a
-- given user's own get_weekly_entertainment_engagement() call (Task 9.2)
-- would produce, and that's intentional, not a bug — see this
-- migration's own comment on core_loop_engagement_by_cohort below for
-- why, and Task 9.3's verification report for a direct, tested
-- demonstration of the gap.

create or replace view public.core_loop_engagement_by_cohort as
with cohorts as (
  select id as user_id, date_trunc('week', created_at)::date as signup_week
  from public.profiles
),
progress_totals as (
  select user_id, count(*) as progress_action_count
  from public.progress_events
  group by user_id
),
entertainment_totals as (
  -- Same two signals as get_weekly_entertainment_engagement (Task 9.2:
  -- likes given, plus comments given on post-kind items), computed
  -- directly against the source tables rather than reusing that
  -- function. This view runs with the privileges of its owner, not any
  -- particular caller, so — unlike Task 9.2's security-invoker function,
  -- which is necessarily limited to what its caller can currently see
  -- under feed_item_comments' visibility-gated SELECT policy — it counts
  -- every comment a user ever made on a post-kind item, including ones
  -- that have since become invisible to that user (a deleted/unpublished
  -- item, or a lapsed follow/block). That's the correct behaviour for a
  -- complete, privileged, all-time report; it does mean this view's
  -- per-user entertainment total can be greater than or equal to, never
  -- less than, what that same user's own Task 9.2 call would show at any
  -- given moment.
  select user_id, sum(action_count) as entertainment_action_count
  from (
    select user_id, count(*) as action_count
    from public.likes
    group by user_id

    union all

    select fic.author_id as user_id, count(*) as action_count
    from public.feed_item_comments fic
    join public.feed_items fi on fi.id = fic.feed_item_id
    where fic.status = 'published' and fi.kind = 'post'
    group by fic.author_id
  ) combined
  group by user_id
)
select
  c.signup_week,
  count(distinct c.user_id) as cohort_size,
  coalesce(sum(pt.progress_action_count), 0)::bigint as total_progress_actions,
  coalesce(sum(et.entertainment_action_count), 0)::bigint as total_entertainment_actions
from cohorts c
left join progress_totals pt on pt.user_id = c.user_id
left join entertainment_totals et on et.user_id = c.user_id
group by c.signup_week
order by c.signup_week;

comment on view public.core_loop_engagement_by_cohort is
  'Internal-only: total progress actions (Task 9.1) vs total entertainment
   engagement (same signals as Task 9.2, computed unfiltered) per
   signup-week cohort. No client access of any kind — see this
   migration''s header. Query directly via the Supabase SQL editor or a
   privileged DB connection; there is no RPC or app screen for this.';

revoke all on public.core_loop_engagement_by_cohort from public, anon, authenticated;
