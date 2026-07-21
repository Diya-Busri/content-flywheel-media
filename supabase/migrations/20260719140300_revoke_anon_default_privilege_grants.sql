-- Zolop: function grant hygiene, part 2 — revoke anon's direct grants
--
-- 20260719140200_revoke_public_function_execute.sql revoked each
-- function's bare PUBLIC entry, but verification afterward showed every
-- function in public still carried a DIRECT execute grant to anon (and
-- authenticated, and service_role) regardless — this project's database
-- has an ALTER DEFAULT PRIVILEGES rule (set by the postgres role) that
-- auto-grants execute on every newly created function in the public
-- schema to anon/authenticated/service_role at CREATE TIME, entirely
-- independent of the PUBLIC entry and of whatever a migration's own
-- `grant ... to` statement says. Confirmed via pg_default_acl and via
-- information_schema.role_routine_grants (grantor = postgres, matching
-- the default-privilege rule, not a stray explicit grant).
--
-- This migration does NOT touch that default-privilege rule itself (a
-- schema-wide change with its own separate blast radius, deliberately out
-- of scope here) — it only issues plain per-function `revoke ... from
-- anon` statements against the already-created functions listed below,
-- which is sufficient: the default-privilege rule only auto-applies at
-- CREATE TIME, and a REVOKE issued afterward removes that grant normally.
-- The tradeoff, worth flagging for future migrations: any NEW function
-- created from here on will again receive anon by default, and its own
-- migration will need to explicitly revoke anon if it's meant to be
-- authenticated-only — this is not fixed project-wide, only for the
-- functions below.
--
-- Scope, matching the audit that preceded this migration:
--   - 7 functions below get anon revoked; authenticated/service_role are
--     untouched (they already correctly have execute).
--   - post_is_visible_to and username_available are deliberately left
--     alone — both are genuinely called by anon (the post-media storage
--     policy, and the pre-auth signup username check, respectively).
--   - 4 trigger functions get BOTH anon and authenticated revoked —
--     Postgres refuses direct invocation of any trigger-returning
--     function by any role regardless of grant, so this is zero-risk and
--     completes what the original audit already intended for them.
--   - rls_auto_enable (backs Supabase's own `ensure_rls` platform event
--     trigger) is left untouched — not this project's function, not
--     client-facing, out of scope, same as the prior migration.

revoke execute on function public.create_profile_with_consent(
  text, text, text, boolean, date, text, text, text, text, text, boolean, text
) from anon;

revoke execute on function public.feed_items_is_visible_to(
  uuid, text, text, text, text[], text[], text[], text, text
) from anon;

revoke execute on function public.get_home_feed(timestamptz, bigint, int) from anon;

revoke execute on function public.get_opportunity_feed(bigint, int) from anon;

revoke execute on function public.goal_type_category(text) from anon;

revoke execute on function public.increment_share_count(uuid) from anon;

revoke execute on function public.set_focus_goal(uuid) from anon;

-- Trigger functions: neither anon nor authenticated ever needs execute —
-- see this file's header comment.

revoke execute on function public.bump_post_counter() from anon, authenticated;
revoke execute on function public.clear_focus_if_inactive() from anon, authenticated;
revoke execute on function public.follows_set_initial_status() from anon, authenticated;
revoke execute on function public.set_updated_at() from anon, authenticated;
