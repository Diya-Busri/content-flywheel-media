-- Zolop: Phase 11, Task 11.4 — disconnect_content_flywheel_credential
--
-- Deliberately independent of consent: this deletes only the caller's
-- own row from content_flywheel_credentials and touches nothing in
-- consent_events. Task 11.4's approved design keeps "export consent" and
-- "account connection" as two separate, independently-actionable
-- controls — revoking consent must not delete the credential, and
-- disconnecting must not alter consent. That separation already exists
-- structurally in claim_content_flywheel_export_batch's own two
-- independent gates (Task 11.3, unchanged by this migration); this RPC
-- is simply the missing client-facing way to clear one of those two
-- gates without touching the other.
--
-- Same posture as store_content_flywheel_credential and get_content_
-- flywheel_connection_status (20260726150000): SECURITY DEFINER,
-- hardcoded to auth.uid() with no user-id parameter, so an authenticated
-- caller can only ever delete their own row — the same "never a
-- client-supplied user id" posture check_and_increment_ai_guidance_usage
-- established. Returns void; exposes no credential value, existence, or
-- any other information about the row it deletes.

create or replace function public.disconnect_content_flywheel_credential()
returns void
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

  delete from public.content_flywheel_credentials where user_id = v_user_id;
end;
$$;

comment on function public.disconnect_content_flywheel_credential is
  'Task 11.4 — deletes only the caller''s own content_flywheel_credentials
   row, scoped to auth.uid() with no parameter. Independent of consent —
   never touches consent_events. Fails with "Not authenticated." if
   called with no auth.uid(). A no-op (not an error) if the caller has no
   stored credential, matching the idempotent-by-construction posture
   elsewhere in this schema.';

revoke all on function public.disconnect_content_flywheel_credential() from public, anon;
grant execute on function public.disconnect_content_flywheel_credential() to authenticated;
