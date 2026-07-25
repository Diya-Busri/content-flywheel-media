-- Zolop: Phase 14, Task 14.6 — app_events registry extension
--
-- Exactly the extension app_events' own migration comment (Task 12.2)
-- anticipated: "adding a new event type is a small migration extending
-- the check constraint... not a schema redesign." Two new values,
-- recorded by the client via the existing record_app_event RPC
-- (unchanged) — an offer's feed_item_id is already a real feed_items
-- row, so no new column or RPC parameter is needed for either.
--
-- offer_impression: recorded when an offer card renders in the feed.
-- offer_click: recorded when the viewer taps through on it.
-- Both are read back only in aggregate, by get_offer_analytics
-- (20260730150000) — no individual event row is ever exposed to anyone
-- but the event's own author (app_events' existing self-only SELECT
-- policy, unchanged).

alter table public.app_events
  drop constraint app_events_event_type_check;

alter table public.app_events
  add constraint app_events_event_type_check
  check (event_type = any (array['weekly_review_viewed', 'offer_impression', 'offer_click']));
