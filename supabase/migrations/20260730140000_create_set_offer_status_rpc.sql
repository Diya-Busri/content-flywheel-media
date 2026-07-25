-- Zolop: Phase 14 — set_offer_status
--
-- DOCUMENTATION CLARIFICATION (approved before implementation began):
-- this function is the SOLE permitted post-creation mutation path for an
-- offer during Phase 14. offers has no UPDATE RLS policy of any kind
-- (20260730100000) — status can change only through this RPC, and
-- nothing else about an offer can ever change after creation: title and
-- description are immutable for the lifetime of this phase (editing is
-- explicitly out of scope, not permanently forbidden — a future phase
-- may introduce controlled editing if a real need appears, but no path
-- to it exists anywhere in Phase 14's own objects). This function
-- touches status only, nothing else, and must never be widened into a
-- general offer-update RPC without that being its own separate,
-- explicit architectural decision.
--
-- SECURITY INVOKER — no elevation needed. The WHERE clause's own
-- `author_id = auth.uid()` is what enforces authorship; this function
-- adds no privilege beyond what offers' own (nonexistent) UPDATE grant
-- would need anyway, so there is nothing to elevate. A call against
-- another user's offer, or a nonexistent one, is a silent zero-row
-- no-op — not an error — matching content_flywheel_sync's own
-- established "no-op rather than raise" posture for an update that
-- simply doesn't apply, rather than distinguishing "not found" from
-- "not yours" (which would risk id enumeration for no real benefit).
--
-- active <-> archived is fully reversible in both directions — this
-- function makes no distinction between archiving and restoring beyond
-- the two allowed values themselves.

create or replace function public.set_offer_status(p_offer_id uuid, p_status text)
returns void
language plpgsql
security invoker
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
   for a nonexistent offer or one the caller doesn''t own, matching this
   schema''s own established posture for updates that simply don''t apply.
   SECURITY INVOKER — the WHERE clause''s own author check is the entire
   authorization mechanism, no elevation needed.';

revoke all on function public.set_offer_status(uuid, text) from public, anon;
grant execute on function public.set_offer_status(uuid, text) to authenticated;
