-- Zolop: Phase 3 bug fix — notifications column-grant gap
--
-- This project's ALTER DEFAULT PRIVILEGES rule auto-grants full,
-- unrestricted UPDATE (all columns) on every new table in public to
-- authenticated/anon/PUBLIC at CREATE TIME, independent of whatever a
-- migration's own `grant` statement says — the exact same class of gap
-- 20260719140300_revoke_anon_default_privilege_grants.sql already
-- documented for function EXECUTE grants, but that migration never
-- covered table grants. 20260720140000_create_notifications.sql's
-- `grant update (read_at) on public.notifications to authenticated`
-- was therefore additive noise on top of an already-broad default grant,
-- not a restriction — confirmed live: a recipient could overwrite kind/
-- body/actor_id/etc. on their own row, despite RLS correctly restricting
-- which ROWS are reachable. This migration only removes the broad
-- default grant and re-asserts the originally-intended narrow one.
--
-- Scope deliberately limited to notifications — the identical gap was
-- also confirmed present on posts (its own `grant update (format,
-- caption, status)` is equally undermined) and likely exists on every
-- other table using this same narrow-grant-without-revoke pattern
-- (comments, feed_item_comments, progress_updates, recommendations).
-- Recorded as a separate, pre-existing security-hardening item for a
-- dedicated later review — not fixed here.

revoke update on public.notifications from authenticated, anon, public;
grant update (read_at) on public.notifications to authenticated;
