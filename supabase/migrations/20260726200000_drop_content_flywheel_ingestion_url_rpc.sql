-- Zolop: Phase 11, Task 11.3 — remove get_content_flywheel_ingestion_url()
--
-- Implementation-review correction: this RPC existed solely so the
-- content-flywheel-export edge function could read a value that, unlike
-- content_flywheel_cron_secret, is never needed on the SQL/cron side at
-- all — only that edge function ever reads it. The edge function already
-- receives two other values as Deno function secrets
-- (SUPABASE_SERVICE_ROLE_KEY, CONTENT_FLYWHEEL_CRON_SECRET); the
-- ingestion URL is now a third one (CONTENT_FLYWHEEL_INGESTION_URL),
-- removing the only reason this RPC — and the Vault round-trip it
-- required on every invocation — existed. DROP FUNCTION removes its
-- grants/revokes with it; nothing else references this function.
--
-- Fix-forward, not an edit to 20260726190000 — that migration is already
-- applied and stays as history.

drop function if exists public.get_content_flywheel_ingestion_url();
