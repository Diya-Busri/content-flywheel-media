-- Zolop: Phase 12, Task 12.1/12.2 — record_app_event
--
-- The sole write path onto app_events, matching check_and_increment_ai_
-- guidance_usage's established "SECURITY DEFINER, zero direct table
-- grant, RPC is the only way in" posture — chosen over a direct client
-- insert (which app_events' own table migration structurally forbids
-- anyway) specifically because app_events is designed to carry much
-- higher-frequency events later (Task 14.6's impressions/clicks) than
-- anything a direct-insert table like consent_events has ever needed to
-- handle. Centralising writes here is what gives a future task exactly
-- one place to add a rate limit or payload-size bound before that higher
-- volume arrives, without needing to retrofit limits onto an
-- already-open table.
--
-- No rate limit or payload bound is added in this migration — Phase 12's
-- own event volume (one 'weekly_review_viewed' event per screen open)
-- doesn't yet need one. The RPC's existence, not any limit inside it, is
-- this task's actual deliverable: the enforcement point future phases
-- need is now in place, even though nothing enforces anything yet.
--
-- Scoped to auth.uid() with no user-id parameter, the same "never a
-- client-supplied user id" posture every self-service RPC in this schema
-- already follows. p_event_type is re-validated against app_events' own
-- check constraint by the insert itself — this function does not
-- duplicate that list; the constraint is the single source of truth,
-- the same "always re-validate server-side, but only once" posture
-- already used elsewhere (e.g. ai-guidance's own GUIDANCE_CATEGORY_
-- SLUGS duplication comment explains why duplication is sometimes
-- necessary — here it is not, since this call happens inside Postgres
-- already, one constraint check away from the actual table).

create or replace function public.record_app_event(
  p_event_type text,
  p_feed_item_id uuid default null,
  p_metadata jsonb default null
)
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

  insert into public.app_events (user_id, event_type, feed_item_id, metadata)
  values (v_user_id, p_event_type, p_feed_item_id, p_metadata);
end;
$$;

comment on function public.record_app_event is
  'Task 12.1/12.2 — sole write path onto app_events. Scoped to auth.uid(),
   no user-id parameter. p_event_type is validated by app_events'' own
   check constraint (raises a constraint-violation error for an unknown
   type, not duplicated here). No rate limit yet — this is the
   enforcement point a future phase adds one to, not itself a limiter.';

revoke all on function public.record_app_event(text, uuid, jsonb) from public, anon;
grant execute on function public.record_app_event(text, uuid, jsonb) to authenticated;
