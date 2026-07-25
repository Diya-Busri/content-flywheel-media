-- Zolop: Phase 14 — fix set_offer_status's security mode
--
-- Found during this task's own verification (a live permission-denied
-- error, not a defect in reasoning about authorization — a defect in
-- which Postgres mechanism was supposed to grant the underlying access
-- at all): the previous migration (20260730140000) reasoned that
-- SECURITY INVOKER was sufficient because the WHERE clause's own author
-- check is the authorization mechanism — true, but incomplete. offers
-- deliberately has no UPDATE grant to authenticated at all (20260730100000
-- revokes everything and grants only select/insert), specifically so
-- set_offer_status would be the sole path in. Under SECURITY INVOKER
-- that combination is self-defeating: the function runs as the calling
-- role, which has no UPDATE privilege on the table to run with,
-- regardless of how correct its own WHERE clause is.
--
-- Fixed by switching to SECURITY DEFINER — the same "grant nothing
-- directly on the table, wrap the sole legitimate mutation in a security
-- definer function" posture already established by check_and_increment_
-- ai_guidance_usage, record_app_event, and disconnect_content_flywheel_
-- credential. The WHERE clause's own `author_id = auth.uid()` remains
-- the actual authorization mechanism, unchanged — SECURITY DEFINER only
-- supplies the underlying table privilege the function owner already
-- has; it does not widen who can successfully update which row, since
-- every query here is still scoped to the caller's own auth.uid().
--
-- No other change: signature, validation, no-op-for-non-owner behaviour,
-- and grants on the function itself are all unchanged.

create or replace function public.set_offer_status(p_offer_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_status not in ('active', 'archived') then
    raise exception 'set_offer_status: p_status must be active or archived, got %', p_status;
  end if;

  update public.offers
  set status = p_status
  where id = p_offer_id and author_id = auth.uid();
end;
$function$;

comment on function public.set_offer_status is
  'Phase 14 — the sole permitted post-creation mutation path for an
   offer: toggles status between active and archived, reversibly, for
   the calling author''s own offer only. Nothing else about an offer can
   change after creation (see offers'' own table comment). Silent no-op
   for a nonexistent offer or one the caller doesn''t own. SECURITY
   DEFINER (fixed from invoker in 20260730170000 — offers has no direct
   UPDATE grant for any role, by design, so the function itself must
   supply the underlying table privilege) — the WHERE clause''s own
   author check remains the sole authorization mechanism; elevation does
   not widen who can update which row.';

revoke all on function public.set_offer_status(uuid, text) from public, anon;
grant execute on function public.set_offer_status(uuid, text) to authenticated;
