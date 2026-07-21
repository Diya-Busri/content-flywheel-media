-- Zolop: function grant hygiene — revoke default PUBLIC execute
--
-- Postgres grants EXECUTE on every new function to PUBLIC automatically
-- unless explicitly revoked. Every function in this schema has always
-- carried that default alongside its own explicit `grant ... to
-- authenticated` (or `anon, authenticated`) statement — meaning the
-- explicit grants were additive, not exclusive, and every function was
-- technically callable by every role (including anon) regardless of its
-- stated intent. Found during the Opportunity Feed Phase 1 deployment
-- review.
--
-- This migration only narrows ACLs to match each function's already-
-- documented intent. It changes no function body, no RLS policy, no
-- table, and no application-visible behaviour — see the audit that
-- preceded this migration for the full per-function reasoning, including
-- the one case (post_is_visible_to) that genuinely needs anon kept, not
-- just authenticated, because of the post-media storage policy's
-- anon-reachable path.
--
-- rls_auto_enable() (backs Supabase's own `ensure_rls` platform event
-- trigger) is deliberately left untouched — it isn't defined by any
-- migration in this project, isn't client-facing, and event-trigger
-- functions can't be invoked directly via the API regardless of grant.

-- RLS-helper and direct-RPC functions: revoke PUBLIC, keep/restate the
-- explicit grant each one already had.

revoke execute on function public.post_is_visible_to(uuid) from public;
grant execute on function public.post_is_visible_to(uuid) to anon, authenticated;

revoke execute on function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text
) from public;
grant execute on function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text
) to authenticated;

revoke execute on function public.goal_type_category(text) from public;
grant execute on function public.goal_type_category(text) to authenticated;

revoke execute on function public.get_home_feed(timestamptz, bigint, int) from public;
grant execute on function public.get_home_feed(timestamptz, bigint, int) to authenticated;

revoke execute on function public.get_opportunity_feed(bigint, int) from public;
grant execute on function public.get_opportunity_feed(bigint, int) to authenticated;

revoke execute on function public.set_focus_goal(uuid) from public;
grant execute on function public.set_focus_goal(uuid) to authenticated;

revoke execute on function public.increment_share_count(uuid) from public;
grant execute on function public.increment_share_count(uuid) to authenticated;

revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

revoke execute on function public.create_profile_with_consent(
  text, text, text, boolean, date, text, text, text, text, text, boolean, text
) from public;
grant execute on function public.create_profile_with_consent(
  text, text, text, boolean, date, text, text, text, text, text, boolean, text
) to authenticated;

-- Trigger functions: revoke PUBLIC, grant to no client role. Postgres
-- refuses direct invocation of trigger-returning functions by any role
-- regardless of EXECUTE grant, so this is pure hygiene with zero
-- behavioural effect — CREATE TRIGGER attaches them via table ownership,
-- not an EXECUTE grant.

revoke execute on function public.bump_post_counter() from public;
revoke execute on function public.clear_focus_if_inactive() from public;
revoke execute on function public.follows_set_initial_status() from public;
revoke execute on function public.set_updated_at() from public;
