-- Zolop: Phase 14, Task 14.7 — get_offer_analytics
--
-- SECURITY DEFINER, required: app_events' own RLS is strictly self-only
-- ("Users can read their own app events," no author-of-the-referenced-
-- item carve-out) — unlike poll_responses, which already lets a poll's
-- own author read every response to their poll, so get_poll_analytics
-- needed no elevation. A seller reading aggregate counts of other
-- viewers' impression/click events necessarily needs to read rows their
-- own RLS wouldn't otherwise show them. Narrowly scoped: every
-- underlying query is hardcoded to p_offer_id plus an explicit
-- auth.uid() = author_id check, aggregate counts only, never an
-- individual event/bookmark/hide row or its actor's identity.
--
-- Same not-found-vs-not-author non-distinction as get_poll_analytics,
-- for the same id-enumeration-avoidance reason: one generic exception
-- for both cases.
--
-- period_start = the offer's own created_at (all-time-to-date, not a
-- rolling window — a seller's natural question is "how has this
-- performed since I posted it," not "what happened this week"),
-- period_end = now(). No ctr column — the approved refinement: raw
-- impressions/clicks/saved_count/hidden_count only, CTR computed
-- client-side so no derived metric is ever stored or needs its own
-- versioning.
--
-- impressions/clicks come from app_events (event_type = 'offer_
-- impression'/'offer_click', feed_item_id = p_offer_id); saved_count
-- from feed_item_bookmarks (Save, reused unchanged from Phase 1);
-- hidden_count from offer_hides (20260730110000). Works identically
-- regardless of the offer's own active/archived status — the
-- architecture review's own lifecycle decision: archiving stops new
-- impressions/clicks (the offer arm excludes it, 20260730150000) but
-- never hides its historical performance from its own author.

create or replace function public.get_offer_analytics(p_offer_id uuid)
returns table (
  period_start timestamptz,
  period_end timestamptz,
  impressions bigint,
  clicks bigint,
  saved_count bigint,
  hidden_count bigint
)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_created_at timestamptz;
begin
  select o.created_at into v_created_at
  from public.offers o
  where o.id = p_offer_id and o.author_id = auth.uid();

  if v_created_at is null then
    raise exception 'Only the offer''s own author can view its analytics.';
  end if;

  return query
  select
    v_created_at,
    now(),
    (
      select count(*) from public.app_events ae
      where ae.feed_item_id = p_offer_id and ae.event_type = 'offer_impression'
    ),
    (
      select count(*) from public.app_events ae
      where ae.feed_item_id = p_offer_id and ae.event_type = 'offer_click'
    ),
    (
      select count(*) from public.feed_item_bookmarks fib
      where fib.feed_item_id = p_offer_id
    ),
    (
      select count(*) from public.offer_hides oh
      where oh.offer_id = p_offer_id
    );
end;
$function$;

comment on function public.get_offer_analytics is
  'Task 14.7 — author-only aggregate analytics for one offer: raw
   impressions/clicks/saved_count/hidden_count, all-time-to-date, no
   stored ctr (computed client-side instead). SECURITY DEFINER — required
   because app_events'' own RLS is strictly self-only with no author-of-
   the-referenced-item carve-out, unlike poll_responses. Same generic
   exception for a nonexistent offer and one owned by someone else, to
   avoid id enumeration, matching get_poll_analytics'' own precedent.
   Never returns or joins to individual viewer identity. Unaffected by
   the offer''s own active/archived status.';

revoke all on function public.get_offer_analytics(uuid) from public, anon, authenticated;
grant execute on function public.get_offer_analytics(uuid) to authenticated;
