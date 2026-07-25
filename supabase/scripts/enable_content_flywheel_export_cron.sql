-- Zolop: Phase 11, Task 11.3 — re-enable content-flywheel-export scheduling
--
-- NOT a migration — deliberately outside supabase/migrations/ so `supabase
-- db push` never applies it automatically. Run manually, once, only after
-- every item below is genuinely true. Running this before they are true
-- just resumes the same harmless-but-pointless failed-execution state
-- 20260726210000 turned off.
--
-- Readiness checklist (all required):
--   [ ] the content-flywheel-export edge function is deployed
--       (supabase functions deploy content-flywheel-export)
--   [ ] SUPABASE_SERVICE_ROLE_KEY is configured as a function secret
--   [ ] CONTENT_FLYWHEEL_CRON_SECRET is configured as a function secret
--   [ ] CONTENT_FLYWHEEL_INGESTION_URL is configured as a function secret
--   [ ] a matching content_flywheel_cron_secret exists in Vault (same
--       value as the CONTENT_FLYWHEEL_CRON_SECRET function secret above)
--   [ ] content_flywheel_export_function_url exists in Vault (this
--       project's own deployed edge function URL)
--   [ ] the Content Flywheel schema (zolop_connections, zolop_imports)
--       and the /api/webhooks/zolop ingestion route are deployed
--
-- cron.schedule(job_name, ...) is idempotent by job_name: if a job with
-- this name already exists it is updated in place, never duplicated — so
-- this command is itself safe to re-run.

select cron.schedule(
  'content-flywheel-export',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'content_flywheel_export_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'content_flywheel_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
