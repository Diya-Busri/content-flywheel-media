-- Zolop: Phase 8 bug fix — close the auto-granted anon SELECT on blocks
--
-- blocks' own migration explicitly revoked insert/update/delete from
-- anon/authenticated/public and explicitly granted select to authenticated
-- only — but never explicitly revoked select from anon, so this project's
-- standing default-privilege rule (every new table gets broad grants
-- auto-applied at creation time, independent of any grant/revoke this
-- migration itself issues) left anon with a table-level SELECT grant.
--
-- Not an actual data leak: the "Blockers can read their own blocks" RLS
-- policy requires auth.uid() = blocker_id, and auth.uid() is null for an
-- anonymous caller, so anon already got zero rows back regardless of the
-- grant. Fixed anyway for consistency with the stated "blocker-only, no
-- direct client access" design and with the same revoke-the-default-grant
-- discipline already applied to notifications (Phase 3) and
-- feed_item_comments (Phase 5).

revoke select on public.blocks from anon, public;
