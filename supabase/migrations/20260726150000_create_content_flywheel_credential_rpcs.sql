-- Zolop: Phase 11, Task 11.3 — credential write/read/decrypt RPCs
--
-- Three narrow SECURITY DEFINER functions, each with one job, matching
-- this codebase's existing "grant nothing directly on the table, wrap the
-- one legitimate access path in a security definer function" posture
-- (check_and_increment_ai_guidance_usage, 20260721110000). All three
-- fetch the encryption key from vault.decrypted_secrets by name inside
-- the function body — never as a parameter, so no caller can ever supply
-- or observe the key.
--
-- The key itself (content_flywheel_encryption_key) is provisioned
-- manually against the live project via vault.create_secret(...) — its
-- value never appears in this or any migration file.

-- store_content_flywheel_credential ----------------------------------------
--
-- The sole write path for content_flywheel_credentials. Scoped to
-- auth.uid() only — takes no user id parameter, so an authenticated
-- caller can only ever write their own row, the same "never a
-- client-supplied user id" posture check_and_increment_ai_guidance_usage
-- already established. Upserts on user_id: connected_at is set only on
-- first insert (excluded from the do update clause), token_ciphertext and
-- updated_at are replaced on every call — a reconnect overwrites the
-- live token but does not reset when the user first connected.

create or replace function public.store_content_flywheel_credential(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_key text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated.';
  end if;

  if p_token is null or char_length(trim(p_token)) = 0 then
    raise exception 'Token must not be empty.';
  end if;

  select decrypted_secret into v_key
  from vault.decrypted_secrets
  where name = 'content_flywheel_encryption_key';

  if v_key is null then
    raise exception 'Content Flywheel encryption key is not configured.';
  end if;

  insert into public.content_flywheel_credentials (user_id, token_ciphertext, connected_at, updated_at)
  values (v_user_id, extensions.pgp_sym_encrypt(p_token, v_key), now(), now())
  on conflict (user_id) do update
    set token_ciphertext = excluded.token_ciphertext,
        updated_at = now();
end;
$$;

comment on function public.store_content_flywheel_credential is
  'Task 11.3 — sole write path for content_flywheel_credentials. Encrypts
   p_token with extensions.pgp_sym_encrypt using the Vault-held
   content_flywheel_encryption_key (fetched by name inside this function,
   never a parameter) and upserts, scoped to auth.uid(). connected_at is
   preserved across a reconnect; token_ciphertext/updated_at are replaced.';

revoke all on function public.store_content_flywheel_credential(text) from public, anon;
grant execute on function public.store_content_flywheel_credential(text) to authenticated;

-- get_content_flywheel_connection_status ------------------------------------
--
-- Metadata only: whether a credential exists for the caller and when it
-- was first connected — never the ciphertext, never anything requiring
-- decryption. Always returns exactly one row (connected = false,
-- connected_at = null when no credential exists), so callers never need
-- to special-case an empty result set.

create or replace function public.get_content_flywheel_connection_status()
returns table (connected boolean, connected_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Not authenticated.';
  end if;

  return query
  select true, c.connected_at
  from public.content_flywheel_credentials c
  where c.user_id = v_user_id
  union all
  select false, null::timestamptz
  where not exists (select 1 from public.content_flywheel_credentials c where c.user_id = v_user_id)
  limit 1;
end;
$$;

comment on function public.get_content_flywheel_connection_status is
  'Task 11.3 — metadata-only connection status for auth.uid(): whether a
   credential exists and, if so, when it was first connected. Never
   returns or decrypts token_ciphertext. Always exactly one row.';

revoke all on function public.get_content_flywheel_connection_status() from public, anon;
grant execute on function public.get_content_flywheel_connection_status() to authenticated;

-- decrypt_content_flywheel_credential_for_delivery ---------------------------
--
-- service_role only — the trusted export edge function's sole means of
-- obtaining a plaintext token, called one user at a time immediately
-- before that user's own outbound delivery (never batched, never cached).
-- Takes p_user_id directly (unlike the two functions above) because the
-- caller here is the trusted export layer acting on behalf of a claimed
-- batch item, not an end user acting on their own session — there is no
-- auth.uid() to scope to in that context. This is exactly why execute is
-- revoked from authenticated/anon below: accepting an arbitrary user id
-- is only safe because no client role can ever call this function at all.

create or replace function public.decrypt_content_flywheel_credential_for_delivery(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  v_ciphertext bytea;
  v_token text;
begin
  select decrypted_secret into v_key
  from vault.decrypted_secrets
  where name = 'content_flywheel_encryption_key';

  if v_key is null then
    raise exception 'content_flywheel_encryption_key_unavailable';
  end if;

  select token_ciphertext into v_ciphertext
  from public.content_flywheel_credentials
  where user_id = p_user_id;

  if v_ciphertext is null then
    raise exception 'content_flywheel_credential_missing';
  end if;

  v_token := extensions.pgp_sym_decrypt(v_ciphertext, v_key);
  return v_token;
end;
$$;

comment on function public.decrypt_content_flywheel_credential_for_delivery is
  'Task 11.3 — service_role-only decrypt-on-demand for one user''s Content
   Flywheel token, called by the export edge function immediately before
   that item''s own outbound delivery. Raises
   content_flywheel_encryption_key_unavailable (an internal/infrastructure
   failure — the edge function must leave the sync row in_progress, never
   record a destination outcome) or content_flywheel_credential_missing (a
   non-retriable, customer-caused state — the edge function records
   failed) as distinct, string-matchable exception messages so the caller
   can tell them apart.';

revoke all on function public.decrypt_content_flywheel_credential_for_delivery(uuid) from public, anon, authenticated;
