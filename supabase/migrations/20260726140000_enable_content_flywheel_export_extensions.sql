-- Zolop: Phase 11, Task 11.3 — pg_cron and pg_net
--
-- The first use of database-initiated outbound HTTP anywhere in this
-- project, and the first use of pg_cron. Both were confirmed
-- available-but-not-installed on the linked project before this
-- migration (pg_cron 1.6.4, pg_net 0.20.4). pgcrypto (1.3) and
-- supabase_vault (0.3.1) are already installed and are not touched here.
--
-- pg_cron installs its own `cron` schema; pg_net installs its own `net`
-- schema — both referenced by schema-qualified name (cron.schedule,
-- net.http_post) wherever used (20260726170000), never added to any
-- role's search_path, and neither schema is granted to anon/authenticated/
-- service_role by this migration. The cron job created in 20260726170000
-- only invokes the content-flywheel-export edge function over HTTP; it
-- performs no business logic itself and is not, by this migration,
-- reachable from any application role.

create extension if not exists pg_cron;
create extension if not exists pg_net;
