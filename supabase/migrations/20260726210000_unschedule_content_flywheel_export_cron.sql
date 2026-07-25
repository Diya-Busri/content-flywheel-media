-- Zolop: Phase 11, Task 11.3 — unschedule content-flywheel-export
--
-- Implementation-review correction: 20260726170000 activated this
-- schedule before the edge function was deployed or any of its required
-- secrets were provisioned, so it has been silently failing every 15
-- minutes since (harmless — net.http_post against an unresolved URL
-- fails the async request, nothing is claimed or delivered — but not
-- correct). Unscheduled here; re-enabling is a separate, explicit,
-- reviewed step (see supabase/scripts/enable_content_flywheel_export_
-- cron.sql) run only once the edge function is actually deployed and
-- every required secret exists, not automatically as part of any
-- migration.
--
-- Guarded with an existence check so this migration is safe to apply
-- regardless of whether the job is currently scheduled — cron.unschedule
-- by name raises an error if no matching job exists, which this avoids.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'content-flywheel-export') then
    perform cron.unschedule('content-flywheel-export');
  end if;
end $$;
