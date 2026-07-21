-- Zolop: close the PUBLIC-execute gap on create_recommendation/create_progress_update
--
-- Found during Recommendation post-push verification: both functions had
-- `revoke execute ... from anon` in their own creation migrations, but
-- neither ever revoked the separate, implicit PUBLIC grant that Postgres
-- attaches to every new function by default. Revoking a role-specific
-- grant does not remove access still provided by PUBLIC — anon could
-- therefore invoke both functions (confirmed empirically: `set local role
-- anon; select create_recommendation(...)` succeeded in calling the
-- function, though the insert inside it still failed closed on
-- feed_items' own RLS, since auth.uid() is null for anon). This mirrors
-- exactly the PUBLIC-grant issue this project already fixed once for its
-- Phase 1 functions in 20260719140200_revoke_public_function_execute.sql
-- — create_progress_update and create_recommendation were both created
-- after that migration and never got the same treatment.
--
-- This migration only touches grants. No function body, RLS policy, or
-- application code changes here.

revoke execute on function public.create_progress_update(text, uuid, text, text, jsonb) from public;
revoke execute on function public.create_recommendation(text, text, text, text, text, int, int, uuid) from public;

-- authenticated keeps EXECUTE — both functions already have an explicit
-- grant to authenticated from their own creation migrations, and REVOKE
-- ... FROM PUBLIC does not touch a role-specific grant. Re-issuing the
-- grants below anyway, so this migration is self-contained and correct
-- even if that assumption is ever wrong.
grant execute on function public.create_progress_update(text, uuid, text, text, jsonb) to authenticated;
grant execute on function public.create_recommendation(text, text, text, text, text, int, int, uuid) to authenticated;
