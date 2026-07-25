-- Zolop: Phase 11, Task 11.3 — autonomous scheduling
--
-- The approved execution model (Option 1: pg_cron + pg_net) — the
-- schedule's only job is invoking the content-flywheel-export edge
-- function over HTTP; every claim/decrypt/deliver/record-outcome step
-- happens inside that function, not here. Every 15 minutes is the
-- proposed default from the approved implementation plan, not an
-- independently re-confirmed value — adjustable later via
-- cron.alter_job with no shape change to anything else.
--
-- Two Vault-held values are referenced by name, never embedded here:
--
-- content_flywheel_cron_secret — the bearer credential the edge function
-- itself checks first, before any other logic, to distinguish this
-- scheduled call from an arbitrary request. Deliberately separate from
-- service_role: this authenticates "this HTTP request came from our own
-- schedule," which is a different fact from "this Postgres call is
-- privileged."
--
-- content_flywheel_export_function_url — this project's own deployed
-- content-flywheel-export function URL. Not itself sensitive in the way
-- a credential is, but genuinely environment-specific (differs between
-- projects/environments) and only known after the function is first
-- deployed — kept out of migration text for that reason, using the same
-- by-name Vault mechanism already established for the two genuine
-- secrets, rather than a second, different config mechanism for one
-- value. This is an implementation-level addition beyond the three Vault
-- entries named in the approved plan (encryption key, cron-auth secret,
-- Content Flywheel ingestion URL) — the cron job's own invocation target
-- was not previously named as its own value; it is Zolop's own function
-- URL, not Content Flywheel's ingestion URL, and the edge function itself
-- (not this schedule) is what reads the latter.
--
-- Both are provisioned manually against the live project via
-- vault.create_secret(...) — see the manual-actions list in the Task
-- 11.3 implementation report. Until content_flywheel_export_function_url
-- exists, this job's own http_post call resolves url to null and net.
-- http_post will simply fail per-invocation; it does not block this
-- migration from applying.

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
