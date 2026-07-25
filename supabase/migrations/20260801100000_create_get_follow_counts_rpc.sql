-- Zolop: F10 Launch Blocker 2 — get_follow_counts RPC
--
-- follows' own RLS ("Participants can read their follow relationships",
-- 20260719130000_create_follows.sql) is participant-only: auth.uid() in
-- (follower_id, followee_id). A viewer on someone else's profile is not
-- a participant in most of that profile's follow relationships, so a
-- direct client-side `select count(*) from follows where followee_id =
-- ...` would silently undercount (RLS filters out rows the viewer isn't
-- party to) rather than returning the true count. This is the same class
-- of gap this codebase has already solved before (get_offer_analytics,
-- get_weekly_review) — an aggregate that's safe to expose but requires
-- bypassing a participant-only RLS policy — solved the same way here: a
-- narrow SECURITY DEFINER function that returns only the aggregate,
-- never the underlying follows rows. No new table, no new column, no
-- change to follows or any existing function.
--
-- Counts 'accepted' relationships only in each direction — a pending
-- request to a private account isn't a real follower yet, matching how
-- follows_set_initial_status/FollowStatus already treat 'pending' as
-- distinct from 'accepted' everywhere else in this schema.
--
-- Reuses the same is_blocked_pair() guard get_profile_by_username
-- already uses, so a blocked pair gets no row back — same "not found"
-- posture as that function, not a leaked zero.

create or replace function public.get_follow_counts(p_user_id uuid)
returns table (
  follower_count integer,
  following_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.follows where followee_id = p_user_id and status = 'accepted')::int as follower_count,
    (select count(*) from public.follows where follower_id = p_user_id and status = 'accepted')::int as following_count
  where not public.is_blocked_pair(auth.uid(), p_user_id);
$$;

comment on function public.get_follow_counts is
  'Returns the accepted follower/following counts for one profile.
   SECURITY DEFINER, deliberately: follows'' own RLS is participant-only,
   so a non-participant viewer cannot aggregate another profile''s follow
   rows directly. Returns no row at all for a blocked pair, matching
   get_profile_by_username''s own posture. Never exposes the underlying
   follows rows themselves — only the two counts.';

revoke execute on function public.get_follow_counts(uuid) from public;
grant execute on function public.get_follow_counts(uuid) to authenticated;
