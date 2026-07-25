-- Zolop: Phase 8, Task 8.1 — additive account-mode foundation
--
-- Additive, backward-compatible: every existing row backfills to
-- 'personal' as part of the same ADD COLUMN statement (Postgres applies a
-- NOT NULL DEFAULT to existing rows atomically, no separate backfill
-- needed). The check constraint below duplicates the three canonical
-- slugs from packages/shared/src/account-modes.ts's ACCOUNT_MODES —
-- SQL cannot reference that shared config directly, so this allow-list
-- must be kept in hand-sync with it, the same discipline established for
-- posts_purpose_check/progress_updates_purpose_check (Task 7.2).
--
-- Foundation-only, per Task 8.1's approved scope: no RLS or grant change
-- is needed (profiles already has a table-wide authenticated
-- insert/select/update grant, RLS-scoped to auth.uid() = id, which
-- automatically covers any new column); no change to profiles_public or
-- get_profile_by_username (both deferred to Task 8.4, so this column is
-- inert — readable only via the owner's own direct base-table query,
-- exactly like brand_logo_path was inert after Task 2.5 until this
-- phase); no feature flag (nothing user-visible yet).

alter table public.profiles
  add column account_mode text not null default 'personal';

alter table public.profiles
  add constraint profiles_account_mode_check
  check (account_mode = any (array['personal', 'creator', 'business']));
