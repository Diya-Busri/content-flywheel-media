-- Zolop: Phase 11, Task 11.3 — expose the Content Flywheel ingestion URL
-- to the export edge function
--
-- Discovered while writing content-flywheel-export (not anticipated in
-- the approved plan's own object list): the vault schema is not among
-- this project's API-exposed schemas (supabase/config.toml's api.schemas
-- is ["public", "graphql_public"]), so a Deno edge function — which
-- reaches Postgres only through the same supabase-js/PostgREST client
-- every other function in this project already uses (ai-guidance,
-- delete-account), never a raw Postgres connection — cannot read
-- vault.decrypted_secrets directly. This is plumbing, not a new
-- architectural decision: the same "read a Vault secret by name inside a
-- SECURITY DEFINER function, service_role only" pattern already used by
-- every credential/export RPC in 20260726150000 and 20260726160000,
-- applied to the one remaining secret (content_flywheel_ingestion_url)
-- the edge function itself — rather than a database RPC — needs to read.

create or replace function public.get_content_flywheel_ingestion_url()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'content_flywheel_ingestion_url';

  if v_url is null then
    raise exception 'content_flywheel_ingestion_url_unavailable';
  end if;

  return v_url;
end;
$$;

comment on function public.get_content_flywheel_ingestion_url is
  'Task 11.3 — service_role only. Returns the Vault-held Content Flywheel
   ingestion endpoint URL by name, for the export edge function (which has
   no other way to read the vault schema, not exposed via the API). Raises
   content_flywheel_ingestion_url_unavailable — an internal/infrastructure
   condition — if the secret has not been provisioned yet.';

revoke all on function public.get_content_flywheel_ingestion_url() from public, anon, authenticated;
